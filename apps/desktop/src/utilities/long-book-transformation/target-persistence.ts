import { createHash } from "node:crypto";
import { join } from "node:path";
import {
  TransformationReceiptSchema,
  TransformationResultSchema,
  type TransformationJob,
  type TransformationReceipt,
  type TransformationResult,
  type TransformationUnit
} from "@maomaoxiezuo/contracts";
import type { FolderCatalogStore } from "../folder-catalog-store";
import type { LongWorkspaceService } from "../long-workspace-service";
import type { ProjectTransactionFileOperation } from "../project-transaction";
import { readNoFollowFile, readSecureTextFile } from "../long-project-store/io";
import {
  readRequiredUtf8File,
  secureExistingProjectPath
} from "../folder-catalog-store/paths-io";
import { transformationHash } from "./source";

const now = () => new Date().toISOString();
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

interface TargetReceipt {
  jobId?: string;
  unitId?: string;
  sectionId?: string;
  targetId?: string;
  outputHash: string;
  attemptId?: string;
  inputRevision?: string;
  planVersion?: number;
  endState?: string;
  keptUserVersion?: boolean;
  savedAt?: string;
}

export type RecoveredDraftTarget =
  | {
      kind: "recovered";
      result: Extract<TransformationResult, { kind: "draft" }>;
      taskReceipt: TransformationReceipt;
    }
  | { kind: "conflict"; message: string }
  | { kind: "missing" };

interface TargetBindings {
  clientSectionId(job: TransformationJob, sectionId: string): string;
  longChapterId(
    job: TransformationJob,
    sectionId: string,
    firstChapterId?: string
  ): string;
}

export class TransformationTargetPersistence {
  constructor(
    private readonly longs: LongWorkspaceService,
    private readonly catalog: FolderCatalogStore,
    private readonly bindings: TargetBindings
  ) {}

