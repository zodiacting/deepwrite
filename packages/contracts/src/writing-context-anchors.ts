import { z } from "zod";
import {
  InitialStyleAnchorSchema,
  type InitialStyleAnchor
} from "./initial-style-anchor";
import { createShortWorkspaceContentRevision } from "./workspace";
import {
  WRITING_CONTEXT_MAX_CHARACTERS,
  writingContextCharacterCount
} from "./writing-context-limits";

export const STYLE_ANCHOR_MAX_CHARACTERS = 1_500;
export const REVISION_RULE_MAX_CHARACTERS = 1_200;
export const AGENTS_MD_MAX_CHARACTERS = WRITING_CONTEXT_MAX_CHARACTERS;

const STYLE_START = "<!-- maomao:style-anchor:start -->";
const STYLE_END = "<!-- maomao:style-anchor:end -->";
const STYLE_START_LINE = /^<!-- maomao:style-anchor:start -->$/mu;
const STYLE_END_LINE = /^<!-- maomao:style-anchor:end -->$/mu;
const TRACK_PRESET_START = "<!-- maomao:track-preset:start -->";
const TRACK_PRESET_END = "<!-- maomao:track-preset:end -->";
export type WebnovelNarrativeMode = "shortdrama_adapted" | "standard_webnovel";
export const WEBNOVEL_NARRATIVE_MODES = [
  "shortdrama_adapted",
  "standard_webnovel"
] as const satisfies readonly WebnovelNarrativeMode[];
export const DEFAULT_WEBNOVEL_NARRATIVE_MODE: WebnovelNarrativeMode =
  "standard_webnovel";
export const NARRATIVE_MODE_START = "<!-- maomao:narrative-mode:start -->";
export const NARRATIVE_MODE_END = "<!-- maomao:narrative-mode:end -->";
const GENRE_SUITE_START = "<!-- maomao:genre-suite:start -->";
const GENRE_SUITE_END = "<!-- maomao:genre-suite:end -->";
export const STORY_SLOTS_START = "<!-- maomao:story-slots:start -->";
export const STORY_SLOTS_END = "<!-- maomao:story-slots:end -->";
const REVISION_HEADING = "## 作者改稿偏好（由修改分析沉淀）";

type Failure<R extends string> = {
  ok: false;
  reason: R | "exceeds_limit";
  totalChars: number;
  maxChars: number;
};

function normalize(content: string): string {
  return content.replace(/\r\n?/gu, "\n");
}

function clip(content: string, cap: number): string {
  return Array.from(content).slice(0, cap).join("");
}

function splice(
  content: string,
  start: number,
  end: number,
  block: string
): string {
  return [
    content.slice(0, start).trimEnd(),
    block,
    content.slice(end).trimStart()
  ]
    .filter(Boolean)
    .join("\n\n");
}

function failure<R extends string>(reason: R, content: string): Failure<R> {
  return {
    ok: false,
    reason,
    totalChars: writingContextCharacterCount(content),
    maxChars: AGENTS_MD_MAX_CHARACTERS
  };
}

function markedBlockOffsets(
  content: string,
  startMarker: string,
  endMarker: string
): { start: number; end: number } | null {
  const start = new RegExp(`^${startMarker}$`, "mu").exec(content);
  if (!start) return null;
  const bodyStart = start.index + start[0].length;
  const end = new RegExp(`^${endMarker}$`, "mu").exec(content.slice(bodyStart));
  if (!end) return null;
  return { start: start.index, end: bodyStart + end.index };
}

function upsertLeadingBlock<R extends string>(
  existingContent: string,
  rawBody: string,
  startMarker: string,
  endMarker: string,
  emptyReason: R
): { ok: true; content: string; totalChars: number } | Failure<R> {
  const existing = normalize(existingContent);
  const body = normalize(rawBody).trim();
  if (!body) return failure(emptyReason, existing);
  const block = [startMarker, body, endMarker].join("\n");
  const offsets = markedBlockOffsets(existing, startMarker, endMarker);
  const cleaned = offsets
    ? existing
    : existing
        .split("\n")
        .filter(
          (line) => line.trim() !== startMarker && line.trim() !== endMarker
        )
        .join("\n");
  const content = offsets
    ? splice(existing, offsets.start, offsets.end + endMarker.length, block)
    : [block, cleaned.trimStart()].filter(Boolean).join("\n\n");
  const totalChars = writingContextCharacterCount(content);
  if (totalChars > AGENTS_MD_MAX_CHARACTERS)
    return failure("exceeds_limit", content);
  return { ok: true, content, totalChars };
}

