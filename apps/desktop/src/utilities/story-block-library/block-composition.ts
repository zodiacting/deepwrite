import {
  StoryBlockPackSchema,
  type StoryBlock,
  type StoryBlockLibraryCoreOperation,
  type StoryBlockPack
} from "@maomaoxiezuo/contracts";
import { StoryBlockLibraryStore, type StoredChapter } from "./store";
import {
  blockFromRanges,
  chapterMap,
  mergeStoryBlockMeta,
  nextPack,
  packSummary
} from "./helpers";
import {
  codePointLength,
  makeRange,
  mergeBlockRanges,
  normalizeBlockRanges,
  splitBlockRanges
} from "./ranges";

export class StoryBlockCompositionOperations {
  constructor(private readonly store: StoryBlockLibraryStore) {}
  private async mutate(
    packId: string,
    expectedRevision: number,
    operation: (
      pack: StoryBlockPack,
      chapters: StoredChapter[]
    ) => StoryBlockPack
  ): Promise<StoryBlockPack> {
    return this.store.withWorkspaceLock(async () => {
      const pack = await this.store.readPack(packId);
      if (pack.revision !== expectedRevision)
        throw new Error(`剧情块包版本冲突，当前为 ${pack.revision}。`);
      const chapters = await this.store.readChapters(packId);
      const next = StoryBlockPackSchema.parse(operation(pack, chapters));
      await this.store.writePack(next, chapters, packSummary(next));
      return next;
    });
  }
  async mergeBlocks(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "mergeBlocks" }>
  ) {
    return this.mutate(
      input.packId,
      input.expectedRevision,
      (pack, chapters) => {
        const selected = input.blockIds.map((id) =>
          pack.blocks.find((block) => block.blockId === id)
        );
        if (selected.some((block) => !block))
          throw new Error("待合并剧情块不存在。");
        const blocks = selected as StoryBlock[];
        const map = chapterMap(chapters);
        const normalized = mergeBlockRanges(
          map,
          blocks.flatMap((block) => block.ranges)
        );
        const merged = blockFromRanges({
          title: input.title ?? blocks[0]!.title,
          summary:
            input.summary ?? blocks.map((block) => block.summary).join("\n"),
          ranges: normalized.ranges,
          scopeKind: normalized.scopeKind,
          origin: "merged",
          meta: input.meta
            ? mergeStoryBlockMeta(blocks[0]!.meta, input.meta)
            : blocks[0]!.meta,
          order: Math.min(...blocks.map((block) => block.order)),
          derivedFromBlockIds: blocks.map((block) => block.blockId)
        });
        return nextPack(
          pack,
          [
            ...pack.blocks.filter(
              (block) => !input.blockIds.includes(block.blockId)
            ),
            merged
          ].sort((a, b) => a.order - b.order)
        );
      }
    );
  }
  async splitBlock(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "splitBlock" }>
  ) {
    return this.mutate(
      input.packId,
      input.expectedRevision,
      (pack, chapters) => {
        const block = pack.blocks.find(
          (item) => item.blockId === input.blockId
        );
        if (!block) throw new Error("剧情块不存在。");
        const map = chapterMap(chapters);
        const [first, second] = splitBlockRanges(
          map,
          block.ranges,
          input.split
        );
        const firstBlock = blockFromRanges({
          title: input.firstTitle ?? `${block.title}（前）`,
          summary: input.firstSummary ?? block.summary,
          ranges: first.ranges,
          scopeKind: first.scopeKind,
          origin: "split",
          order: block.order,
          derivedFromBlockIds: [block.blockId]
        });
        const secondBlock = blockFromRanges({
          title: input.secondTitle ?? `${block.title}（后）`,
          summary: input.secondSummary ?? block.summary,
          ranges: second.ranges,
          scopeKind: second.scopeKind,
          origin: "split",
          order: block.order + 1,
          derivedFromBlockIds: [block.blockId]
        });
        return nextPack(
          pack,
          [
            ...pack.blocks.filter((item) => item.blockId !== block.blockId),
            firstBlock,
            secondBlock
          ].sort((a, b) => a.order - b.order)
        );
      }
    );
  }
  async createManualBlock(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "createManualBlock" }
    >
  ) {
    return this.mutate(
      input.packId,
      input.expectedRevision,
      (pack, chapters) => {
        const map = chapterMap(chapters);
        const raw =
          input.selection.mode === "chapters"
            ? input.selection.chapterIds.map((id) => {
                const chapter = map.get(id);
                if (!chapter) throw new Error(`章节不存在：${id}`);
                return makeRange(
                  chapter,
                  0,
                  codePointLength(chapter.text),
                  "full_chapter"
                );
              })
            : [
                makeRange(
                  map.get(input.selection.chapterId)!,
                  input.selection.startCodePoint,
                  input.selection.endCodePoint,
                  "excerpt"
                )
              ];
        const normalized = normalizeBlockRanges(map, raw);
        const block = blockFromRanges({
          title: input.title,
          summary: input.summary,
          ranges: normalized.ranges,
          scopeKind: normalized.scopeKind,
          origin: "manual",
          ...(input.meta ? { meta: input.meta } : {}),
          order: input.insertAfterBlockId
            ? (pack.blocks.find(
                (item) => item.blockId === input.insertAfterBlockId
              )?.order ?? pack.blocks.length) + 1
            : pack.blocks.length + 1
        });
        const blocks = [...pack.blocks];
        const index = input.insertAfterBlockId
          ? blocks.findIndex(
              (item) => item.blockId === input.insertAfterBlockId
            ) + 1
          : blocks.length;
        blocks.splice(index < 1 ? blocks.length : index, 0, block);
        return nextPack(pack, blocks);
      }
    );
  }
}
