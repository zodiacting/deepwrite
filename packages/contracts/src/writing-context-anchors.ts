import {
  WRITING_CONTEXT_MAX_CHARACTERS,
  writingContextCharacterCount
} from "./writing-context-limits";

export const STYLE_ANCHOR_MAX_CHARACTERS = 1_500;
export const REVISION_RULE_MAX_CHARACTERS = 1_200;
export const AGENTS_MD_MAX_CHARACTERS = WRITING_CONTEXT_MAX_CHARACTERS;

const STYLE_START = "<!-- maomao:style-anchor:start -->";
const STYLE_END = "<!-- maomao:style-anchor:end -->";
const TRACK_PRESET_START = "<!-- maomao:track-preset:start -->";
const TRACK_PRESET_END = "<!-- maomao:track-preset:end -->";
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

export function upsertStyleAnchorInAgentsMd(
  existingContent: string,
  rawExcerpt: string
):
  | {
      ok: true;
      content: string;
      excerptChars: number;
      totalChars: number;
      truncatedExcerpt: boolean;
    }
  | Failure<"empty_excerpt"> {
  const existing = normalize(existingContent);
  const excerpt = normalize(rawExcerpt).trim();
  if (!excerpt) return failure("empty_excerpt", existing);
  const clipped = clip(excerpt, STYLE_ANCHOR_MAX_CHARACTERS);
  const block = [
    STYLE_START,
    "## 本书文风锚点（Style Anchor）",
    "以下为作者选定的本书标杆正文片段。撰写正文时请对齐其句长节奏、断句呼吸感、对白密度与叙事口吻，但严禁照搬原句或剧情：",
    "",
    ...clipped.split("\n").map((line) => `> ${line}`),
    STYLE_END
  ].join("\n");
  const start =
    /^<!-- maomao:style-anchor:start -->$/mu.exec(existing)?.index ?? -1;
  const afterStart =
    start < 0 ? "" : existing.slice(start + STYLE_START.length);
  const endMatch = /^<!-- maomao:style-anchor:end -->$/mu.exec(afterStart);
  const end = endMatch ? start + STYLE_START.length + endMatch.index : -1;
  const content =
    start >= 0 && end >= 0
      ? splice(existing, start, end + STYLE_END.length, block)
      : splice(existing, existing.length, existing.length, block);
  const totalChars = writingContextCharacterCount(content);
  if (totalChars > AGENTS_MD_MAX_CHARACTERS)
    return failure("exceeds_limit", content);
  return {
    ok: true,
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
