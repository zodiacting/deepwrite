export interface ChapterRange {
  start: number;
  end: number;
}

/** Clamp typed values into the book and keep the pair ordered around the edited side. */
export function normalizeChapterRange(
  range: { start: unknown; end: unknown },
  total: number,
  anchor: "start" | "end"
): ChapterRange {
  const clamp = (value: unknown) =>
    Math.max(1, Math.min(Math.max(1, total), Math.round(Number(value) || 1)));
  const start = clamp(range.start);
  const end = clamp(range.end);
  return anchor === "start"
    ? { start, end: Math.max(start, end) }
    : { start: Math.min(start, end), end };
}

/** The source reader preserves front matter as a separate row, not chapter 1.
 * Only the explicit sample shortcut may skip that row; never discard prologues. */
export function sampleChapterRange(source: {
  chapters: readonly { title: string }[];
  diagnostics: readonly { code: string }[];
}): ChapterRange {
  const separatePreface =
    source.chapters.length > 1 &&
    source.chapters[0]?.title === "正文前内容" &&
    source.diagnostics.some(({ code }) => code === "preface_detected");
  const start = separatePreface ? 2 : 1;
  return { start, end: Math.min(start + 49, source.chapters.length) };
}
