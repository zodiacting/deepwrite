import {
  StoryBlockPackSchema,
  type StoryBlockLibraryCoreOperation,
  type StoryBlockPack
} from "@maomaoxiezuo/contracts";
import { StoryBlockLibraryStore, type StoredChapter } from "./store";
import {
  chapterMap,
  mergeStoryBlockMeta,
  nextPack,
  now,
  packSummary
} from "./helpers";
import {
  buildStoryBlockChapterLabel,
  codePointLength,
  makeRange,
  normalizeBlockRanges
} from "./ranges";

export class StoryBlockBlockOperations {
  constructor(private readonly store: StoryBlockLibraryStore) {}
  private async mutate(
    packId: string,
    expectedRevision: number,
    operation: (
      pack: StoryBlockPack,
      chapters: StoredChapter[]
    ) => Promise<StoryBlockPack> | StoryBlockPack
  ): Promise<StoryBlockPack> {
    return this.store.withWorkspaceLock(async () => {
      const pack = await this.store.readPack(packId);
      if (pack.revision !== expectedRevision)
        throw new Error(`剧情块包版本冲突，当前为 ${pack.revision}。`);
      const chapters = await this.store.readChapters(packId);
      const next = StoryBlockPackSchema.parse(await operation(pack, chapters));
      await this.store.writePack(next, chapters, packSummary(next));
      return next;
    });
  }
  async updatePackMeta(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "updatePackMeta" }
    >
  ) {
    return this.mutate(input.packId, input.expectedRevision, (pack) =>
      StoryBlockPackSchema.parse({
        ...pack,
        revision: pack.revision + 1,
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.author !== undefined ? { author: input.author } : {}),
        ...(input.genre !== undefined ? { genre: input.genre } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        updatedAt: now()
      })
    );
  }
  async deletePack(packId: string, expectedRevision: number) {
    return this.store.withWorkspaceLock(async () => {
      await this.store.removePack(packId, expectedRevision);
      return { deleted: true as const };
    });
  }
  async updateBlock(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "updateBlock" }>
  ) {
    return this.mutate(
      input.packId,
      input.expectedRevision,
      (pack, chapters) => {
        const map = chapterMap(chapters);
        const block = pack.blocks.find(
          (item) => item.blockId === input.blockId
        );
        if (!block) throw new Error("剧情块不存在。");
        let ranges = block.ranges;
        let scopeKind = block.scopeKind;
        if (input.expandToFullChapter) {
          const normalized = normalizeBlockRanges(
            map,
            block.ranges.map((range) =>
              makeRange(
                map.get(range.chapterId)!,
                0,
                codePointLength(map.get(range.chapterId)!.text),
                "full_chapter"
              )
            )
          );
          ranges = normalized.ranges;
          scopeKind = normalized.scopeKind;
        }
        const updated = {
          ...block,
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.summary !== undefined ? { summary: input.summary } : {}),
          ...(input.meta
            ? {
                meta: mergeStoryBlockMeta(block.meta, input.meta)
              }
            : {}),
          ranges,
          scopeKind,
          chapterLabel: buildStoryBlockChapterLabel(ranges, scopeKind),
          charCount: ranges.reduce(
            (sum, range) => sum + range.endCodePoint - range.startCodePoint,
            0
          ),
          estimatedTokens: Math.ceil(
            ranges.reduce(
              (sum, range) => sum + range.endCodePoint - range.startCodePoint,
              0
            ) / 4
          ),
          revision: block.revision + 1,
          updatedAt: now()
        };
        return nextPack(
          pack,
          pack.blocks.map((item) =>
            item.blockId === block.blockId ? updated : item
          )
        );
      }
    );
  }
  async reorderBlocks(
    input: Extract<
      StoryBlockLibraryCoreOperation,
      { operation: "reorderBlocks" }
    >
  ) {
    return this.mutate(input.packId, input.expectedRevision, (pack) => {
      if (
        new Set(input.blockIds).size !== input.blockIds.length ||
        input.blockIds.length !== pack.blocks.length ||
        input.blockIds.some(
          (id) => !pack.blocks.some((block) => block.blockId === id)
        )
      )
        throw new Error("重排列表必须完整且不重复。");
      return nextPack(
        pack,
        input.blockIds.map((id) =>
          pack.blocks.find((block) => block.blockId === id)!
        )
      );
    });
  }
  async deleteBlock(
    input: Extract<StoryBlockLibraryCoreOperation, { operation: "deleteBlock" }>
  ) {
    return this.mutate(input.packId, input.expectedRevision, (pack) => {
      if (!pack.blocks.some((block) => block.blockId === input.blockId))
        throw new Error("剧情块不存在。");
      return nextPack(
        pack,
        pack.blocks.filter((block) => block.blockId !== input.blockId)
      );
    });
  }
}
