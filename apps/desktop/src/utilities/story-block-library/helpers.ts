import { createId } from "@maomaoxiezuo/shared";
import {
  StoryBlockMetaSchema,
  StoryBlockPackSummarySchema,
  type StoryBlock,
  type StoryBlockMetaPatch,
  type StoryBlockPack,
  type StoryBlockPackSummary
} from "@maomaoxiezuo/contracts";
import {
  buildStoryBlockChapterLabel,
  codePointLength,
  nonWhitespaceCodePointLength,
  normalizeBlockRanges,
  sha256Text,
  type ChapterMap,
  type StoryBlockChapterText
} from "./ranges";
import type { StoredChapter } from "./store";

export function now() {
  return new Date().toISOString();
}
export function packSummary(pack: StoryBlockPack): StoryBlockPackSummary {
  return StoryBlockPackSummarySchema.parse({
    packId: pack.packId,
    revision: pack.revision,
    title: pack.title,
    ...(pack.author ? { author: pack.author } : {}),
    ...(pack.genre ? { genre: pack.genre } : {}),
    tags: pack.tags,
    blockCount: pack.blocks.length,
    chapterCount: pack.chapters.length,
    totalChars: pack.chapters.reduce(
      (sum, chapter) => sum + chapter.charCount,
      0
    ),
    sourceKind: pack.source.kind,
    sourceId: pack.source.sourceId,
    sourceRevision: pack.source.sourceRevision,
    fingerprint: pack.source.fingerprint,
    range: pack.source.range,
    ...(pack.source.decompositionJobId
      ? { decompositionJobId: pack.source.decompositionJobId }
      : {}),
    ...(pack.source.supplementaryLongBookId
      ? { supplementaryLongBookId: pack.source.supplementaryLongBookId }
      : {}),
    updatedAt: pack.updatedAt
  });
}
export function chapterRecord(chapter: StoryBlockChapterText): StoredChapter {
  return {
    chapterId: chapter.chapterId,
    order: chapter.order,
    title: chapter.title,
    charCount: nonWhitespaceCodePointLength(chapter.text),
    codePointLength: codePointLength(chapter.text),
    textSha256: sha256Text(chapter.text),
    text: chapter.text
  };
}
export function chapterMap(chapters: readonly StoredChapter[]): ChapterMap {
  return new Map(
    chapters.map((chapter) => [
      chapter.chapterId,
      {
        chapterId: chapter.chapterId,
        order: chapter.order,
        title: chapter.title,
        text: chapter.text
      }
    ])
  );
}
export function blockFromRanges(input: {
  blockId?: string;
  title: string;
  summary: string;
  ranges: ReturnType<typeof normalizeBlockRanges>["ranges"];
  scopeKind: StoryBlock["scopeKind"];
  origin: StoryBlock["origin"];
  meta?: Parameters<typeof StoryBlockMetaSchema.parse>[0];
  order: number;
  derivedFromBlockIds?: string[];
  createdAt?: string;
}): StoryBlock {
  const at = input.createdAt ?? now();
  const meta = StoryBlockMetaSchema.parse(input.meta ?? {});
  return {
    blockId: input.blockId ?? createId("story_block"),
    revision: 1,
    order: input.order,
    title: input.title,
    summary: input.summary,
    scopeKind: input.scopeKind,
    chapterLabel: buildStoryBlockChapterLabel(input.ranges, input.scopeKind),
    ranges: input.ranges,
    charCount: input.ranges.reduce(
      (sum, range) => sum + range.endCodePoint - range.startCodePoint,
      0
    ),
    estimatedTokens: Math.ceil(
      input.ranges.reduce(
        (sum, range) => sum + range.endCodePoint - range.startCodePoint,
        0
      ) / 4
    ),
    meta,
    origin: input.origin,
    ...(input.derivedFromBlockIds?.length
      ? { derivedFromBlockIds: input.derivedFromBlockIds }
      : {}),
    createdAt: at,
    updatedAt: at
  };
}

export function mergeStoryBlockMeta(
  current: StoryBlock["meta"],
  patch: StoryBlockMetaPatch
): StoryBlock["meta"] {
  return StoryBlockMetaSchema.parse({
    characters:
      patch.characters === undefined ? current.characters : patch.characters,
    ...(patch.conflict === undefined
      ? current.conflict === undefined
        ? {}
        : { conflict: current.conflict }
      : { conflict: patch.conflict }),
    ...(patch.hookOrPayoff === undefined
      ? current.hookOrPayoff === undefined
        ? {}
        : { hookOrPayoff: current.hookOrPayoff }
      : { hookOrPayoff: patch.hookOrPayoff }),
    ...(patch.turnSummary === undefined
      ? current.turnSummary === undefined
        ? {}
        : { turnSummary: current.turnSummary }
      : { turnSummary: patch.turnSummary }),
    tags: patch.tags === undefined ? current.tags : patch.tags
  });
}

export function nextPack(
  pack: StoryBlockPack,
  blocks: StoryBlock[]
): StoryBlockPack {
  const at = now();
  return {
    ...pack,
    revision: pack.revision + 1,
    blocks: blocks.map((block, index) => ({ ...block, order: index + 1 })),
    updatedAt: at
  };
}
