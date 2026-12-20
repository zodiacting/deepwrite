import type { PlotFusionBlock } from "@maomaoxiezuo/contracts";
import type { PlotFusionSourceReader } from "./source-reader";

function mergeCovered(
  intervals: readonly [number, number][],
  next: [number, number]
): [number, number][] {
  const sorted = [...intervals, next].sort((left, right) => left[0] - right[0]);
  const merged: [number, number][] = [];
  for (const interval of sorted) {
    const previous = merged.at(-1);
    if (!previous || interval[0] > previous[1]) merged.push([...interval]);
    else previous[1] = Math.max(previous[1], interval[1]);
  }
  return merged;
}

function uncovered(
  start: number,
  end: number,
  intervals: readonly [number, number][]
) {
  const result: [number, number][] = [];
  let cursor = start;
  for (const [coveredStart, coveredEnd] of intervals) {
    if (coveredEnd <= cursor) continue;
    if (coveredStart >= end) break;
    if (coveredStart > cursor)
      result.push([cursor, Math.min(end, coveredStart)]);
    cursor = Math.max(cursor, coveredEnd);
    if (cursor >= end) break;
  }
  if (cursor < end) result.push([cursor, end]);
  return result;
}

type PreviewResult = Awaited<
  ReturnType<PlotFusionSourceReader["previewBlock"]>
>;
export function uniqueSourceText(
  block: PlotFusionBlock,
  preview: PreviewResult,
  coverage: Map<string, [number, number][]>
) {
  const ref = block.sourceRef;
  const edition =
    preview.sourceEdition ??
    (ref.kind === "reference"
      ? [ref.kind, ref.catalogBookId, ref.editionId]
      : ref.kind === "saved"
        ? [ref.kind, ref.sourceId, ref.revision, ref.fingerprint]
        : ref.kind === "decomposition"
          ? [ref.kind, ref.jobId]
          : ref.kind === "long"
            ? [ref.kind, ref.bookId, ref.bookUpdatedAt]
            : null);
  if (!edition || !preview.segments)
    return { text: preview.text, charCount: preview.block.charCount };
  const sections: string[] = [];
  let charCount = 0;
  for (const segment of preview.segments) {
    const key = JSON.stringify([...edition, segment.chapterId]);
    const existing = coverage.get(key) ?? [];
    const codePoints = Array.from(segment.text);
    const segmentLength = segment.endCodePoint - segment.startCodePoint;
    if (codePoints.length !== segmentLength)
      throw new Error("原文区间字符边界不匹配，请刷新后重试。");
    for (const [start, end] of uncovered(
      segment.startCodePoint,
      segment.endCodePoint,
      existing
    )) {
      const text = codePoints
        .slice(start - segment.startCodePoint, end - segment.startCodePoint)
        .join("");
      if (!text) continue;
      sections.push(
        `[章节 ${segment.chapterId} · 码点 ${start}–${end}]\n${text}`
      );
      charCount += end - start;
    }
    coverage.set(
      key,
      mergeCovered(existing, [segment.startCodePoint, segment.endCodePoint])
    );
  }
  return {
    text:
      sections.join("\n\n") ||
      "（本块原文范围与已授权参考块重叠，已去重，不重复注入。）",
    charCount
  };
}