function extractMarkedBlock(
  content: string,
  startMarker: string,
  endMarker: string
): string | null {
  const normalized = normalize(content);
  const offsets = markedBlockOffsets(normalized, startMarker, endMarker);
  if (!offsets) return null;
  return normalized
    .slice(offsets.start + startMarker.length, offsets.end)
    .trim();
}

/** Keeps the selected web-novel narrative track near the front of AGENTS.md. */
export function upsertNarrativeModeInAgentsMd(content: string, body: string) {
  return upsertLeadingBlock(
    content,
    body,
    NARRATIVE_MODE_START,
    NARRATIVE_MODE_END,
    "empty_mode"
  );
}

/** Returns only text inside standalone narrative-mode marker lines. */
export function extractNarrativeModeBlockFromAgentsMd(
  content: string
): string | null {
  return extractMarkedBlock(content, NARRATIVE_MODE_START, NARRATIVE_MODE_END);
}

export function upsertGenreSuiteInAgentsMd(content: string, body: string) {
  return upsertLeadingBlock(
    content,
    body,
    GENRE_SUITE_START,
    GENRE_SUITE_END,
    "empty_suite"
  );
}

export function extractGenreSuiteBlockFromAgentsMd(
  content: string
): string | null {
  return extractMarkedBlock(content, GENRE_SUITE_START, GENRE_SUITE_END);
}

export function upsertStorySlotsInAgentsMd(content: string, body: string) {
  return upsertLeadingBlock(
    content,
    body,
    STORY_SLOTS_START,
    STORY_SLOTS_END,
    "empty_suite"
  );
}

export function extractStorySlotsBlockFromAgentsMd(
  content: string
): string | null {
  return extractMarkedBlock(content, STORY_SLOTS_START, STORY_SLOTS_END);
}

export function parseNarrativeModeFromAgentsMd(
  content: string
): WebnovelNarrativeMode | null {
  const block = extractNarrativeModeBlockFromAgentsMd(content);
  if (!block) return null;
  if (
    /(?:<!--\s*mode:\s*shortdrama_adapted\s*-->|\bmode:\s*shortdrama_adapted\b)/iu.test(
      block
    )
  )
    return "shortdrama_adapted";
  if (
    /(?:<!--\s*mode:\s*standard_webnovel\s*-->|\bmode:\s*standard_webnovel\b)/iu.test(
      block
    )
  )
    return "standard_webnovel";
  if (/短剧改编向/iu.test(block)) return "shortdrama_adapted";
  if (/正常网文向/iu.test(block)) return "standard_webnovel";
  return null;
}

/** Returns only text inside standalone style-anchor marker lines. */
export function extractStyleAnchorBlockFromAgentsMd(
  content: string
): string | null {
  const normalized = normalize(content);
  const start = STYLE_START_LINE.exec(normalized);
  if (!start) return null;
  const afterStart = normalized.slice(start.index + STYLE_START.length);
  const end = STYLE_END_LINE.exec(afterStart);
  return end ? afterStart.slice(0, end.index).trim() : null;
}

/** Reads the original onboarding header from books created before genre-suite blocks. */
export function extractLegacyGenreSuiteFromAgentsMd(
  content: string
): string | null {
  const header =
    /^(?:> )?《[^\n]+?》的初始文风锚点（([^\n]+? · [^\n]+?｜匹配标签：[^\n]+?｜[ABC]档)）：/mu.exec(
      extractStyleAnchorBlockFromAgentsMd(content) ?? ""
    );
  return header ? `题材套件（${header[1]}）` : null;
}

