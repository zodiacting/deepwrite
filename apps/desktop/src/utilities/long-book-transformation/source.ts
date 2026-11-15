import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  type ScriptAdaptationSource,
  type TransformationSource,
  type TransformationSourceView,
  type LongBookAnalysisChapter
} from "@maomaoxiezuo/contracts";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import type { FolderCatalogStore } from "../folder-catalog-store";
import type { LongWorkspaceService } from "../long-workspace-service";
import { DecompositionJobStateStore } from "../long-book-decomposition/job-state-store";
import { DecompositionRecordStore } from "../long-book-decomposition/record-store";
import {
  readDecompositionCards,
  readDecompositionRegistry
} from "../long-book-decomposition/query-records";
import { DecompositionRecordsReader } from "../long-book-decomposition/records-reader";
import { orderedChapters } from "../long-material-pack/source-reader";
import { readSecureTextFile } from "../long-project-store/io";

export const transformationHash = (value: unknown) =>
  createHash("sha256")
    .update(typeof value === "string" ? value : JSON.stringify(value))
    .digest("hex");
export interface SourceChapter {
  id: string;
  order: number;
  title: string;
  characters: number;
  sha256: string;
  path?: string;
  card: string;
}
export interface SourceSnapshot {
  adaptationSource?: ScriptAdaptationSource;
  title: string;
  fingerprint: string;
  chapters: SourceChapter[];
  context: string;
  imported?: { sourceId: string; sourceRevision: number; fingerprint: string };
  long?: { bookId: string; projectDirectory: string; structureHash: string };
}
export class TransformationSources {
  constructor(
    readonly workspace: string,
    readonly longs: LongWorkspaceService,
    readonly catalog: FolderCatalogStore
  ) {}
  async list(): Promise<TransformationSourceView[]> {
    const result: TransformationSourceView[] = [];
    for (const job of await new DecompositionJobStateStore(
      this.workspace
    ).list())
      if (job.status === "completed")
        result.push({
          source: { kind: "decomposition", jobId: job.id },
          title: job.source.title,
          chapterCount: job.source.chapterCount,
          characterCount: job.source.characterCount,
          updatedAt: job.updatedAt
        });
    const listed = await this.longs.catalog.list();
    for (const book of listed.books)
      result.push({
        source: { kind: "long", bookId: book.id },
        title: book.title,
        chapterCount: book.navigation.counts.chapterCards,
        characterCount: 0,
        updatedAt: book.updatedAt
      });
    const imported = new LongBookAnalysisSourceStore(this.workspace);
    for (const source of (await imported.list()).sources) {
      try {
        const names = await readdir(
          join(imported.directory, source.id, "confirmations")
        );
        for (const name of names.filter((n) => n.endsWith(".json"))) {
          const confirmed = await imported.readConfirmation(
            source.id,
            name.slice(0, -5)
          );
          result.push({
            source: {
              kind: "imported",
              sourceId: source.id,
              sourceRevision: confirmed.sourceRevision,
              confirmationId: confirmed.id
            },
            title: source.name,
            chapterCount: confirmed.range.end - confirmed.range.start + 1,
            characterCount: source.characterCount,
            updatedAt: confirmed.confirmedAt
          });
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    return result;
  }
  async snapshot(source: TransformationSource): Promise<SourceSnapshot> {
    if (source.kind === "long") {
      const opened = await this.longs.catalog.open(source.bookId);
      const index = opened.book.workspaceIndex;
      const chapters: SourceChapter[] = [];
      for (const { card, files, number } of orderedChapters(index)) {
        if (!files?.body) continue;
        const body = await readSecureTextFile(
          opened.projectDirectory,
          files.body.path,
          32 * 1024 * 1024
        );
        if (!body.content.trim())
          throw new Error(`第 ${number} 章没有完整正文，请补齐后再加工。`);
        const text = await readSecureTextFile(
          opened.projectDirectory,
          files.card.path,
          32 * 1024 * 1024
        );
        chapters.push({
          id: card.id,
          order: number,
          title: card.title,
          characters: body.content.length,
          sha256: body.sha256,
          path: files.body.path,
          card: text.content
        });
      }
      if (!chapters.length) throw new Error("来源长篇没有可加工的正文。");
      const context = (
        await readSecureTextFile(
          opened.projectDirectory,
          index.bookLine.path,
          32 * 1024 * 1024
        )
      ).content;
      const structureHash = transformationHash(
        orderedChapters(index).map(({ card, files }) => ({
          card,
          body: files?.body.path
        }))
      );
      return {
        title: opened.book.title,
        adaptationSource: { bookId: source.bookId, title: opened.book.title },
        fingerprint: transformationHash({ chapters, context }),
        chapters,
        context,
        long: {
          bookId: source.bookId,
          projectDirectory: opened.projectDirectory,
          structureHash
        }
      };
    }
    const imported = new LongBookAnalysisSourceStore(this.workspace);
    let sourceId: string,
      sourceRevision: number,
      fingerprint: string,
      range: { start: number; end: number },
      title: string,
      context = "";
    let cards = new Map<number, string>();
    let adaptationSource: ScriptAdaptationSource | undefined;
    if (source.kind === "decomposition") {
      const state = new DecompositionJobStateStore(this.workspace),
        job = await state.load(source.jobId);
      if (job.status !== "completed")
        throw new Error("请先完成整书拆解，再复用拆解成果。");
      ({ sourceId, sourceRevision, fingerprint, range } = job.source);
      title = job.source.title;
      if (job.target?.kind === "long")
        adaptationSource = { bookId: job.target.bookId, title };
      const reader = new DecompositionRecordsReader(
        this.longs,
        this.catalog,
        new DecompositionRecordStore((id) => state.directory(id))
      );
      const readings = await readDecompositionCards(job, reader);
      cards = new Map(
        readings.flatMap((c) =>
          c.chapters.map((ch) => [ch.order, JSON.stringify(ch)] as const)
        )
      );
      const { updatedAt: _updatedAt, ...registryContext } =
        await readDecompositionRegistry(job, reader);
      context = JSON.stringify(registryContext);
    } else {
      ({ sourceId, sourceRevision } = source);
      const confirm = await imported.readConfirmation(
        sourceId,
        source.confirmationId
      );
      if (confirm.sourceRevision !== sourceRevision)
        throw new Error("导入来源的确认版本不匹配。");
      ({ fingerprint, range } = confirm);
      title = (await imported.load(sourceId, sourceRevision)).name;
    }
    const raw = await imported.load(sourceId, sourceRevision);
    if (raw.fingerprint !== fingerprint) throw new Error("来源指纹发生变化。");
    const chapters = raw.chapters
      .filter((c) => c.order >= range.start && c.order <= range.end)
      .map((c) => ({
        id: c.id,
        order: c.order,
        title: c.title,
        characters: c.text.length,
        sha256: transformationHash(c.text),
        card: cards.get(c.order) ?? ""
      }));
    return {
      title,
      fingerprint: transformationHash({
        fingerprint,
        range,
        chapters,
        context
      }),
      chapters,
      context,
      ...(adaptationSource ? { adaptationSource } : {}),
      imported: { sourceId, sourceRevision, fingerprint }
    };
  }
  async chapters(
    snapshot: SourceSnapshot,
    orders: number[]
  ): Promise<LongBookAnalysisChapter[]> {
    if (snapshot.imported) {
      const raw = await new LongBookAnalysisSourceStore(this.workspace).load(
        snapshot.imported.sourceId,
        snapshot.imported.sourceRevision
      );
      if (raw.fingerprint !== snapshot.imported.fingerprint)
        throw new Error("来源正文已变更，不能混用旧方案。");
      return raw.chapters.filter((c) => orders.includes(c.order));
    }
    if (!snapshot.long) throw new Error("缺少来源定位。");
    const opened = await this.longs.catalog.open(snapshot.long.bookId);
    if (
      transformationHash(
        orderedChapters(opened.book.workspaceIndex).map(({ card, files }) => ({
          card,
          body: files?.body.path
        }))
      ) !== snapshot.long.structureHash
    )
      throw new Error("来源章节结构已改变，请另建任务。");
    const result: LongBookAnalysisChapter[] = [];
    for (const chapter of snapshot.chapters.filter((c) =>
      orders.includes(c.order)
    )) {
      const body = await readSecureTextFile(
        opened.projectDirectory,
        chapter.path!,
        32 * 1024 * 1024
      );
      if (body.sha256 !== chapter.sha256)
        throw new Error(`来源第 ${chapter.order} 章已修改，请另建任务。`);
      result.push({
        id: chapter.id,
        order: chapter.order,
        title: chapter.title,
        text: body.content,
        charCount: body.content.length,
        sourceName: snapshot.title
      });
    }
    return result;
  }
}
