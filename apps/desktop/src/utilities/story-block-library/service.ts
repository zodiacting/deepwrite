import {
  StoryBlockPackSchema,
  type StoryBlockLibraryCoreOperation,
  type StoryBlockPack,
  type StoryBlockReadResult
} from "@maomaoxiezuo/contracts";
import { StoryBlockLibraryStore, type StoredChapter } from "./store";
import { packSummary, chapterMap } from "./helpers";
import {
  StoryBlockSourceImporter,
  type StoryBlockLibraryServiceDeps
} from "./source-import";
import { StoryBlockBlockOperations } from "./block-ops";
import { StoryBlockCompositionOperations } from "./block-composition";
import {
  assertBlockTextReadable,
  codePointLength,
  sha256Text,
  sliceCodePoints
} from "./ranges";

export class StoryBlockLibraryService {
  readonly store: StoryBlockLibraryStore;
  private readonly importer: StoryBlockSourceImporter;
  private readonly operations: StoryBlockBlockOperations;
  private readonly composition: StoryBlockCompositionOperations;
  constructor(private readonly deps: StoryBlockLibraryServiceDeps) {
    this.store = new StoryBlockLibraryStore(deps.workspaceDirectory);
    this.importer = new StoryBlockSourceImporter(deps, this.store);
    this.operations = new StoryBlockBlockOperations(this.store);
    this.composition = new StoryBlockCompositionOperations(this.store);
  }
  async listPacks() {
    const { packs } = await this.store.readIndex();
    const summaries = [];
    for (const pack of packs) {
      summaries.push(
        pack.sourceKind === "analysis_source" &&
          (!pack.fingerprint || !pack.range)
          ? packSummary(await this.store.readPack(pack.packId))
          : pack
      );
    }
    return summaries;
  }
  async getPack(packId: string) {
    return this.store.readPack(packId);
  }
  async upsertPack(
    pack: StoryBlockPack,
    chapters: readonly StoredChapter[],
    expectedRevision?: number
  ): Promise<StoryBlockPack> {
    const parsed = StoryBlockPackSchema.parse(pack);
    const map = chapterMap(chapters);
    for (const block of parsed.blocks)
      assertBlockTextReadable(map, block.ranges);
    return this.store.withWorkspaceLock(async () => {
      if (expectedRevision !== undefined) {
        const current = (await this.store.readIndex()).packs.find(
          ({ packId }) => packId === parsed.packId
        );
        const revision = current?.revision ?? 0;
        if (revision !== expectedRevision)
          throw new Error("剧情块集已被修改或移除，请重新选择目标后创建任务。");
      }
      await this.store.writePack(parsed, chapters, packSummary(parsed));
      return parsed;
    });
  }
  createPackFromSource(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "createPackFromSource" }
    >
  ) {
    return this.importer.createPackFromSource(input);
  }
  updatePackMeta(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "updatePackMeta" }
    >
  ) {
    return this.operations.updatePackMeta(input);
  }
  deletePack(input: { packId: string; expectedRevision: number }) {
    return this.operations.deletePack(input.packId, input.expectedRevision);
  }
  updateBlock(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "updateBlock" }>
  ) {
    return this.operations.updateBlock(input);
  }
  reorderBlocks(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "reorderBlocks" }
    >
  ) {
    return this.operations.reorderBlocks(input);
  }
  deleteBlock(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "deleteBlock" }>
  ) {
    return this.operations.deleteBlock(input);
  }
  mergeBlocks(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "mergeBlocks" }>
  ) {
    return this.composition.mergeBlocks(input);
  }
  splitBlock(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "splitBlock" }>
  ) {
    return this.composition.splitBlock(input);
  }
  createManualBlock(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "createManualBlock" }
    >
  ) {
    return this.composition.createManualBlock(input);
  }
  async readBlockText(
    packId: string,
    blockId: string
  ): Promise<StoryBlockReadResult> {
    const pack = await this.store.readPack(packId);
    const block = pack.blocks.find((item) => item.blockId === blockId);
    if (!block) throw new Error("剧情块不存在。");
    const map = chapterMap(await this.store.readChapters(packId));
    const segments = block.ranges.map((range) => {
      const chapter = map.get(range.chapterId);
      if (!chapter) throw new Error(`剧情块章节不存在：${range.chapterId}`);
      const chapterRecord = pack.chapters.find(
        (item) => item.chapterId === chapter.chapterId
      );
      if (
        !chapterRecord ||
        sha256Text(chapter.text) !== chapterRecord.textSha256 ||
        codePointLength(chapter.text) !== chapterRecord.codePointLength
      ) {
        throw new Error("章节快照校验失败。");
      }
      const text = sliceCodePoints(
        chapter.text,
        range.startCodePoint,
        range.endCodePoint
      );
      if (sha256Text(text) !== range.sha256)
        throw new Error("剧情块章节快照校验失败，正文可能已损坏或被篡改。");
      return {
        chapterId: chapter.chapterId,
        chapterOrder: chapter.order,
        chapterTitle: chapter.title,
        startCodePoint: range.startCodePoint,
        endCodePoint: range.endCodePoint,
        chapterCodePointLength: codePointLength(chapter.text),
        coverage: range.coverage,
        sha256: range.sha256,
        text
      };
    });
    const text = segments.map((segment) => segment.text).join("\n");
    const first = segments[0]!;
    const chapter =
      segments.length === 1 ? map.get(first.chapterId) : undefined;
    const chapterContext = chapter
      ? {
          chapterId: first.chapterId,
          chapterOrder: first.chapterOrder,
          chapterTitle: first.chapterTitle,
          fullText: chapter.text,
          startCodePoint: first.startCodePoint,
          endCodePoint: first.endCodePoint
        }
      : undefined;
    return {
      packId,
      packRevision: pack.revision,
      block,
      text,
      contentHash: sha256Text(text),
      segments,
      ...(chapterContext ? { chapterContext } : {})
    };
  }
  async readPackChapter(packId: string, chapterId: string) {
    const pack = await this.store.readPack(packId);
    const chapter = pack.chapters.find((item) => item.chapterId === chapterId);
    if (!chapter) throw new Error("章节不存在。");
    const stored = (await this.store.readChapters(packId)).find(
      (item) => item.chapterId === chapterId
    );
    if (
      !stored ||
      sha256Text(stored.text) !== chapter.textSha256 ||
      codePointLength(stored.text) !== chapter.codePointLength
    )
      throw new Error("章节快照校验失败。");
    return { packId, packRevision: pack.revision, chapter, text: stored.text };
  }
}
