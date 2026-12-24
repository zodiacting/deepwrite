import {
  CommandEnvelopeSchema,
  StoryBlockPackSchema,
  StoryBlockPackSummarySchema,
  StoryBlockReadResultSchema,
  type StoryBlockLibraryCoreOperation,
  createEnvelope,
  LongListBooksResultSchema,
  LongWorkspaceIndexResultSchema,
  LongReadDocumentResultSchema,
  LongBookAnalysisSourceSchema,
  LongBookAnalysisSavedSourceCatalogSchema,
  DecompositionJobsSchema,
  LongBookDecompositionJobSchema,
  DecompositionUnitViewSchema,
  type CommandEnvelope,
  type CommandResult,
  type LongWorkspaceFileReference
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
export type SourceContext = {
  core(command: CommandEnvelope): Promise<CommandResult>;
  getWorkspaceDirectory(): Promise<string | null>;
};
type ReadCommand =
  | "long.list"
  | "long.getWorkspaceIndex"
  | "long.readDocument"
  | "longBookAnalysis.coreSource"
  | "longBookDecomposition.coreAccess"
  | "storyBlockLibrary.core";
export class FusionCore {
  constructor(private context: SourceContext) {}
  private async request<T>(
    type: ReadCommand,
    payload: object,
    schema: { parse(raw: unknown): T }
  ) {
    const id = createId("cmd_plot_fusion");
    const result = await this.context.core(
      CommandEnvelopeSchema.parse(createEnvelope(type, payload, { id }))
    );
    if (result.status !== "accepted") throw new Error(result.error.message);
    if (result.requestId !== id) throw new Error("融梗资料请求不匹配。");
    return schema.parse(result.payload);
  }
  private workspace?: string;
  private async directory() {
    const path = await this.context.getWorkspaceDirectory();
    if (!path || (this.workspace && this.workspace !== path))
      throw new Error("工作目录不可用或已变更，请重新选择来源。");
    return (this.workspace = path);
  }
  async sources(excludeLongBookId?: string) {
    const rows = await this.request("long.list", {}, LongListBooksResultSchema);
    const longs = rows.books
      .filter((b) => b.id !== excludeLongBookId)
      .map((b) => ({
        kind: "long" as const,
        id: b.id,
        title: b.title
      }));
    if (!(await this.context.getWorkspaceDirectory())) return longs;
    const workspaceDirectory = await this.directory();
    const { sources } = await this.request(
      "longBookAnalysis.coreSource",
      { operation: "list", workspaceDirectory },
      LongBookAnalysisSavedSourceCatalogSchema
    );
    const jobs = await this.request(
      "longBookDecomposition.coreAccess",
      { operation: "list", workspaceDirectory },
      DecompositionJobsSchema
    );
    return [
      ...longs,
      ...sources.map((b) => ({
        kind: "saved" as const,
        id: b.id,
        title: b.name,
        chapterCount: b.chapterCount
      })),
      ...jobs
        .filter((j) => j.status === "completed")
        .map((j) => ({
          kind: "decomposition" as const,
          id: j.id,
          title: j.source.title,
          chapterCount: j.source.chapterCount
        }))
    ];
  }
  private async storyBlockRequest<T>(
    request: StoryBlockLibraryCoreOperation,
    schema: { parse(raw: unknown): T }
  ) {
    return this.request(
      "storyBlockLibrary.core",
      {
        workspaceDirectory: await this.directory(),
        request
      },
      schema
    );
  }
  async storyBlockPacks() {
    if (!(await this.context.getWorkspaceDirectory())) return [];
    return this.storyBlockRequest(
      { operation: "listPacks" },
      StoryBlockPackSummarySchema.array()
    );
  }
  storyBlockPack(packId: string) {
    return this.storyBlockRequest(
      { operation: "getPack", packId },
      StoryBlockPackSchema
    );
  }
  storyBlockText(packId: string, blockId: string) {
    return this.storyBlockRequest(
      { operation: "readBlockText", packId, blockId },
      StoryBlockReadResultSchema
    );
  }
  async load(sourceId: string, sourceRevision?: number) {
    const source = await this.request(
      "longBookAnalysis.coreSource",
      {
        workspaceDirectory: await this.directory(),
        operation: "load",
        sourceId,
        sourceRevision
      },
      LongBookAnalysisSourceSchema
    );
    if (
      source.id !== sourceId ||
      !source.revision ||
      !source.fingerprint ||
      (sourceRevision && source.revision !== sourceRevision)
    )
      throw new Error("原书版次不匹配，请重新选书。");
    return source;
  }
  async job(jobId: string) {
    const job = await this.request(
      "longBookDecomposition.coreAccess",
      {
        workspaceDirectory: await this.directory(),
        operation: "get",
        jobId,
        recover: false
      },
      LongBookDecompositionJobSchema
    );
    if (job.id !== jobId || job.status !== "completed")
      throw new Error("请选择已完成的拆书任务。");
    return job;
  }
  async unit(jobId: string, unitId: string) {
    const view = await this.request(
      "longBookDecomposition.coreAccess",
      {
        workspaceDirectory: await this.directory(),
        operation: "unit",
        jobId,
        unitId
      },
      DecompositionUnitViewSchema
    );
    if (view.unitId !== unitId) throw new Error("拆书单元不匹配。");
    return view.records;
  }
  async long(bookId: string) {
    const { workspaceIndex: ws, bookId: actual } = await this.request(
      "long.getWorkspaceIndex",
      { bookId },
      LongWorkspaceIndexResultSchema
    );
    if (actual !== bookId || ws.bookId !== bookId)
      throw new Error("长篇作品标识不匹配。");
    const files = new Map(ws.chapters.map((c) => [c.chapterCardId, c]));
    const chapters = ws.plot.chapterCards
      .sort((a, b) => a.narrativeOrder - b.narrativeOrder)
      .flatMap((c, position) => {
        const chapter = files.get(c.id);
        return chapter?.bodyStatus === "written"
          ? [{ id: c.id, title: c.title, body: chapter.body, position }]
          : [];
      });
    return { bookUpdatedAt: ws.updatedAt, chapters };
  }
  async body(bookId: string, file: LongWorkspaceFileReference) {
    let offset = 0,
      text = "";
    for (;;) {
      const page = await this.request(
        "long.readDocument",
        { bookId, fileId: file.id, offset },
        LongReadDocumentResultSchema
      );
      if (
        page.bookId !== bookId ||
        page.file.id !== file.id ||
        page.file.updatedAt !== file.updatedAt ||
        page.offset !== offset
      )
        throw new Error("长篇正文已变更，请重新选择。");
      text += page.content;
      if (page.nextOffset === null) return text;
      if (page.nextOffset <= offset) throw new Error("正文分页位置无效。");
      offset = page.nextOffset;
    }
  }
}
