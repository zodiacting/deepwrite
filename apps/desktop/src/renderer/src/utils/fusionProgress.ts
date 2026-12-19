import type {
  FusionProgress,
  FusionFinding,
  LongBookAnalysisSource
} from "@maomaoxiezuo/contracts/renderer";
import { sampleChapterRange } from "../extras/long-book-decomposition/range-input";
import { fusionBodyLimit } from "./longFusionTrial";
import type { Reference, ReadingPage } from "./fusionEvidence";
import {
  extractHighlight,
  extractionPrompt,
  copiesEvidence,
  type Highlight
} from "./smartFusion";

export type SavedBook = Extract<Reference, { kind: "saved" }>;
export const maxCalls = 20;
type Segment = {
  chapterId: string;
  title: string;
  index: number;
  offset: number;
  length: number;
  startUnit: number;
  endUnit: number;
};
export type Track = {
  book: SavedBook;
  segments: Segment[];
  progress: FusionProgress;
  preview: Map<number, ReadingPage>;
};
export type Step = { track: Track; ordinal: number; page: ReadingPage };
export type Discovery = {
  track: Track;
  finding: FusionProgress["findings"][number];
};

// Ordinals are part of the v1 checkpoint format. Iterate Unicode once, keep
// only offsets, and don't count fragments too short to support a quotation.
export function segmentsOf(
  source: Pick<LongBookAnalysisSource, "chapters" | "diagnostics">
) {
  const all: Segment[] = [];
  for (
    let index = sampleChapterRange(source).start - 1;
    index < source.chapters.length;
    index++
  ) {
    const { text, id: chapterId, title } = source.chapters[index]!;
    let offset = 0,
      startUnit = 0,
      endUnit = 0,
      length = 0;
    function finish() {
      if (length >= 8 && [...text.slice(startUnit, endUnit).trim()].length >= 8)
        all.push({
          chapterId,
          title,
          index,
          offset,
          length,
          startUnit,
          endUnit
        });
      offset += length;
      startUnit = endUnit;
      length = 0;
    }
    for (const point of text) {
      endUnit += point.length;
      if (++length === fusionBodyLimit) finish();
    }
    if (length) finish();
  }
  if (!all.length) return [];
  // Start, midpoint and ending first; fill remaining pages in reading order.
  return [
    ...new Set([all[0]!, all[Math.floor(all.length / 2)]!, all.at(-1)!, ...all])
  ];
}
export function previewPage(
  book: SavedBook,
  source: LongBookAnalysisSource,
  segment: Segment
): ReadingPage {
  const { index, offset, length, startUnit, endUnit } = segment;
  const { id, title, volume, text } = source.chapters[index]!;
  return {
    book,
    chapterId: id,
    chapter: volume ? `${volume} · ${title}` : title,
    offset,
    content: text.slice(startUnit, endUnit),
    nextOffset: endUnit < text.length ? offset + length : null
  };
}
// Always serve the least-covered book first, including after a short budget
// or restart. The confirmed order stays fixed while the batch is running.
export function planBatch(tracks: Track[], limit: number): Step[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > maxCalls) return [];
  const cursors = tracks.map((track) => ({
    track,
    ordinal: track.progress.completed
  }));
  const steps: Step[] = [];
  while (steps.length < limit) {
    const next = cursors
      .filter(
        ({ track, ordinal }) =>
          ordinal < track.segments.length &&
          track.progress.findings.length + ordinal - track.progress.completed <
            2000
      )
      .sort((a, b) => a.ordinal - b.ordinal)[0];
    if (!next) break;
    const { track, ordinal } = next;
    const page = track.preview.get(ordinal);
    if (!page) break;
    steps.push({ track, ordinal, page });
    next.ordinal++;
  }
  return steps;
}
export function readingPrompt(page: ReadingPage, en: boolean) {
  return extractionPrompt(page.content, en, true);
}
const kinds = ["stakes", "reversal", "bond", "growth", "mystery"] as const;
export function parseFinding(
  raw: string,
  page: ReadingPage
): FusionFinding | null {
  if (raw.length > 20000) throw new Error("Invalid reply");
  const value = JSON.parse(
    raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu, "$1")
  );
  if (!value || Array.isArray(value) || typeof value !== "object")
    throw new Error("Invalid reply");
  if (!Object.keys(value).length) return null;
  const row = extractHighlight(raw, {
    page,
    start: page.offset,
    text: page.content
  });
  if (
    !row ||
    !kinds.includes(value.kind) ||
    copiesEvidence([row], row.focus) ||
    page.content.includes(row.focus)
  )
    throw new Error("Unverified evidence");
  const { event, appeal, focus, clip } = row;
  // The abstract mechanism can later go to another model. Check the whole
  // submitted page for copied phrasing, not just the highlighted sentence.
  const points = [...focus];
  for (let i = 0; i <= points.length - 12; i++) {
    if (page.content.includes(points.slice(i, i + 12).join("")))
      throw new Error("Copied passage");
  }
  return {
    event,
    appeal,
    focus,
    kind: value.kind,
    start: clip.start - page.offset,
    length: [...clip.text].length
  };
}
export function reconstruct(f: FusionFinding, page: ReadingPage): Highlight {
  const text = [...page.content].slice(f.start, f.start + f.length).join("");
  if (
    [...text].length !== f.length ||
    page.content.indexOf(text) !== page.content.lastIndexOf(text)
  )
    throw new Error("Stale evidence");
  return {
    clip: { page, start: page.offset + f.start, text },
    focus: f.focus,
    event: f.event,
    appeal: f.appeal,
    locked: false,
    selected: false
  };
}
export function suggestPair(items: Discovery[]) {
  const first = items[0];
  if (!first) return;
  const others = items.filter(
    (i) =>
      i.track.book.id !== first.track.book.id &&
      i.finding.focus !== first.finding.focus
  );
  const second =
    others.find((i) => i.finding.kind !== first.finding.kind) ?? others[0];
  if (second) return [first, second] as const;
}