export function upsertStyleAnchorInAgentsMd(
  existingContent: string,
  rawExcerpt: string,
  source?: Exclude<StyleAnchorSource, "none">,
  chapters: readonly BookStyleAnchorChapter[] = [],
  initialSample?: InitialStyleAnchor
):
  | {
      ok: true;
      content: string;
      excerptChars: number;
      totalChars: number;
      truncatedExcerpt: boolean;
    }
  | Failure<"empty_excerpt" | "invalid_chapters" | "invalid_sample"> {
  const excerpt = normalize(rawExcerpt).trim();
  let existing = normalize(existingContent);
  if (!excerpt) return failure("empty_excerpt", existing);
  if (
    source === "initial_excerpt" &&
    (!InitialStyleAnchorSchema.safeParse(initialSample).success ||
      initialSample?.excerpt !== excerpt)
  )
    return failure("invalid_sample", existing);
  if (
    source === "book_chapters" &&
    !BookStyleAnchorChaptersSchema.safeParse(chapters).success
  )
    return failure("invalid_chapters", existing);
  if (extractGenreSuiteBlockFromAgentsMd(existing) === null) {
    const legacySuite = extractLegacyGenreSuiteFromAgentsMd(existing);
    if (legacySuite) {
      // Check the shared limit after replacing the old excerpt.
      existing = [
        GENRE_SUITE_START,
        legacySuite,
        GENRE_SUITE_END,
        "",
        existing.trimStart()
      ].join("\n");
    }
  }
  const clipped = clip(excerpt, STYLE_ANCHOR_MAX_CHARACTERS);
  const block = [
    STYLE_START,
    ...(source ? [`<!-- maomao:style-source:${source} -->`] : []),
    ...(source === "book_chapters"
      ? [
          `<!-- maomao:style-chapters:${encodeURIComponent(JSON.stringify(chapters))} -->`
        ]
      : []),
    ...(source === "initial_excerpt" && initialSample
      ? [
          `<!-- maomao:initial-style-source:${encodeURIComponent(JSON.stringify({ ...initialSample, excerpt: undefined }))} -->`
        ]
      : []),
    ...(source === "initial_preset" || source === "initial_excerpt"
      ? [
          `<!-- maomao:initial-style-revision:${createShortWorkspaceContentRevision(clipped)} -->`
        ]
      : []),
    "## 本书文风锚点（Style Anchor）",
    source === "initial_excerpt"
      ? "以下为开书匹配的真实正文片段，可由作者手选章节替换。仅学习句式、节奏、对白与叙述口吻，严禁照搬原句、人物或剧情："
      : source === "initial_preset"
        ? "以下为旧版开书风格说明，不是真实正文样章："
        : "以下为作者选定的本书标杆正文片段。撰写正文时请对齐其句长节奏、断句呼吸感、对白密度与叙事口吻，但严禁照搬原句或剧情：",
    "",
    ...clipped.split("\n").map((line) => `> ${line}`),
    STYLE_END
  ].join("\n");
  return replaceStyleBlock(existing, block, clipped, excerpt);
}

/** Persist only the digest; the private passage is resolved afresh in Main. */
export function upsertInitialStyleReference(existing: string, sha256: string) {
  if (!/^[a-f0-9]{64}$/u.test(sha256))
    return failure("invalid_sample", existing);
  return replaceStyleBlock(
    normalize(existing),
    [
      STYLE_START,
      "<!-- maomao:style-source:initial_excerpt -->",
      `<!-- maomao:initial-style-ref:${sha256} -->`,
      STYLE_END
    ].join("\n"),
    "",
    ""
  );
}

export function initialStyleReference(content: string): string | undefined {
  return /<!-- maomao:initial-style-ref:([a-f0-9]{64}) -->/u.exec(
    extractStyleAnchorBlockFromAgentsMd(content) ?? ""
  )?.[1];
}

function replaceStyleBlock(
  existing: string,
  block: string,
  clipped: string,
  excerpt: string
) {
  const start = STYLE_START_LINE.exec(existing)?.index ?? -1;
  const afterStart =
    start < 0 ? "" : existing.slice(start + STYLE_START.length);
  const endMatch = STYLE_END_LINE.exec(afterStart);
  const end = endMatch ? start + STYLE_START.length + endMatch.index : -1;
  const content =
    start >= 0 && end >= 0
      ? splice(existing, start, end + STYLE_END.length, block)
      : splice(existing, existing.length, existing.length, block);
  const totalChars = writingContextCharacterCount(content);
  if (totalChars > AGENTS_MD_MAX_CHARACTERS)
    return failure("exceeds_limit", content);
  return {
    ok: true as const,
    content,
    excerptChars: writingContextCharacterCount(clipped),
    totalChars,
    truncatedExcerpt: clipped !== excerpt
  };
}