  async saveDraft(
    job: TransformationJob,
    unit: TransformationUnit,
    result: TransformationResult,
    attempt: { attemptId: string; inputRevision: string; planVersion: number }
  ) {
    if (result.kind !== "draft" || !unit.sectionId || !job.target)
      throw new Error("缺少可写入的新作品单元。");
    const section = job.plan!.sections.find(({ id }) => id === unit.sectionId);
    if (!section) throw new Error("已批准方案中不存在该正文单元。");
    if (job.target.kind === "script") {
      const sections = await this.catalog.createDraftSections({
        operationId: `transformation:${job.id}:sections`,
        bookId: job.target.bookId,
        sections: job.plan!.sections.map((item) => ({
          clientSectionId: this.bindings.clientSectionId(job, item.id),
          title: item.title
        }))
      });
      const sectionId = sections.sections.find(
        ({ clientSectionId }) =>
          clientSectionId === this.bindings.clientSectionId(job, section.id)
      )?.section.id;
      if (!sectionId) throw new Error("目标剧集小节不存在。");
      return this.catalog.transactManagedBook(
        job.target.bookId,
        async (root, manifest) => {
          const target = manifest.draft.sections.find(
            ({ id }) => id === sectionId
          );
          if (!target) throw new Error("目标剧集已被删除。");
          const body = await this.readCatalogTextFile(
            root,
            target.body.path,
            "剧本正文"
          );
          const receiptPath = `transformation-receipts/${hash([job.id, unit.id]).slice(0, 40)}.json`;
          const receipt = await this.readTargetReceipt(root, receiptPath, true);
          if (
            receipt &&
            body.sha256 !== receipt.outputHash &&
            unit.outputHash !== "explicit-regenerate"
          )
            throw new Error(
              "目标剧集正文已被修改，已停止覆盖。可保留用户版本或明确重新生成。"
            );
          if (receipt && unit.outputHash !== "explicit-regenerate")
            throw new Error(
              "目标剧集已有改编正文但任务保存回执缺失，已停止覆盖。可保留当前版本或明确重新生成。"
            );
          if (!receipt && body.content.trim())
            throw new Error("目标剧集已有正文，已停止覆盖。");
          const timestamp = now();
          target.body.updatedAt = timestamp;
          target.updatedAt = timestamp;
          const outputHash = transformationHash(result.body);
          const targetReceipt = {
            jobId: job.id,
            unitId: unit.id,
            sectionId: unit.sectionId,
            targetId: sectionId,
            outputHash,
            attemptId: attempt.attemptId,
            inputRevision: attempt.inputRevision,
            planVersion: attempt.planVersion,
            endState: result.endState,
            savedAt: timestamp
          };
          const previous = await this.readTargetReceiptRaw(
            root,
            receiptPath,
            true
          );
          const operations: ProjectTransactionFileOperation[] = [
            {
              path: target.body.path,
              content: result.body,
              expectedSha256: body.sha256
            },
            {
              path: receiptPath,
              content: JSON.stringify(targetReceipt),
              expectedSha256: previous?.sha256 ?? null
            }
          ];
          return { operations, result: undefined };
        }
      );
    }
    const opened = await this.longs.catalog.open(job.target.bookId);
    const chapterCardId = this.bindings.longChapterId(
      job,
      section.id,
      opened.book.workspaceIndex.plot.chapterCards[0]?.id
    );
    const entry = opened.book.workspaceIndex.chapters.find(
      ({ chapterCardId: id }) => id === chapterCardId
    );
    if (!entry) throw new Error("目标长篇章卡已被删除。");
    return this.longs.store.transactManaged(
      opened.projectDirectory,
      async (loaded) => {
        const chapter = loaded.index.chapters.find(
          ({ chapterCardId: id }) => id === chapterCardId
        );
        const card = loaded.index.plot.chapterCards.find(
          ({ id }) => id === chapterCardId
        );
        if (!chapter || !card) throw new Error("目标长篇章卡已被删除。");
        const body = await readSecureTextFile(
          opened.projectDirectory,
          chapter.body.path,
          32 * 1024 * 1024
        );
        const receiptPath = `long/transformation-receipts/${hash([job.id, unit.id]).slice(0, 40)}.json`;
        const receipt = await this.readTargetReceipt(
          opened.projectDirectory,
          receiptPath
        );
        if (
          receipt &&
          body.sha256 !== receipt.outputHash &&
          unit.outputHash !== "explicit-regenerate"
        )
          throw new Error(
            "目标长篇正文已被修改，已停止覆盖。可保留用户版本或明确重新生成。"
          );
        if (receipt && unit.outputHash !== "explicit-regenerate")
          throw new Error(
            "目标长篇已有改编正文但任务保存回执缺失，已停止覆盖。可保留当前版本或明确重新生成。"
          );
        if (!receipt && body.content.trim())
          throw new Error("目标长篇已有正文，已停止覆盖。");
        const timestamp = now();
        chapter.body.updatedAt = timestamp;
        chapter.bodyStatus = "written";
        card.title = section.title;
        const targetReceipt = {
          jobId: job.id,
          unitId: unit.id,
          sectionId: unit.sectionId,
          targetId: chapterCardId,
          outputHash: transformationHash(result.body),
          attemptId: attempt.attemptId,
          inputRevision: attempt.inputRevision,
          planVersion: attempt.planVersion,
          endState: result.endState,
          savedAt: timestamp
        };
        const previous = await this.readTargetReceiptRaw(
          opened.projectDirectory,
          receiptPath
        );
        return {
          operations: [
            {
              path: chapter.body.path,
              content: result.body,
              expectedSha256: body.sha256
            },
            {
              path: receiptPath,
              content: JSON.stringify(targetReceipt),
              expectedSha256: previous?.sha256 ?? null
            }
          ],
          result: undefined
        };
      }
    );
  }

