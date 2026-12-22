import { createHash } from "node:crypto";
import {
  STORY_BLOCK_TEXT_MAX_LENGTH,
  StoryBlockRangeSchema,
  type StoryBlockRange,
  type StoryBlockScopeKind
} from "@maomaoxiezuo/contracts";

export interface StoryBlockChapterText {
  chapterId: string;
  order: number;
  title: string;
  text: string;
}
export type ChapterMap = Map<string, StoryBlockChapterText>;

export function codePointLength(text: string): number {
  return Array.from(text).length;
}
export function nonWhitespaceCodePointLength(text: string): number {
  return Array.from(text.replace(/\s+/gu, "")).length;
}
export function sliceCodePoints(
  text: string,
  start: number,
  end: number
): string {
  return Array.from(text).slice(start, end).join("");
}
export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
export function makeRange(
  chapter: StoryBlockChapterText,
  startCodePoint: number,
  endCodePoint: number,
  coverage: StoryBlockRange["coverage"]
): StoryBlockRange {
  const length = codePointLength(chapter.text);
  if (
    startCodePoint < 0 ||
    endCodePoint <= startCodePoint ||
    endCodePoint > length
  )
    throw new Error("剧情块范围超出章节正文边界。");
  return StoryBlockRangeSchema.parse({
    chapterId: chapter.chapterId,
    chapterOrder: chapter.order,
    startCodePoint,
    endCodePoint,
    sha256: sha256Text(
      sliceCodePoints(chapter.text, startCodePoint, endCodePoint)
    ),
    coverage
  });
}

export function normalizeBlockRanges(
  chapters: ChapterMap,
  rawRanges: readonly StoryBlockRange[]
): { ranges: StoryBlockRange[]; scopeKind: StoryBlockScopeKind } {
  const normalized = normalizeRanges(chapters, rawRanges);
  assertBlockTextReadable(chapters, normalized.ranges);
  return normalized;
}

export function assertBlockTextReadable(
  chapters: ChapterMap,
  ranges: readonly StoryBlockRange[]
): void {
  // The Reader joins segments with one newline. Zod compares UTF-16 length.
  let length = ranges.length - 1;
  for (const range of ranges) {
    const chapter = chapters.get(range.chapterId);
    if (!chapter) throw new Error(`章节不存在：${range.chapterId}`);
    length += sliceCodePoints(
      chapter.text,
      range.startCodePoint,
      range.endCodePoint
    ).length;
    if (length > STORY_BLOCK_TEXT_MAX_LENGTH)
      throw new Error(
        `剧情块拼接正文超过 ${STORY_BLOCK_TEXT_MAX_LENGTH} 字符的回读上限，请拆成多个剧情块。`
      );
  }
}

function normalizeRanges(
  chapters: ChapterMap,
  rawRanges: readonly StoryBlockRange[]
): { ranges: StoryBlockRange[]; scopeKind: StoryBlockScopeKind } {
  const parsed = rawRanges.map((range) => StoryBlockRangeSchema.parse(range));
  const chapterIds = [...new Set(parsed.map((range) => range.chapterId))];
  if (!chapterIds.length) throw new Error("剧情块至少需要一个范围。");
  if (chapterIds.length >= 2) {
    const ranges = chapterIds
      .map((id) => {
        const chapter = chapters.get(id);
        if (!chapter) throw new Error(`章节不存在：${id}`);
        return makeRange(
          chapter,
          0,
          codePointLength(chapter.text),
          "full_chapter"
        );
      })
      .sort((a, b) => a.chapterOrder - b.chapterOrder);
    return { ranges, scopeKind: "cross_chapter_full" };
  }
  const chapter = chapters.get(chapterIds[0]!);
  if (!chapter) throw new Error(`章节不存在：${chapterIds[0]}`);
  const sorted = parsed.sort((a, b) => a.startCodePoint - b.startCodePoint);
  const length = codePointLength(chapter.text);
  const merged: Array<{
    startCodePoint: number;
    endCodePoint: number;
    coverage: StoryBlockRange["coverage"];
  }> = [];
  for (const range of sorted) {
    const current = merged.at(-1);
    if (current && range.startCodePoint <= current.endCodePoint) {
      current.endCodePoint = Math.max(current.endCodePoint, range.endCodePoint);
    } else {
      merged.push({
        startCodePoint: range.startCodePoint,
        endCodePoint: range.endCodePoint,
        coverage: range.coverage
      });
    }
  }
  const full =
    merged.length === 1 &&
    merged[0]!.startCodePoint === 0 &&
    merged[0]!.endCodePoint === length;
  if (full)
    return {
      ranges: [makeRange(chapter, 0, length, "full_chapter")],
      scopeKind: "single_chapter_full"
    };
  return {
    ranges: merged.map((range) =>
      makeRange(
        chapter,
        range.startCodePoint,
        range.endCodePoint,
        range.coverage
      )
    ),
    scopeKind: "single_chapter_segment"
  };
}

