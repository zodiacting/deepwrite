import { createHash } from "node:crypto";
import {
  LongWorkspaceIndexSnapshotSchema,
  TransformationJobSchema,
  TransformationPlanSchema,
  TransformationReceiptSchema,
  TransformationResultSchema,
  TransformationUnitRecordSchema,
  longChapterBodyFileId,
  longChapterCardFileId,
  longChapterCharacterStateFileId,
  longChapterForeshadowingChangesFileId,
  longChapterHandoffFileId,
  LongChapterCardIdSchema,
  type TransformationDecision,
  type TransformationJob,
  type TransformationPlan,
  type TransformationReceipt,
  type TransformationResolvedInput,
  type TransformationResult,
  type TransformationUnit,
  type TransformationUnitRecord
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
import type { CreateScriptBookInput } from "@maomaoxiezuo/contracts";
import type { FolderCatalogStore } from "../folder-catalog-store";
import type { LongWorkspaceService } from "../long-workspace-service";
import type { ProjectTransactionFileOperation } from "../project-transaction";
import { readSecureTextFile } from "../long-project-store/io";
import { chapterPath } from "../long-project-store/paths";
import { TransformationStore } from "./store";
import { TransformationSources, type SourceSnapshot } from "./source";
import {
  assignPlanningSlots,
  mergePlanSections,
  ordersIn,
  outputCharacterBudget,
  planningSlots,
  validatePlanningSlots,
  validateTransformationPlan
} from "./planning";
import { buildTransformationEvidence } from "./evidence";
import { TransformationTargetPersistence } from "./target-persistence";

const now = () => new Date().toISOString();
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const safeName = (value: string) =>
  value.replace(/[\\/:*?"<>|]/gu, "_").slice(0, 80);
export interface TransformationPaths {
  book: string;
}

export class LongBookTransformationService {
  readonly store: TransformationStore;
  readonly sources: TransformationSources;
  readonly targets: TransformationTargetPersistence;

  constructor(
    readonly workspace: string,
    readonly longs: LongWorkspaceService,
    readonly catalog: FolderCatalogStore,
    readonly activeAttempts: Map<string, Set<string>> = new Map()
  ) {
    this.store = new TransformationStore(workspace);
    this.sources = new TransformationSources(workspace, longs, catalog);
    this.targets = new TransformationTargetPersistence(longs, catalog, {
      clientSectionId: (job, sectionId) => this.clientSectionId(job, sectionId),
      longChapterId: (job, sectionId, firstChapterId) =>
        this.longChapterId(job, sectionId, firstChapterId)
    });
  }

  async create(input: {
    source: TransformationJob["source"];
    kind: TransformationJob["kind"];
    options: TransformationJob["options"];
    modelId: string;
    thinkingLevel: TransformationJob["thinkingLevel"];
    profileId: string;
  }) {
    const snapshot = await this.sources.snapshot(input.source);
    const sourceCharacters = snapshot.chapters.reduce(
      (sum, chapter) => sum + chapter.characters,
      0
    );
    if (!sourceCharacters) throw new Error("来源正文为空，无法开始加工。");
    const stamp = now();
    const jobId = `tbjob_${createId("run").replace(/[^a-zA-Z0-9]/gu, "")}`;
    const orders = snapshot.chapters.map(({ order }) => order);
    const units: TransformationUnit[] = [];
    for (let cursor = 0; cursor < orders.length; cursor += 12) {
      const sourceOrders = orders.slice(cursor, cursor + 12);
      units.push(
        this.newUnit(
          { id: jobId, sourceFingerprint: snapshot.fingerprint },
          "diagnose",
          `diagnose:${units.length + 1}`,
          sourceOrders,
          0,
          stamp
        )
      );
    }
    const job = TransformationJobSchema.parse({
      schemaVersion: 1,
      id: jobId,
      revision: 1,
      createdAt: stamp,
      updatedAt: stamp,
      source: input.source,
      sourceTitle: snapshot.title,
      sourceFingerprint: snapshot.fingerprint,
      sourceChapterCount: snapshot.chapters.length,
      sourceCharacters,
      kind: input.kind,
      options: input.options,
      modelId: input.modelId,
      thinkingLevel: input.thinkingLevel,
      profileId: input.profileId,
      phase: "diagnose",
      status: "idle",
      units,
      planVersion: 0,
      nextUnitId: units[0]?.id
    });
    await this.store.save(job);
    return job;
  }

  async list() {
    return this.store.list();
  }

  listSources() {
    return this.sources.list();
  }

  async get(jobId: string, recover = false) {
    const job = await this.store.load(jobId);
    let changed = false;
    const recoveryFiles: Array<{ path: string; content: string }> = [];
    if (
      recover &&
      job.status === "running" &&
      !this.activeAttempts.get(job.id)?.size
    ) {
      const recoveredDrafts: Array<{
        unit: TransformationUnit;
        result: Extract<TransformationResult, { kind: "draft" }>;
      }> = [];
      let recoveryError: string | undefined;
      for (const unit of job.units) {
        if (unit.status !== "running") continue;
        if (unit.phase === "draft" && unit.attemptId) {
          const recovered = await this.targets.recoverDraftTarget(job, unit);
          if (recovered.kind === "recovered") {
            unit.status = "done";
            unit.outputHash = hash(recovered.result);
            unit.updatedAt = now();
            delete unit.error;
            delete unit.attemptId;
            recoveredDrafts.push({ unit, result: recovered.result });
            recoveryFiles.push(
              {
                path: this.store.recordPath(unit.id),
                content: JSON.stringify({ unit, result: recovered.result })
              },
              {
                path: this.store.receiptPath(unit.id),
                content: JSON.stringify(recovered.taskReceipt)
              }
            );
            changed = true;
            continue;
          }
          if (recovered.kind === "conflict") {
            unit.status = "conflict";
            unit.error = recovered.message;
            unit.updatedAt = now();
            recoveryError = recovered.message;
            changed = true;
            continue;
          }
        }
        unit.status = "failed";
        unit.error = "上次运行没有提交结果，可重试该单元。";
        unit.updatedAt = now();
        delete unit.attemptId;
        recoveryError ??= unit.error;
        changed = true;
      }
      if (recoveryError) {
        job.status = "failed";
        job.lastError = recoveryError;
      } else if (recoveredDrafts.length) {
        const phaseUnits = job.units.filter(({ phase }) => phase === job.phase);
        if (phaseUnits.every(({ status }) => status === "done")) {
          try {
            const last = recoveredDrafts.at(-1)!;
            await this.advance(job, {
              unitId: last.unit.id,
              result: last.result
            });
          } catch (error) {
            job.status = "failed";
            job.lastError =
              error instanceof Error
                ? error.message
                : "恢复正文后无法推进任务阶段。";
          }
        } else {
          job.status = "idle";
          this.refreshNext(job);
        }
        if (job.status !== "failed") delete job.lastError;
        changed = true;
      } else {
        job.status = "failed";
        job.lastError = "检测到未完成的生成尝试，请重试当前单元后继续。";
        changed = true;
      }
    }
    if (await this.repartitionLegacyStructure(job)) changed = true;
    if (await this.repartitionLegacyPlan(job)) changed = true;
    if (changed) {
      this.refreshNext(job);
      await this.persist(job, recoveryFiles);
    }
    return job;
  }

  async updateModel(input: {
    jobId: string;
    baseRevision: number;
    modelId: string;
    thinkingLevel: TransformationJob["thinkingLevel"];
  }) {
    const job = await this.store.load(input.jobId);
    this.assertRevision(job, input.baseRevision);
    if (job.status === "running" || this.activeAttempts.get(job.id)?.size)
      throw new Error("任务运行期间不能更换模型。");
    if (job.phase === "completed" || job.status === "completed")
      throw new Error("已完成的任务不能更换模型。");
    const modelId = input.modelId.trim();
    if (!modelId) throw new Error("请选择有效模型。");
    job.modelId = modelId;
    job.thinkingLevel = input.thinkingLevel;
    delete job.lastError;
    return this.persist(job);
  }

  async readUnit(
    jobId: string,
    unitId: string
  ): Promise<TransformationUnitRecord> {
    const job = await this.store.load(jobId);
    const unit = job.units.find((item) => item.id === unitId);
    if (!unit) throw new Error("改编单元不存在。");
    try {
      return { unit, result: await this.store.result(jobId, unitId) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { unit };
      throw error;
    }
  }

  async savePlan(input: {
    jobId: string;
    baseRevision: number;
    plan: TransformationPlan;
  }) {
    const job = await this.store.load(input.jobId);
    this.assertRevision(job, input.baseRevision);
    if (job.phase !== "plan_review" || job.status === "running")
      throw new Error("当前阶段不能修改方案。");
    const plan = TransformationPlanSchema.parse(input.plan);
    validateTransformationPlan(
      plan,
      (await this.assertSource(job)).chapters.map(({ order }) => order)
    );
    job.plan = plan;
    job.planVersion += 1;
    delete job.approvedPlanVersion;
    return this.persist(job);
  }

  async approvePlan(
    input: { jobId: string; baseRevision: number },
    paths: TransformationPaths
  ) {
    const job = await this.store.load(input.jobId);
    this.assertRevision(job, input.baseRevision);
    if (job.phase !== "plan_review" || !job.plan || job.status === "running")
      throw new Error("方案尚未准备好，不能批准。");
    const snapshot = await this.assertSource(job);
    const target = await this.ensureTarget(job, snapshot, paths);
    job.target = target;
    job.approvedPlanVersion = job.planVersion;
    job.phase = "draft";
    job.status = "idle";
    job.units.push(
      ...job.plan.sections.map((section) =>
        this.newUnit(
          job,
          "draft",
          `draft:${section.id}`,
          section.sourceOrders,
          job.planVersion,
          now(),
          section.id
        )
      )
    );
    this.refreshNext(job);
    return this.persist(job);
  }

  async control(
    input: {
      jobId: string;
      action:
        "stop" | "resume" | "retry" | "delete" | "keep-user" | "regenerate";
      unitId?: string;
    },
    _paths: TransformationPaths
  ) {
    if (input.action === "delete") {
      await this.store.remove(input.jobId);
      return undefined;
    }
    const job = await this.store.load(input.jobId);
    if (input.action === "stop") {
      for (const unit of job.units)
        if (unit.status === "running") {
          unit.status = "pending";
          delete unit.attemptId;
        }
      this.activeAttempts.delete(job.id);
      job.status = "stopped";
      delete job.lastError;
    } else if (input.action === "resume") {
      for (const unit of job.units)
        if (unit.status === "running") {
          unit.status = "pending";
          delete unit.attemptId;
        }
      this.activeAttempts.delete(job.id);
      job.status = "idle";
      delete job.lastError;
      this.refreshNext(job);
    } else {
      const unit = job.units.find((item) => item.id === input.unitId);
      if (!unit) throw new Error("请选择要处理的单元。");
      if (job.phase === "completed" && input.action !== "keep-user")
        throw new Error(
          "已完成的改编任务不能重新生成；请新建任务以保留当前成果。"
        );
      if (input.action === "keep-user") {
        if (unit.status !== "conflict")
          throw new Error("只有发生冲突的单元可以保留用户版本。");
        if (unit.phase === "draft")
          await this.targets.markTargetCurrentHash(job, unit);
        unit.status = "done";
        unit.outputHash = "kept-user";
        const attemptId = unit.attemptId;
        delete unit.attemptId;
        delete unit.error;
        job.status = "idle";
        delete job.lastError;
        await this.advance(job);
        const files: Array<{ path: string; content: string }> = [];
        if (attemptId)
          files.push({
            path: this.store.receiptPath(unit.id),
            content: JSON.stringify(
              TransformationReceiptSchema.parse({
                jobId: job.id,
                unitId: unit.id,
                attemptId,
                inputRevision: unit.inputRevision,
                planVersion: job.planVersion,
                savedAt: now()
              })
            )
          });
        const record = await this.readRecordContent(job.id, unit.id);
        if (record) {
          const saved = TransformationUnitRecordSchema.parse(
            JSON.parse(record.content)
          );
          saved.unit = unit;
          files.push({ ...record, content: JSON.stringify(saved) });
        }
        return this.persist(job, files);
      } else {
        if (
          input.action === "retry" &&
          !["failed", "conflict"].includes(unit.status)
        )
          throw new Error("该单元当前不能重试。");
        if (
          input.action === "regenerate" &&
          !["done", "conflict"].includes(unit.status)
        )
          throw new Error("该单元当前不能重新生成。");
        unit.status = "pending";
        unit.inputRevision = hash({
          previous: unit.inputRevision,
          at: now(),
          planVersion: job.planVersion
        });
        delete unit.attemptId;
        delete unit.error;
        if (input.action === "regenerate")
          unit.outputHash = "explicit-regenerate";
      }
      job.status = "idle";
      delete job.lastError;
      this.refreshNext(job);
    }
    return this.persist(job);
  }

  async prepareUnit(input: {
    jobId: string;
    unitId: string;
    attemptId: string;
    evidenceTokens: number;
    outputTokens: number;
  }) {
    const job = await this.store.load(input.jobId);
    if (await this.repartitionLegacyStructure(job)) {
      this.refreshNext(job);
      await this.persist(job);
    }
    if (await this.repartitionLegacyPlan(job)) {
      this.refreshNext(job);
      await this.persist(job);
    }
    if (job.status === "running" || this.activeAttempts.get(job.id)?.size)
      throw new Error("此改编任务已有单元正在运行。");
    if (
      job.phase === "plan_review" ||
      job.phase === "completed" ||
      job.status === "completed"
    )
      throw new Error("当前阶段不接受模型生成。");
    if (job.phase === "draft" && job.approvedPlanVersion !== job.planVersion)
      throw new Error("必须先批准当前方案才能生成正文。");
    const unit = job.units.find((item) => item.id === input.unitId);
    if (!unit || unit.phase !== job.phase || unit.status !== "pending")
      throw new Error("该单元未就绪或已被领取。");
    const snapshot = await this.assertSource(job);
    const evidence = await this.buildEvidence(
      job,
      unit,
      snapshot,
      input.evidenceTokens
    );
    unit.status = "running";
    unit.attempts += 1;
    unit.attemptId = input.attemptId;
    unit.updatedAt = now();
    job.status = "running";
    delete job.lastError;
    delete unit.error;
    delete job.nextUnitId;
    this.activeAttempts.set(job.id, new Set([input.attemptId]));
    try {
      await this.persist(job);
    } catch (error) {
      this.activeAttempts.delete(job.id);
      unit.status = "pending";
      delete unit.attemptId;
      job.status = "idle";
      this.refreshNext(job);
      throw error;
    }
    const result: TransformationResolvedInput = {
      jobId: job.id,
      unitId: unit.id,
      attemptId: input.attemptId,
      inputRevision: unit.inputRevision,
      planVersion: job.planVersion,
      phase: unit.phase,
      kind: job.kind,
      sourceTitle: job.sourceTitle,
      sourceOrders: unit.sourceOrders,
      options: job.options,
      evidence,
      outputCharacters: outputCharacterBudget(job, unit, input.outputTokens),
      itemLimit:
        unit.phase === "diagnose"
          ? unit.sourceOrders.length
          : unit.phase === "structure"
            ? unit.sourceOrders.length
            : unit.phase === "review"
              ? Math.min(100, Math.max(1, Math.floor(input.outputTokens / 64)))
              : unit.phase === "plan"
                ? Math.max(1, planningSlots(job, unit).length)
                : 1,
      ...(unit.sectionId ? { sectionId: unit.sectionId } : {})
    };
    return { job, input: result };
  }

  async submit(
    input: {
      jobId: string;
      unitId: string;
      attemptId: string;
      inputRevision: string;
      planVersion: number;
      result: TransformationResult;
    },
    _paths: TransformationPaths
  ): Promise<TransformationReceipt> {
    const job = await this.store.load(input.jobId);
    const unit = job.units.find((item) => item.id === input.unitId);
    if (!unit) throw new Error("改编单元不存在。");
    if (unit.status === "done") {
      const saved = await this.store.result(job.id, unit.id);
      const priorReceipt = await this.store.receipt(job.id, unit.id);
      if (
        priorReceipt.attemptId === input.attemptId &&
        priorReceipt.inputRevision === input.inputRevision &&
        priorReceipt.planVersion === input.planVersion &&
        hash(saved) === hash(input.result)
      )
        return priorReceipt;
      throw new Error("该单元已经完成，拒绝重复提交不同结果。");
    }
    if (
      job.phase !== unit.phase ||
      unit.status !== "running" ||
      unit.attemptId !== input.attemptId ||
      unit.inputRevision !== input.inputRevision ||
      job.planVersion !== input.planVersion
    )
      throw new Error("提交与当前单元尝试或方案版本不匹配。");
    if (
      unit.phase === "draft" &&
      (job.approvedPlanVersion !== job.planVersion || !job.target)
    )
      throw new Error("正文只能写入已批准方案对应的新目标。");
    await this.assertSource(job);
    const result = TransformationResultSchema.parse(input.result);
    this.assertResultKind(job, unit, result);
    if (unit.phase === "diagnose" && result.kind === "diagnosis") {
      const allDiagnoseUnitsAnswered = job.units.every(
        ({ id, phase, status }) =>
          phase !== "diagnose" || id === unit.id || status === "done"
      );
      if (allDiagnoseUnitsAnswered) {
        const previous = await this.readPhaseResults<
          Extract<TransformationResult, { kind: "diagnosis" }>
        >(job, "diagnose");
        const allDecisions = [
          ...previous.flatMap(({ chapters }) => chapters),
          ...result.chapters
        ];
        if (!allDecisions.some(({ action }) => action !== "delete"))
          throw new Error(
            "至少保留一章才能生成改编或精编作品，请修正本次诊断结果。"
          );
      }
    }
    const savedAt = now();
    try {
      if (unit.phase === "draft")
        await this.targets.saveDraft(job, unit, result, input);
    } catch (error) {
      unit.status = "conflict";
      unit.error =
        error instanceof Error ? error.message : "目标正文发生冲突。";
      unit.updatedAt = savedAt;
      job.status = "failed";
      job.lastError = unit.error;
      this.activeAttempts.delete(job.id);
      const failedRecord: TransformationUnitRecord = { unit, result };
      await this.persist(job, [
        {
          path: this.store.recordPath(unit.id),
          content: JSON.stringify(failedRecord)
        }
      ]);
      throw error;
    }
    unit.status = "done";
    unit.outputHash = hash(result);
    unit.updatedAt = savedAt;
    delete unit.error;
    delete unit.attemptId;
    this.activeAttempts.delete(job.id);
    const nextRecord: TransformationUnitRecord = { unit, result };
    try {
      await this.advance(job, { unitId: unit.id, result });
    } catch (error) {
      job.status = "failed";
      job.lastError = error instanceof Error ? error.message : "方案校验失败。";
      this.refreshNext(job);
    }
    const receipt = TransformationReceiptSchema.parse({
      jobId: job.id,
      unitId: unit.id,
      attemptId: input.attemptId,
      inputRevision: input.inputRevision,
      planVersion: input.planVersion,
      savedAt
    });
    await this.store.save(job, [
      {
        path: this.store.recordPath(unit.id),
        content: JSON.stringify(nextRecord)
      },
      {
        path: this.store.receiptPath(unit.id),
        content: JSON.stringify(receipt)
      }
    ]);
    return receipt;
  }

  async releaseUnit(input: {
    jobId: string;
    unitId: string;
    attemptId: string;
    outcome: "completed" | "failed" | "stopped";
  }) {
    const job = await this.store.load(input.jobId);
    const unit = job.units.find(({ id }) => id === input.unitId);
    if (
      !unit ||
      unit.attemptId !== input.attemptId ||
      unit.status !== "running"
    ) {
      const attempts = this.activeAttempts.get(input.jobId);
      attempts?.delete(input.attemptId);
      if (attempts && attempts.size === 0)
        this.activeAttempts.delete(input.jobId);
      return job;
    }
    const attempts = this.activeAttempts.get(input.jobId);
    attempts?.delete(input.attemptId);
    if (attempts && attempts.size === 0)
      this.activeAttempts.delete(input.jobId);
    unit.status = input.outcome === "stopped" ? "pending" : "failed";
    unit.error =
      input.outcome === "stopped"
        ? "运行已停止，可继续。"
        : "运行结束但没有提交可保存的结果。";
    delete unit.attemptId;
    unit.updatedAt = now();
    job.status = input.outcome === "stopped" ? "stopped" : "failed";
    job.lastError = unit.error;
    this.refreshNext(job);
    return this.persist(job);
  }

  private newUnit(
    jobOrId: string | Pick<TransformationJob, "id" | "sourceFingerprint">,
    phase: TransformationUnit["phase"],
    id: string,
    sourceOrders: number[],
    planVersion: number,
    updatedAt: string,
    sectionId?: string
  ): TransformationUnit {
    const jobId = typeof jobOrId === "string" ? jobOrId : jobOrId.id;
    const sourceFingerprint =
      typeof jobOrId === "string" ? "" : jobOrId.sourceFingerprint;
    return {
      id,
      phase,
      status: "pending",
      sourceOrders,
      ...(sectionId ? { sectionId } : {}),
      attempts: 0,
      inputRevision: hash({
        jobId,
        phase,
        id,
        sourceOrders,
        sourceFingerprint,
        planVersion
      }),
      updatedAt
    };
  }

  private async persist(
    job: TransformationJob,
    files: Array<{ path: string; content: string }> = []
  ) {
    job.revision += 1;
    job.updatedAt = now();
    return this.store.save(job, files).then(() => job);
  }

  private assertRevision(job: TransformationJob, revision: number) {
    if (job.revision !== revision)
      throw new Error("改编任务已被其他操作更新，请刷新后重试。");
  }

  private refreshNext(job: TransformationJob) {
    const unit = job.units.find(
      (item) => item.phase === job.phase && item.status === "pending"
    );
    if (unit) job.nextUnitId = unit.id;
    else delete job.nextUnitId;
  }

  private async repartitionLegacyStructure(job: TransformationJob) {
    if (
      job.phase !== "structure" ||
      job.status === "running" ||
      this.activeAttempts.get(job.id)?.size
    )
      return false;
    const structureUnits = job.units.filter(
      ({ phase }) => phase === "structure"
    );
    if (
      structureUnits.length !== 1 ||
      structureUnits[0]!.sourceOrders.length <= 12 ||
      structureUnits[0]!.status === "done"
    )
      return false;
    const legacy = structureUnits[0]!;
    const diagnosis = await this.readPhaseResults<
      Extract<TransformationResult, { kind: "diagnosis" }>
    >(job, "diagnose");
    const decisions = diagnosis.flatMap(({ chapters }) => chapters);
    if (
      new Set(decisions.map(({ chapterOrder }) => chapterOrder)).size !==
      job.sourceChapterCount
    )
      return false;
    const sourceOrders = decisions
      .filter(({ action }) => action !== "delete")
      .map(({ chapterOrder }) => chapterOrder)
      .sort((a, b) => a - b);
    if (!sourceOrders.length) return false;
    const batches = Array.from(
      { length: Math.ceil(sourceOrders.length / 12) },
      (_, index) => sourceOrders.slice(index * 12, (index + 1) * 12)
    );
    job.units = job.units.filter(({ phase }) => phase !== "structure");
    batches.forEach((orders, index) => {
      const unit =
        index === 0
          ? legacy
          : this.newUnit(
              job,
              "structure",
              `structure:${index + 1}`,
              orders,
              job.planVersion,
              now()
            );
      unit.sourceOrders = orders;
      unit.status = "pending";
      unit.inputRevision = hash({
        previous: unit.inputRevision,
        phase: "structure",
        sourceOrders: orders
      });
      delete unit.attemptId;
      delete unit.error;
      delete unit.outputHash;
      job.units.push(unit);
    });
    return true;
  }

  private async repartitionLegacyPlan(job: TransformationJob) {
    if (
      job.phase !== "plan" ||
      job.status === "running" ||
      this.activeAttempts.get(job.id)?.size ||
      job.planningSlots
    )
      return false;
    const existingUnits = job.units.filter(({ phase }) => phase === "plan");
    if (
      !existingUnits.length ||
      existingUnits.some(({ status }) => status === "done")
    )
      return false;
    const diagnosis = await this.readPhaseResults<
      Extract<TransformationResult, { kind: "diagnosis" }>
    >(job, "diagnose");
    const decisions = diagnosis.flatMap(({ chapters }) => chapters);
    const slots = assignPlanningSlots(job, decisions);
    const sourceOrders = slots
      .flatMap(({ sourceOrders }) => sourceOrders)
      .sort((a, b) => a - b);
    if (!sourceOrders.length) return false;
    job.structureStrategy ??= await this.composeStrategy(job);
    const batches = Array.from(
      { length: Math.ceil(sourceOrders.length / 20) },
      (_, index) => sourceOrders.slice(index * 20, (index + 1) * 20)
    );
    const legacyFirst = existingUnits[0]!;
    job.planningSlots = slots;
    job.units = job.units.filter(({ phase }) => phase !== "plan");
    batches.forEach((orders, index) => {
      const unit =
        index === 0
          ? legacyFirst
          : this.newUnit(
              job,
              "plan",
              `plan:${index + 1}`,
              orders,
              job.planVersion,
              now()
            );
      unit.sourceOrders = orders;
      unit.status = "pending";
      unit.inputRevision = hash({
        previous: unit.inputRevision,
        phase: "plan",
        sourceOrders: orders
      });
      delete unit.attemptId;
      delete unit.error;
      delete unit.outputHash;
      job.units.push(unit);
    });
    return true;
  }

  private async assertSource(job: TransformationJob) {
    const snapshot = await this.sources.snapshot(job.source);
    if (snapshot.fingerprint !== job.sourceFingerprint)
      throw new Error("来源正文或结构已改变，请新建任务以免混用旧方案。");
    return snapshot;
  }

  private async buildEvidence(
    job: TransformationJob,
    unit: TransformationUnit,
    snapshot: SourceSnapshot,
    budget: number
  ) {
    const decisions = await this.readPhaseResults<
      Extract<TransformationResult, { kind: "diagnosis" }>
    >(job, "diagnose", undefined, unit.sourceOrders);
    const allowedOrders = new Set(unit.sourceOrders);
    const allDecisions = decisions
      .flatMap(({ chapters }) => chapters)
      .filter(({ chapterOrder }) => allowedOrders.has(chapterOrder));
    const compactPlanning = unit.phase === "plan";
    const chapterOrders = snapshot.chapters.filter(({ order }) =>
      unit.sourceOrders.includes(order)
    );
    const keySourceOrders = compactPlanning
      ? [...allDecisions]
          .sort((a, b) => {
            const rank = (decision: TransformationDecision) =>
              decision.action === "merge"
                ? 0
                : decision.functions.includes("main_plot")
                  ? 1
                  : decision.functions.includes("foreshadowing")
                    ? 2
                    : 3;
            return rank(a) - rank(b) || a.chapterOrder - b.chapterOrder;
          })
          .slice(0, 3)
          .map(({ chapterOrder }) => chapterOrder)
      : unit.phase === "diagnose" ||
          unit.phase === "draft" ||
          unit.phase === "review"
        ? unit.sourceOrders
        : [];
    const selected = keySourceOrders.length
      ? await this.sources.chapters(snapshot, keySourceOrders)
      : [];
    const selectedTexts = new Map(
      selected.map(({ order, text }) => [order, text])
    );
    const data = chapterOrders.map((chapter) => ({
      order: chapter.order,
      title: chapter.title,
      card: chapter.card,
      text: selectedTexts.get(chapter.order) ?? ""
    }));
    const drafts =
      unit.phase === "review"
        ? await this.readReviewDrafts(job, unit.sectionId)
        : unit.phase === "draft"
          ? await this.readPreviousDrafts(job, unit.sectionId)
          : [];
    return buildTransformationEvidence({
      job,
      unit,
      snapshot,
      budget,
      decisions: allDecisions,
      chapters: data,
      drafts
    });
  }

  private async readPhaseResults<T extends TransformationResult>(
    job: TransformationJob,
    phase: TransformationUnit["phase"],
    current?: { unitId: string; result: TransformationResult },
    sourceOrders?: readonly number[]
  ): Promise<T[]> {
    const results: T[] = [];
    for (const unit of job.units.filter(
      (item) =>
        item.phase === phase &&
        item.status === "done" &&
        (!sourceOrders ||
          item.sourceOrders.some((order) => sourceOrders.includes(order)))
    )) {
      const record =
        current?.unitId === unit.id
          ? current.result
          : await this.store.result(job.id, unit.id);
      results.push(record as T);
    }
    return results;
  }

  private async readStrategyResults(
    job: TransformationJob,
    current?: { unitId: string; result: TransformationResult }
  ) {
    const entries = await Promise.all(
      job.units
        .filter(
          ({ phase, status }) => phase === "structure" && status === "done"
        )
        .map(async (unit) => ({
          unit,
          result: (current?.unitId === unit.id
            ? current.result
            : await this.store.result(job.id, unit.id)) as Extract<
            TransformationResult,
            { kind: "strategy" }
          >
        }))
    );
    return entries.sort(
      (a, b) =>
        (a.unit.sourceOrders[0] ?? 0) - (b.unit.sourceOrders[0] ?? 0) ||
        a.unit.id.localeCompare(b.unit.id)
    );
  }

  private assertResultKind(
    job: TransformationJob,
    unit: TransformationUnit,
    result: TransformationResult
  ) {
    const expected = {
      diagnose: "diagnosis",
      structure: "strategy",
      plan: "plan",
      draft: "draft",
      review: "review"
    }[unit.phase];
    if (result.kind !== expected)
      throw new Error(`单元 ${unit.id} 需要提交 ${expected} 类型结果。`);
    if (
      unit.phase === "draft" &&
      result.kind === "draft" &&
      result.sectionId !== unit.sectionId
    )
      throw new Error("正文结果的目标单元标识不匹配。");
    if (unit.phase === "diagnose" && result.kind === "diagnosis") {
      const orders = result.chapters.map(({ chapterOrder }) => chapterOrder);
      if (
        orders.length !== unit.sourceOrders.length ||
        new Set(orders).size !== unit.sourceOrders.length ||
        unit.sourceOrders.some((order) => !orders.includes(order))
      )
        throw new Error("诊断结果必须逐章覆盖当前单元的全部来源章节。");
    }
    if (unit.phase === "plan" && result.kind === "plan") {
      const expectedSlots = planningSlots(job, unit);
      const byId = new Map(
        result.sections.map((section) => [section.id, section])
      );
      if (
        result.sections.length !== expectedSlots.length ||
        expectedSlots.some((slot) => {
          const section = byId.get(slot.id);
          return (
            !section ||
            section.sourceOrders
              .slice()
              .sort((a, b) => a - b)
              .join(",") !==
              slot.sourceOrders
                .slice()
                .sort((a, b) => a - b)
                .join(",")
          );
        })
      )
        throw new Error(
          "方案必须使用证据中指定的稳定分节标识，并完整覆盖当前批次保留章节。"
        );
    }
    if (unit.phase === "review" && result.kind === "review") {
      const section = job.plan?.sections.find(
        ({ id }) => id === unit.sectionId
      );
      if (
        !section ||
        result.issues.some(
          (issue) =>
            (issue.sectionId && issue.sectionId !== section.id) ||
            issue.sourceOrders.some(
              (order) => !section.sourceOrders.includes(order)
            )
        )
      )
        throw new Error("终审问题引用了当前章节范围之外的内容。");
    }
  }

  private async advance(
    job: TransformationJob,
    current?: { unitId: string; result: TransformationResult }
  ) {
    const phaseUnits = job.units.filter(({ phase }) => phase === job.phase);
    if (
      !phaseUnits.length ||
      phaseUnits.some(({ status }) => status !== "done")
    ) {
      job.status = "idle";
      this.refreshNext(job);
      return;
    }
    const stamp = now();
    if (job.phase === "diagnose") {
      const diagnosticResults = await this.readPhaseResults<
        Extract<TransformationResult, { kind: "diagnosis" }>
      >(job, "diagnose", current);
      const retainedOrders = diagnosticResults
        .flatMap(({ chapters }) => chapters)
        .filter(({ action }) => action !== "delete")
        .map(({ chapterOrder }) => chapterOrder)
        .sort((a, b) => a - b);
      if (!retainedOrders.length)
        throw new Error(
          "诊断方案删除了全部来源章节，至少保留一章后才能生成新作品。"
        );
      job.phase = "structure";
      for (
        let offset = 0, index = 0;
        offset < retainedOrders.length;
        offset += 12, index++
      )
        job.units.push(
          this.newUnit(
            job,
            "structure",
            `structure:${index + 1}`,
            retainedOrders.slice(offset, offset + 12),
            job.planVersion,
            stamp
          )
        );
    } else if (job.phase === "structure") {
      const diagnosticResults = await this.readPhaseResults<
        Extract<TransformationResult, { kind: "diagnosis" }>
      >(job, "diagnose");
      const decisions = diagnosticResults.flatMap(({ chapters }) => chapters);
      job.structureStrategy = await this.composeStrategy(job, current);
      job.planningSlots = assignPlanningSlots(job, decisions);
      const retainedOrders = job.planningSlots
        .flatMap(({ sourceOrders }) => sourceOrders)
        .sort((a, b) => a - b);
      if (!retainedOrders.length)
        throw new Error(
          "诊断方案删除了全部来源章节，至少保留一章后才能生成新作品。"
        );
      const count = Math.max(1, Math.ceil(retainedOrders.length / 20));
      job.phase = "plan";
      for (let index = 0; index < count; index++) {
        const batch = ordersIn(retainedOrders, index, count);
        job.units.push(
          this.newUnit(
            job,
            "plan",
            `plan:${index + 1}`,
            batch,
            job.planVersion,
            stamp
          )
        );
      }
    } else if (job.phase === "plan") {
      await this.composePlan(job, current);
    } else if (job.phase === "draft") {
      job.phase = "review";
      for (const section of job.plan!.sections)
        job.units.push(
          this.newUnit(
            job,
            "review",
            `review:${section.id}`,
            section.sourceOrders,
            job.planVersion,
            stamp,
            section.id
          )
        );
    } else if (job.phase === "review") {
      if (job.units.some(({ status }) => status !== "done"))
        throw new Error("仍有未完成的改编单元，不能结束任务。");
      job.phase = "completed";
      job.status = "completed";
      delete job.nextUnitId;
      return;
    }
    job.status = "idle";
    this.refreshNext(job);
  }

  private async composePlan(
    job: TransformationJob,
    current?: { unitId: string; result: TransformationResult }
  ) {
    const planResults = await this.readPhaseResults<
      Extract<TransformationResult, { kind: "plan" }>
    >(job, "plan", current);
    const decisions = (
      await this.readPhaseResults<
        Extract<TransformationResult, { kind: "diagnosis" }>
      >(job, "diagnose", current)
    )
      .flatMap(({ chapters }) => chapters)
      .sort((a, b) => a.chapterOrder - b.chapterOrder);
    const strategy = job.structureStrategy ?? (await this.composeStrategy(job));
    job.structureStrategy = strategy;
    const sections = mergePlanSections(
      planResults.flatMap(({ sections }) => sections)
    );
    const plan = TransformationPlanSchema.parse({
      strategy,
      decisions,
      sections
    });
    const snapshot = await this.assertSource(job);
    validateTransformationPlan(
      plan,
      snapshot.chapters.map(({ order }) => order)
    );
    validatePlanningSlots(job, plan);
    job.plan = plan;
    job.planVersion += 1;
    job.phase = "plan_review";
    job.status = "idle";
    delete job.nextUnitId;
  }

  private async composeStrategy(
    job: TransformationJob,
    current?: { unitId: string; result: TransformationResult }
  ) {
    const entries = await this.readStrategyResults(job, current);
    if (!entries.length) throw new Error("改编策略结果缺失。");
    const first = entries[0]!.result.strategy;
    const last = entries.at(-1)!.result.strategy;
    const characterMerges = new Map<
      string,
      (typeof first.characterMerges)[number]
    >();
    const sourceArcs = entries
      .flatMap(({ result }) => result.strategy.arcs)
      .sort(
        (a, b) =>
          Math.min(...a.sourceOrders) - Math.min(...b.sourceOrders) ||
          a.title.localeCompare(b.title)
      );
    const arcGroupSize = Math.max(1, Math.ceil(sourceArcs.length / 100));
    const arcs = Array.from(
      { length: Math.ceil(sourceArcs.length / arcGroupSize) },
      (_, index) => {
        const group = sourceArcs.slice(
          index * arcGroupSize,
          (index + 1) * arcGroupSize
        );
        return {
          title: [...new Set(group.map(({ title }) => title))]
            .join(" / ")
            .slice(0, 256),
          summary: [...new Set(group.map(({ summary }) => summary))]
            .join("；")
            .slice(0, 2_000),
          sourceOrders: [
            ...new Set(group.flatMap(({ sourceOrders }) => sourceOrders))
          ].sort((a, b) => a - b)
        };
      }
    );
    for (const { result } of entries)
      for (const merge of result.strategy.characterMerges)
        characterMerges.set(hash(merge), merge);
    return TransformationPlanSchema.shape.strategy.parse({
      ...first,
      ending: last.ending,
      rules: [...new Set(entries.map(({ result }) => result.strategy.rules))]
        .join("\n")
        .slice(0, 8_000),
      characterMerges: [...characterMerges.values()],
      arcs
    });
  }

  private async ensureTarget(
    job: TransformationJob,
    snapshot: SourceSnapshot,
    paths: TransformationPaths
  ) {
    if (job.kind === "screenplay_adaptation") {
      if (job.plan!.sections.length > 100)
        throw new Error(
          "剧本项目最多支持 100 集，请减少方案分集数量后再批准。"
        );
      const id = `book_trans_${hash(job.id).slice(0, 32)}`;
      const input: CreateScriptBookInput = {
        title: job.options.targetTitle,
        genre: "其他",
        ...(snapshot.adaptationSource
          ? {
              adaptation: {
                source: snapshot.adaptationSource,
                planningNotes: `# 改编规划\n\n${JSON.stringify(job.plan, null, 2)}`
              }
            }
          : {})
      };
      const opened = await this.catalog.createManagedScriptBook(
        id,
        input,
        paths.book
      );
      if (
        opened.resource.id !== id ||
        opened.resource.title !== job.options.targetTitle
      )
        throw new Error("按恢复标识找到的剧本目标与当前方案不匹配。");
      const sections = job.plan!.sections.map((section) => ({
        clientSectionId: this.clientSectionId(job, section.id),
        title: section.title
      }));
      await this.catalog.createDraftSections({
        operationId: `transformation:${job.id}:sections`,
        bookId: id,
        sections
      });
      const directory = await this.catalog.managedProjectDirectory(id);
      const targetBook = await this.catalog.openBookProject(directory);
      for (const section of targetBook.resource.draft.sections) {
        if (section.body.content.trim())
          throw new Error("恢复发现剧本目标已有正文，已停止绑定以避免覆盖。");
      }
      return {
        kind: "script" as const,
        bookId: opened.resource.id,
        title: job.options.targetTitle
      };
    }
    const id = `longbook_${hash(job.id).slice(0, 32)}`;
    const existing = await this.longs.store.findBookDirectory(paths.book, id);
    const opened = existing
      ? await this.longs.catalog.openAtPath(existing)
      : await (async () => {
          const created = await this.longs.store.createBook(paths.book, {
            id,
            title: job.options.targetTitle,
            genre: "其他"
          });
          return this.longs.catalog.openAtPath(created.projectDirectory);
        })();
    if (opened.book.id !== id || opened.book.title !== job.options.targetTitle)
      throw new Error("按恢复标识找到的长篇目标与当前方案不匹配。");
    await this.ensureLongChapters(job, opened.projectDirectory);
    return {
      kind: "long" as const,
      bookId: opened.book.id,
      title: job.options.targetTitle
    };
  }

  private clientSectionId(job: TransformationJob, sectionId: string) {
    return `tr_${hash([job.id, sectionId]).slice(0, 32)}`;
  }

  private async ensureLongChapters(
    job: TransformationJob,
    projectDirectory: string
  ) {
    await this.longs.store.transactManaged(projectDirectory, async (loaded) => {
      const operations: ProjectTransactionFileOperation[] = [];
      const chapters = loaded.index.plot.chapterCards;
      const first = chapters[0];
      if (!first) throw new Error("新建长篇缺少首章结构。");
      const initialEntry = loaded.index.chapters.find(
        ({ chapterCardId }) => chapterCardId === first.id
      );
      if (!initialEntry) throw new Error("新建长篇首章文件索引缺失。");
      const existingByTitle = new Set(chapters.map(({ title }) => title));
      for (const [index, section] of job.plan!.sections.entries()) {
        const id =
          index === 0
            ? first.id
            : LongChapterCardIdSchema.parse(
                `chapter_${hash([job.id, section.id]).slice(0, 32)}`
              );
        const prior = chapters.find(({ id: chapterId }) => chapterId === id);
        let title = section.title;
        if (existingByTitle.has(title) && prior?.title !== title)
          title = `${safeName(title)} ${index + 1}`;
        existingByTitle.add(title);
        if (prior) {
          const priorFiles = loaded.index.chapters.find(
            ({ chapterCardId }) => chapterCardId === prior.id
          );
          if (
            !priorFiles ||
            priorFiles.commitId ||
            priorFiles.bodyStatus === "written"
          )
            throw new Error(
              "恢复发现长篇目标已有正文或账本记录，已停止绑定以避免覆盖。"
            );
          prior.title = title;
          continue;
        }
        const stamp = now();
        const ref = (fileId: string, filename: string) => ({
          id: fileId,
          path: chapterPath(id, filename),
          updatedAt: stamp
        });
        const volumeId = first.volumeId;
        loaded.index.plot.chapterCards.push({
          id,
          volumeId,
          primaryArcId: first.primaryArcId,
          title,
          narrativeOrder:
            chapters.filter((chapter) => chapter.volumeId === volumeId).length +
            1
        });
        loaded.index.chapters.push({
          chapterCardId: id,
          body: ref(longChapterBodyFileId(id), "body.md"),
          card: ref(longChapterCardFileId(id), "card.md"),
          characterState: ref(
            longChapterCharacterStateFileId(id),
            "character-state.md"
          ),
          handoff: ref(longChapterHandoffFileId(id), "handoff.md"),
          foreshadowingChanges: ref(
            longChapterForeshadowingChangesFileId(id),
            "foreshadowing-changes.md"
          ),
          worldReveals: null,
          characterContinuity: [],
          bodyStatus: "empty",
          commitId: null
        });
        for (const filename of [
          "body.md",
          "card.md",
          "character-state.md",
          "handoff.md",
          "foreshadowing-changes.md"
        ])
          operations.push({
            path: chapterPath(id, filename),
            content: "",
            expectedSha256: null
          });
      }
      LongWorkspaceIndexSnapshotSchema.parse(loaded.index);
      return { operations, result: undefined };
    });
  }

  private longChapterId(
    job: TransformationJob,
    sectionId: string,
    firstChapterId?: string
  ) {
    const index = job.plan!.sections.findIndex(({ id }) => id === sectionId);
    if (index === 0 && firstChapterId) return firstChapterId;
    return LongChapterCardIdSchema.parse(
      `chapter_${hash([job.id, sectionId]).slice(0, 32)}`
    );
  }

  private async readRecordContent(jobId: string, unitId: string) {
    try {
      const record = await this.store.record(jobId, unitId);
      return {
        path: this.store.recordPath(unitId),
        content: JSON.stringify(record)
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  private async readPreviousDrafts(job: TransformationJob, sectionId?: string) {
    if (!sectionId || !job.plan) return [];
    const index = job.plan.sections.findIndex(({ id }) => id === sectionId);
    const previous = job.plan.sections[index - 1];
    if (!previous) return [];
    const saved = await this.readSavedDraft(job, previous.id);
    return saved ? [{ ...saved, relation: "previous" as const }] : [];
  }

  private async readReviewDrafts(job: TransformationJob, sectionId?: string) {
    if (!sectionId || !job.plan) return [];
    const index = job.plan.sections.findIndex(({ id }) => id === sectionId);
    if (index < 0) return [];
    const neighboring = job.plan.sections.slice(
      Math.max(0, index - 1),
      Math.min(job.plan.sections.length, index + 2)
    );
    return (
      await Promise.all(
        neighboring.map((section, offset) =>
          this.readSavedDraft(job, section.id).then((draft) =>
            draft
              ? {
                  ...draft,
                  relation:
                    section.id === sectionId
                      ? ("current" as const)
                      : offset === 0 && index > 0
                        ? ("previous" as const)
                        : ("next" as const)
                }
              : undefined
          )
        )
      )
    ).filter((draft): draft is NonNullable<typeof draft> => Boolean(draft));
  }

  private async readSavedDraft(job: TransformationJob, sectionId: string) {
    if (!job.plan || !job.target) return undefined;
    const unit = job.units.find(
      ({ phase, sectionId: candidate, status }) =>
        phase === "draft" && candidate === sectionId && status === "done"
    );
    if (!unit) return undefined;
    const result = await this.store.result(job.id, unit.id);
    if (result.kind !== "draft") return undefined;
    const target = (await this.readTargetDrafts(job, new Set([sectionId])))[0];
    return target ? { ...target, endState: result.endState } : undefined;
  }

  private async readTargetDrafts(
    job: TransformationJob,
    onlySectionIds?: ReadonlySet<string>
  ) {
    if (!job.target) throw new Error("终审缺少目标作品。");
    const sections = job.plan!.sections;
    if (job.target.kind === "script") {
      const result = await this.catalog.createDraftSections({
        operationId: `transformation:${job.id}:sections`,
        bookId: job.target.bookId,
        sections: job.plan!.sections.map((section) => ({
          clientSectionId: this.clientSectionId(job, section.id),
          title: section.title
        }))
      });
      return result.sections
        .filter(({ clientSectionId }) => {
          const sectionId = job.plan!.sections.find(
            (item) => this.clientSectionId(job, item.id) === clientSectionId
          )?.id;
          return (
            !onlySectionIds ||
            (sectionId !== undefined && onlySectionIds.has(sectionId))
          );
        })
        .map(({ clientSectionId, section }) => ({
          sectionId: sections.find(
            (item) => this.clientSectionId(job, item.id) === clientSectionId
          )!.id,
          endState: "",
          body: section.body.content
        }));
    }
    const opened = await this.longs.catalog.open(job.target.bookId);
    return Promise.all(
      sections.map(async (section) => {
        if (onlySectionIds && !onlySectionIds.has(section.id)) return undefined;
        const chapterCardId = this.longChapterId(
          job,
          section.id,
          opened.book.workspaceIndex.plot.chapterCards[0]?.id
        );
        const chapter = opened.book.workspaceIndex.chapters.find(
          ({ chapterCardId: id }) => id === chapterCardId
        );
        if (!chapter)
          throw new Error(`目标长篇章节「${section.title}」已删除。`);
        return {
          sectionId: section.id,
          endState: "",
          body: (
            await readSecureTextFile(
              opened.projectDirectory,
              chapter.body.path,
              32 * 1024 * 1024
            )
          ).content
        };
      })
    ).then((drafts) =>
      drafts.filter((draft): draft is NonNullable<typeof draft> =>
        Boolean(draft)
      )
    );
  }
}