  async recoverDraftTarget(
    job: TransformationJob,
    unit: TransformationUnit
  ): Promise<RecoveredDraftTarget> {
    if (!unit.sectionId || !unit.attemptId || !job.plan || !job.target)
      return { kind: "missing" };
    const section = job.plan.sections.find(({ id }) => id === unit.sectionId);
    if (!section)
      return {
        kind: "conflict",
        message: "已保存正文对应的方案单元不存在，已保留目标作品。"
      };
    let targetId: string;
    let body: string;
    let receipt: TargetReceipt | undefined;
    const receiptKey = hash([job.id, unit.id]).slice(0, 40);
    if (job.target.kind === "script") {
      const sections = await this.catalog.createDraftSections({
        operationId: `transformation:${job.id}:sections`,
        bookId: job.target.bookId,
        sections: job.plan.sections.map((item) => ({
          clientSectionId: this.bindings.clientSectionId(job, item.id),
          title: item.title
        }))
      });
      const target = sections.sections.find(
        ({ clientSectionId }) =>
          clientSectionId === this.bindings.clientSectionId(job, section.id)
      )?.section;
      if (!target)
        return {
          kind: "conflict",
          message: "已保存正文对应的剧集不存在，已保留目标作品。"
        };
      targetId = target.id;
      body = target.body.content;
      const root = await this.catalog.managedProjectDirectory(
        job.target.bookId
      );
      receipt = await this.readTargetReceipt(
        root,
        `transformation-receipts/${receiptKey}.json`,
        true
      );
    } else {
      const opened = await this.longs.catalog.open(job.target.bookId);
      const chapterCardId = this.bindings.longChapterId(
        job,
        section.id,
        opened.book.workspaceIndex.plot.chapterCards[0]?.id
      );
      const chapter = opened.book.workspaceIndex.chapters.find(
        ({ chapterCardId: id }) => id === chapterCardId
      );
      if (!chapter)
        return {
          kind: "conflict",
          message: "已保存正文对应的目标章节不存在，已保留目标作品。"
        };
      targetId = chapterCardId;
      body = (
        await readSecureTextFile(
          opened.projectDirectory,
          chapter.body.path,
          32 * 1024 * 1024
        )
      ).content;
      receipt = await this.readTargetReceipt(
        opened.projectDirectory,
        `long/transformation-receipts/${receiptKey}.json`
      );
    }
    if (!body.trim())
      return receipt
        ? {
            kind: "conflict",
            message: "目标正文回执存在，但正文为空或已被清空，已保留目标作品。"
          }
        : { kind: "missing" };
    if (!receipt)
      return {
        kind: "conflict",
        message: "目标作品已有正文但缺少保存回执，已保留当前版本。"
      };
    if (
      receipt.jobId !== job.id ||
      receipt.unitId !== unit.id ||
      receipt.sectionId !== unit.sectionId ||
      receipt.targetId !== targetId ||
      receipt.attemptId !== unit.attemptId ||
      receipt.inputRevision !== unit.inputRevision ||
      receipt.planVersion !== job.planVersion ||
      receipt.keptUserVersion === true
    )
      return {
        kind: "conflict",
        message: "目标正文回执与当前任务尝试不匹配，已保留当前版本。"
      };
    if (receipt.outputHash !== transformationHash(body))
      return {
        kind: "conflict",
        message: "目标正文已在保存后发生变化，已保留当前版本。"
      };
    if (!receipt.endState?.trim())
      return {
        kind: "conflict",
        message: "目标正文回执缺少接续状态，无法安全恢复任务记录。"
      };
    const result = TransformationResultSchema.parse({
      kind: "draft",
      sectionId: unit.sectionId,
      body,
      endState: receipt.endState
    }) as Extract<TransformationResult, { kind: "draft" }>;
    const taskReceipt = TransformationReceiptSchema.parse({
      jobId: job.id,
      unitId: unit.id,
      attemptId: unit.attemptId,
      inputRevision: unit.inputRevision,
      planVersion: job.planVersion,
      savedAt: receipt.savedAt ?? now()
    });
    return { kind: "recovered", result, taskReceipt };
  }