export function buildStoryBlockChapterLabel(
  ranges: readonly StoryBlockRange[],
  scopeKind: StoryBlockScopeKind
): string {
  const orders = [...new Set(ranges.map((range) => range.chapterOrder))].sort(
    (a, b) => a - b
  );
  const chapters =
    orders.length > 1 &&
    orders.every(
      (order, index) => index === 0 || order === orders[index - 1]! + 1
    )
      ? `第${orders[0]}–${orders.at(-1)}章`
      : orders.map((order) => `第${order}章`).join("、");
  const suffix =
    scopeKind === "single_chapter_segment" || scopeKind === "excerpt"
      ? "事件片段"
      : "整章全文";
  return `${chapters} · ${suffix}`;
}

export function mergeBlockRanges(
  chapters: ChapterMap,
  ranges: readonly StoryBlockRange[]
): { ranges: StoryBlockRange[]; scopeKind: StoryBlockScopeKind } {
  return normalizeBlockRanges(chapters, ranges);
}

export function splitBlockRanges(
  chapters: ChapterMap,
  ranges: readonly StoryBlockRange[],
  split:
    | { mode: "by_chapter"; afterChapterOrder: number }
    | { mode: "within_chapter"; chapterId: string; splitCodePoint: number }
): [
  { ranges: StoryBlockRange[]; scopeKind: StoryBlockScopeKind },
  { ranges: StoryBlockRange[]; scopeKind: StoryBlockScopeKind }
] {
  const ordered = [...ranges].sort(
    (a, b) =>
      a.chapterOrder - b.chapterOrder || a.startCodePoint - b.startCodePoint
  );
  let left: StoryBlockRange[] = [];
  let right: StoryBlockRange[] = [];
  if (split.mode === "by_chapter") {
    left = ordered.filter(
      (range) => range.chapterOrder <= split.afterChapterOrder
    );
    right = ordered.filter(
      (range) => range.chapterOrder > split.afterChapterOrder
    );
  } else {
    if (new Set(ordered.map((range) => range.chapterId)).size > 1)
      throw new Error("跨章剧情块只能按章节切分。");
    const chapter = chapters.get(split.chapterId);
    if (!chapter || ordered[0]?.chapterId !== split.chapterId)
      throw new Error("章节内切分点必须属于剧情块所在章节。");
    for (const range of ordered) {
      if (range.endCodePoint <= split.splitCodePoint) left.push(range);
      else if (range.startCodePoint >= split.splitCodePoint) right.push(range);
      else {
        left.push(
          makeRange(
            chapter,
            range.startCodePoint,
            split.splitCodePoint,
            range.coverage
          )
        );
        right.push(
          makeRange(
            chapter,
            split.splitCodePoint,
            range.endCodePoint,
            range.coverage
          )
        );
      }
    }
  }
  if (!left.length || !right.length)
    throw new Error("切分必须产生两个非空剧情块。");
  return [
    normalizeBlockRanges(chapters, left),
    normalizeBlockRanges(chapters, right)
  ];
}