/** Replaces the onboarding-owned commercial track block without touching other rules. */
export function upsertTrackPresetInAgentsMd(
  existingContent: string,
  presetBody: string
): { ok: true; content: string; totalChars: number } | Failure<"empty_preset"> {
  const existing = normalize(existingContent);
  const body = normalize(presetBody).trim();
  if (!body) return failure("empty_preset", existing);
  const block = [TRACK_PRESET_START, body, TRACK_PRESET_END].join("\n");
  const start =
    /^<!-- maomao:track-preset:start -->$/mu.exec(existing)?.index ?? -1;
  const afterStart =
    start < 0 ? "" : existing.slice(start + TRACK_PRESET_START.length);
  const endMatch = /^<!-- maomao:track-preset:end -->$/mu.exec(afterStart);
  const end = endMatch
    ? start + TRACK_PRESET_START.length + endMatch.index
    : -1;
  const content =
    start >= 0 && end >= 0
      ? splice(existing, start, end + TRACK_PRESET_END.length, block)
      : splice(existing, existing.length, existing.length, block);
  const totalChars = writingContextCharacterCount(content);
  if (totalChars > AGENTS_MD_MAX_CHARACTERS)
    return failure("exceeds_limit", content);
  return { ok: true, content, totalChars };
}

/** Markdown headings outside fenced code, retaining offsets for minimal replacement. */
function headings(content: string) {
  const result: Array<{
    text: string;
    level: number;
    start: number;
    end: number;
  }> = [];
  let offset = 0;
  let fence = "";
  for (const line of content.split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})/u.exec(line)?.[1];
    if (marker && !fence) fence = marker;
    else if (
      fence &&
      marker &&
      marker[0] === fence[0] &&
      marker.length >= fence.length
    )
      fence = "";
    else if (!fence) {
      const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/u.exec(line);
      if (match)
        result.push({
          text: match[2]!,
          level: match[1]!.length,
          start: offset,
          end: offset + line.length
        });
    }
    offset += line.length + 1;
  }
  return result;
}

export function appendRevisionPreferenceToAgentsMd(
  existingContent: string,
  entry: { title: string; description?: string; body: string }
):
  | { ok: true; content: string; totalChars: number; truncatedEntry: boolean }
  | Failure<"empty_entry"> {
  const existing = normalize(existingContent);
  const title = entry.title.replace(/\s+/gu, " ").trim();
  const body = normalize(entry.body).trim();
  if (!title || !body) return failure("empty_entry", existing);
  const clipped = clip(body, REVISION_RULE_MAX_CHARACTERS);
  const description = entry.description?.replace(/\s+/gu, " ").trim();
  const block = [`### ${title}`, description, clipped]
    .filter(Boolean)
    .join("\n\n");
  const all = headings(existing);
  const section = all.find(
    (heading) =>
      heading.level === 2 && heading.text === REVISION_HEADING.slice(3)
  );
  let content: string;
  if (section) {
    const sectionEnd =
      all.find((heading) => heading.start > section.start && heading.level <= 2)
        ?.start ?? existing.length;
    const same = all.find(
      (heading) =>
        heading.start > section.start &&
        heading.start < sectionEnd &&
        heading.level === 3 &&
        heading.text === title
    );
    const end = same
      ? (all.find((heading) => heading.start > same.start && heading.level <= 3)
          ?.start ?? existing.length)
      : sectionEnd;
    content = splice(existing, same?.start ?? sectionEnd, end, block);
  } else {
    content = splice(
      existing,
      existing.length,
      existing.length,
      `${REVISION_HEADING}\n\n${block}`
    );
  }
  const totalChars = writingContextCharacterCount(content);
  if (totalChars > AGENTS_MD_MAX_CHARACTERS)
    return failure("exceeds_limit", content);
  return { ok: true, content, totalChars, truncatedEntry: clipped !== body };
}

export {
  extractBookChapterStyleAnchorExcerpt,
  isUserStyleSample
} from "./writing-context-style-excerpt";
export type StyleAnchorSource =
  | "none"
  | "initial_preset"
  | "initial_excerpt"
  | "book_chapter_1"
  | "book_chapters"
  | "author_prose"
  | "fingerprint";