  async markTargetCurrentHash(
    job: TransformationJob,
    unit: TransformationUnit
  ) {
    if (!unit.sectionId || !job.target)
      throw new Error("冲突目标缺少方案单元标识。");
    if (job.target.kind === "script") {
      const sections = await this.catalog.createDraftSections({
        operationId: `transformation:${job.id}:sections`,
        bookId: job.target.bookId,
        sections: job.plan!.sections.map((section) => ({
          clientSectionId: this.bindings.clientSectionId(job, section.id),
          title: section.title
        }))
      });
      const sectionId = sections.sections.find(
        ({ clientSectionId }) =>
          clientSectionId ===
          this.bindings.clientSectionId(job, unit.sectionId!)
      )?.section.id;
      if (!sectionId) throw new Error("冲突剧集已被删除。");
      return this.catalog.transactManagedBook(
        job.target.bookId,
        async (root, manifest) => {
          const section = manifest.draft.sections.find(
            ({ id }) => id === sectionId
          );
          if (!section) throw new Error("冲突剧集已被删除。");
          const body = await this.readCatalogTextFile(
            root,
            section.body.path,
            "剧本正文"
          );
          const path = `transformation-receipts/${hash([job.id, unit.id]).slice(0, 40)}.json`;
          const previous = await this.readTargetReceiptRaw(root, path, true);
          const receipt = {
            jobId: job.id,
            unitId: unit.id,
            sectionId,
            outputHash: body.sha256,
            keptUserVersion: true,
            savedAt: now()
          };
          return {
            operations: [
              {
                path,
                content: JSON.stringify(receipt),
                expectedSha256: previous?.sha256 ?? null
              }
            ],
            result: undefined
          };
        }
      );
    }
    const opened = await this.longs.catalog.open(job.target.bookId);
    const chapterCardId = this.bindings.longChapterId(
      job,
      unit.sectionId,
      opened.book.workspaceIndex.plot.chapterCards[0]?.id
    );
    return this.longs.store.transactManaged(
      opened.projectDirectory,
      async (loaded) => {
        const chapter = loaded.index.chapters.find(
          ({ chapterCardId: id }) => id === chapterCardId
        );
        if (!chapter) throw new Error("冲突长篇章节已被删除。");
        const body = await readSecureTextFile(
          opened.projectDirectory,
          chapter.body.path,
          32 * 1024 * 1024
        );
        const path = `long/transformation-receipts/${hash([job.id, unit.id]).slice(0, 40)}.json`;
        const previous = await this.readTargetReceiptRaw(
          opened.projectDirectory,
          path
        );
        const receipt = {
          jobId: job.id,
          unitId: unit.id,
          outputHash: body.sha256,
          keptUserVersion: true,
          savedAt: now()
        };
        return {
          operations: [
            {
              path,
              content: JSON.stringify(receipt),
              expectedSha256: previous?.sha256 ?? null
            }
          ],
          result: undefined
        };
      }
    );
  }

  private async readCatalogTextFile(root: string, path: string, label: string) {
    const actual = await secureExistingProjectPath(root, path, true);
    const content = await readRequiredUtf8File(actual, 32 * 1024 * 1024, label);
    return { content, sha256: transformationHash(content) };
  }

  private async readTargetReceipt(
    root: string,
    path: string,
    catalogProject = false
  ): Promise<TargetReceipt | undefined> {
    const value = await this.readTargetReceiptRaw(root, path, catalogProject);
    if (!value) return undefined;
    try {
      const parsed = JSON.parse(value.bytes.toString("utf8")) as unknown;
      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed) ||
        typeof (parsed as { outputHash?: unknown }).outputHash !== "string"
      )
        throw new Error("invalid receipt");
      const record = parsed as Record<string, unknown>;
      const optionalStrings = [
        "jobId",
        "unitId",
        "sectionId",
        "targetId",
        "attemptId",
        "inputRevision",
        "endState",
        "savedAt"
      ] as const;
      if (
        optionalStrings.some(
          (key) => key in record && typeof record[key] !== "string"
        ) ||
        ("planVersion" in record &&
          (typeof record.planVersion !== "number" ||
            !Number.isInteger(record.planVersion))) ||
        ("keptUserVersion" in record &&
          typeof record.keptUserVersion !== "boolean")
      )
        throw new Error("invalid receipt");
      return record as unknown as TargetReceipt;
    } catch {
      throw new Error("目标作品的改编回执损坏，已停止写入。");
    }
  }

  private async readTargetReceiptRaw(
    root: string,
    path: string,
    catalogProject = false
  ) {
    try {
      if (catalogProject) {
        const actual = await secureExistingProjectPath(root, path, false);
        const content = await readRequiredUtf8File(
          actual,
          1024 * 1024,
          "改编保存回执"
        );
        const bytes = Buffer.from(content, "utf8");
        return {
          bytes,
          sha256: createHash("sha256").update(bytes).digest("hex")
        };
      }
      const file = await readNoFollowFile(
        join(root, path),
        1024 * 1024,
        "改编保存回执",
        root
      );
      return {
        ...file,
        sha256: createHash("sha256").update(file.bytes).digest("hex")
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }
}
