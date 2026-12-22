import { createId } from "@maomaoxiezuo/shared";
import {
  StoryBlockPackSchema,
  type StoryBlockLibraryCoreOperation,
  type StoryBlockPack
} from "@maomaoxiezuo/contracts";
import type { LongWorkspaceService } from "../long-workspace-service";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import { DecompositionJobStateStore } from "../long-book-decomposition/job-state-store";
import { DecompositionRecordStore } from "../long-book-decomposition/record-store";
import { materializeDecompositionStoryBlocks } from "../long-book-decomposition/story-blocks-materializer";
import { StoryBlockLibraryStore } from "./store";
import { chapterRecord, packSummary, now } from "./helpers";
import { sha256Text, type StoryBlockChapterText } from "./ranges";

export interface StoryBlockLibraryServiceDeps {
  workspaceDirectory: string;
  longs?: LongWorkspaceService;
  analysisSources?: LongBookAnalysisSourceStore;
}
function validateSourceRange(
  range: { start: number; end: number },
  chapterCount: number
): void {
  if (range.start < 1 || range.end < range.start || range.end > chapterCount)
    throw new Error(`来源章节范围无效，章节总数为 ${chapterCount}。`);
}
export class StoryBlockSourceImporter {
  constructor(
    private readonly deps: StoryBlockLibraryServiceDeps,
    private readonly store: StoryBlockLibraryStore
  ) {}
  async createPackFromSource(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "createPackFromSource" }
    >
  ): Promise<StoryBlockPack> {
    return this.store.withWorkspaceLock(async () => {
      const source = input.source;
      let title = input.title;
      const author = input.author;
      let genre = input.genre;
      let chapters: StoryBlockChapterText[];
      let fingerprint: string | undefined;
      let sourceId: string | undefined;
      let sourceRevision: number | undefined;
      let bookId: string | undefined;
      let decompositionJobId: string | undefined;
      let supplementaryLongBookId: string | undefined;
      let sourceRange = { start: 1, end: 1 };
      if (source.kind === "analysis_source") {
        const store =
          this.deps.analysisSources ??
          new LongBookAnalysisSourceStore(this.deps.workspaceDirectory);
        const loaded = await store.load(source.sourceId, source.sourceRevision);
        sourceRange = source.range ?? {
          start: loaded.chapters[0]?.order ?? 1,
          end: loaded.chapters.at(-1)?.order ?? 1
        };
        validateSourceRange(sourceRange, loaded.chapters.length);
        chapters = loaded.chapters
          .filter(
            (chapter) =>
              chapter.order >= sourceRange.start &&
              chapter.order <= sourceRange.end
          )
          .map((chapter) => ({
            chapterId: chapter.id,
            order: chapter.order,
            title: chapter.title,
            text: chapter.text
          }));
        title = title ?? loaded.name;
        sourceId = loaded.id;
        sourceRevision = loaded.revision ?? source.sourceRevision ?? 1;
        fingerprint = loaded.fingerprint;
      } else if (source.kind === "long_book") {
        if (!this.deps.longs) throw new Error("创建长篇剧情块包需要长篇服务。");
        const opened = await this.deps.longs.catalog.open(source.bookId);
        const index = opened.book.workspaceIndex;
        const volumeOrder = new Map(
          index.plot.volumes.map((volume) => [volume.id, volume.order])
        );
        const cards = [...index.plot.chapterCards].sort(
          (a, b) =>
            (volumeOrder.get(a.volumeId) ?? 999999) -
              (volumeOrder.get(b.volumeId) ?? 999999) ||
            a.narrativeOrder - b.narrativeOrder
        );
        chapters = [];
        for (const [position, card] of cards.entries()) {
          const file = index.chapters.find(
            (entry) => entry.chapterCardId === card.id
          )?.body;
          if (!file) continue;
          let text = "";
          let offset = 0;
          while (true) {
            const page = await this.deps.longs.readDocument({
              bookId: source.bookId,
              fileId: file.id,
              offset,
              maxCharacters: 262_144
            });
            text += page.content;
            if (page.nextOffset === null) break;
            offset = page.nextOffset;
          }
          chapters.push({
            chapterId: card.id,
            order: position + 1,
            title: card.title,
            text
          });
        }
        title = title ?? opened.book.title;
        genre = genre ?? opened.book.genre;
        bookId = source.bookId;
        fingerprint = sha256Text(
          chapters.map((chapter) => chapter.text).join("\n")
        );
        sourceRange = {
          start: chapters[0]?.order ?? 1,
          end: chapters.at(-1)?.order ?? 1
        };
      } else {
        const state = new DecompositionJobStateStore(
          this.deps.workspaceDirectory
        );
        const job = await state.load(source.jobId);
        const store =
          this.deps.analysisSources ??
          new LongBookAnalysisSourceStore(this.deps.workspaceDirectory);
        const loaded = await store.load(
          job.source.sourceId,
          job.source.sourceRevision
        );
        sourceRange = job.source.range;
        validateSourceRange(sourceRange, loaded.chapters.length);
        chapters = loaded.chapters
          .filter(
            (chapter) =>
              chapter.order >= sourceRange.start &&
              chapter.order <= sourceRange.end
          )
          .map((chapter) => ({
            chapterId: chapter.id,
            order: chapter.order,
            title: chapter.title,
            text: chapter.text
          }));
        title = title ?? loaded.name;
        sourceId = loaded.id;
        sourceRevision = loaded.revision;
        fingerprint = loaded.fingerprint;
        decompositionJobId = job.id;
        if (job.target?.kind === "long")
          supplementaryLongBookId = job.target.bookId;
      }
      const packId = createId("story_block_pack");
      const at = now();
      const storedChapters = chapters.map(chapterRecord);
      const initialPack = StoryBlockPackSchema.parse({
        schemaVersion: 1,
        packId,
        revision: 1,
        title: title ?? "剧情块包",
        ...(author ? { author } : {}),
        ...(genre ? { genre } : {}),
        tags: input.tags ?? [],
        source: {
          kind: source.kind === "long_book" ? "long_book" : "analysis_source",
          ...(sourceId ? { sourceId } : {}),
          ...(sourceRevision ? { sourceRevision } : {}),
          ...(bookId ? { bookId } : {}),
          fingerprint:
            fingerprint ??
            sha256Text(chapters.map((chapter) => chapter.text).join("\n")),
          range: sourceRange,
          chapterCount: chapters.length,
          ...(decompositionJobId ? { decompositionJobId } : {}),
          ...(supplementaryLongBookId ? { supplementaryLongBookId } : {})
        },
        chapters: storedChapters.map(({ text: _text, ...chapter }) => chapter),
        blocks: [],
        createdAt: at,
        updatedAt: at
      });
      const blocks =
        source.kind === "decomposition"
          ? await this.importDecompositionBlocks(chapters, source.jobId)
          : [];
      const pack = StoryBlockPackSchema.parse({ ...initialPack, blocks });
      await this.store.writePack(pack, storedChapters, packSummary(pack));
      return this.store.readPack(packId);
    });
  }
  private async importDecompositionBlocks(
    chapters: StoryBlockChapterText[],
    jobId: string
  ) {
    const state = new DecompositionJobStateStore(this.deps.workspaceDirectory);
    const job = await state.load(jobId);
    if (job.status !== "completed")
      throw new Error("只能导入已完成的整书拆解任务。");
    const records = new DecompositionRecordStore((id) => state.directory(id));
    const blocks = await materializeDecompositionStoryBlocks(
      job,
      chapters,
      (id) => records.record(job, id)
    );
    if (!blocks.length) throw new Error("拆解任务没有可导入的非空剧情块。");
    return blocks;
  }
}