export function styleAnchorSourceFromAgentsMd(
  content: string
): StyleAnchorSource {
  const outside = content.replace(
    /<!-- maomao:style-anchor:start -->[\s\S]*?<!-- maomao:style-anchor:end -->/gu,
    ""
  );
  if (/^#{1,6}[^\n]*(?:文风锚点|Style Anchor)/imu.test(outside))
    return "author_prose";
  const block = extractStyleAnchorBlockFromAgentsMd(content);
  if (!block) return "none";
  if (block.includes("<!-- maomao:style-source:initial_excerpt -->"))
    return "initial_excerpt";
  if (block.includes("<!-- maomao:style-source:author_prose -->"))
    return "author_prose";
  if (
    block.includes("<!-- maomao:style-source:fingerprint -->") ||
    /【实测定量节奏指纹】|来源：本地真实样章/u.test(block)
  )
    return "fingerprint";
  if (block.includes("<!-- maomao:style-source:initial_preset -->")) {
    const excerpt = block
      .split("\n")
      .filter((line) => line.startsWith("> "))
      .map((line) => line.slice(2))
      .join("\n");
    return block.includes(
      `<!-- maomao:initial-style-revision:${createShortWorkspaceContentRevision(excerpt)} -->`
    )
      ? "initial_preset"
      : "author_prose";
  }
  if (block.includes("<!-- maomao:style-source:book_chapters -->"))
    return "book_chapters";
  if (/<!--\s*maomao:style-source:\s*book_chapter_1\s*-->/u.test(block))
    return "book_chapter_1";
  return "author_prose";
}

export function styleAnchorExcerptFromAgentsMd(content: string): string {
  const block = extractStyleAnchorBlockFromAgentsMd(content);
  if (block === null) {
    const all = headings(normalize(content));
    const anchor = all.find((heading) =>
      /文风锚点|style anchor/iu.test(heading.text)
    );
    if (!anchor) return "";
    const end =
      all.find(
        (heading) =>
          heading.start > anchor.start && heading.level <= anchor.level
      )?.start ?? content.length;
    return clip(
      normalize(content).slice(anchor.end, end).trim(),
      STYLE_ANCHOR_MAX_CHARACTERS
    );
  }
  return block
    .split("\n")
    .filter((line) => line.startsWith("> "))
    .map((line) => line.slice(2))
    .join("\n")
    .trim();
}

/** A damaged/truncated initial sample must never become an apparently valid anchor. */
export function initialStyleAnchorFromAgentsMd(
  content: string
): InitialStyleAnchor | null {
  if (styleAnchorSourceFromAgentsMd(content) !== "initial_excerpt") return null;
  const block = extractStyleAnchorBlockFromAgentsMd(content) ?? "";
  const match = /<!-- maomao:initial-style-source:([^\s]+) -->/u.exec(block);
  const excerpt = styleAnchorExcerptFromAgentsMd(content);
  if (
    !match ||
    !block.includes(
      `<!-- maomao:initial-style-revision:${createShortWorkspaceContentRevision(excerpt)} -->`
    )
  )
    return null;
  try {
    const result = InitialStyleAnchorSchema.safeParse({
      ...JSON.parse(decodeURIComponent(match[1]!)),
      excerpt
    });
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Stable chapter identity; the prose itself remains in the existing anchor block. */
export const BookStyleAnchorChapterSchema = z.strictObject({
  id: z.string().min(1).max(1000),
  kind: z.enum(["chapter", "section"]),
  documentId: z.string().min(1).max(1000),
  title: z.string().min(1).max(1000)
});
export type BookStyleAnchorChapter = z.infer<
  typeof BookStyleAnchorChapterSchema
>;
const BookStyleAnchorChaptersSchema = z
  .array(BookStyleAnchorChapterSchema)
  .min(1)
  .max(50)
  .refine(
    (chapters) =>
      new Set(chapters.map((chapter) => chapter.documentId)).size ===
      chapters.length
  );

export function styleAnchorChaptersFromAgentsMd(
  content: string
): BookStyleAnchorChapter[] {
  const block = extractStyleAnchorBlockFromAgentsMd(content) ?? "";
  const match = /<!-- maomao:style-chapters:([^\s]+) -->/u.exec(block);
  if (!match || styleAnchorSourceFromAgentsMd(content) !== "book_chapters")
    return [];
  try {
    const parsed = BookStyleAnchorChaptersSchema.safeParse(
      JSON.parse(decodeURIComponent(match[1]!))
    );
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}
