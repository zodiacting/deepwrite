import {
  parseNarrativeModeFromAgentsMd,
  extractGenreSuiteBlockFromAgentsMd,
  upsertGenreSuiteInAgentsMd,
  upsertNarrativeModeInAgentsMd,
  upsertStyleAnchorInAgentsMd,
  type WebnovelNarrativeMode,
  styleAnchorSourceFromAgentsMd,
  styleAnchorChaptersFromAgentsMd,
  initialStyleAnchorFromAgentsMd,
  type BookStyleAnchorChapter,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  bookStyleAnchorSelections,
  booksWithStyleAnchor,
  booksWithLegacyAutoAnchor
} from "../composables/bookStyleAnchorState";
import { bookInitialStyleAnchors } from "../composables/bookStyleAnchorState";
import { createScopedTranslator } from "../i18n";
import {
  webnovelGenreSuiteAnchorBody,
  webnovelNarrativeModeBody,
  type WebnovelOnboardingLocale
} from "./webnovelOnboardingPrompts";
import { blankChoice } from "./storyDrives";

export type BookAgentsMdApi = Pick<MaomaoxiezuoApi, "long"> &
  Partial<Pick<MaomaoxiezuoApi, "catalog">>;

export interface WritableBook {
  id: string;
  title: string;
  workspaceType: "short" | "script" | "long";
}

export type BookStyleAnchorKind =
  | "none"
  | "initial_preset"
  | "initial_excerpt"
  | "fingerprint"
  | "author_prose"
  | "book_chapter"
  | "legacy_auto_chapter";

export interface BookAgentsMdInspection {
  narrativeMode: WebnovelNarrativeMode | null;
  chapters: BookStyleAnchorChapter[];
  hasTrackPreset: boolean;
  generatedStoryRulesPreview: string;
  trackPresetPreview: string;
  styleAnchorKind: BookStyleAnchorKind;
  styleAnchorText: string;
  styleAnchorCharCount: number;
  totalCharCount: number;
}

const TRACK_PRESET_START = "<!-- maomao:track-preset:start -->";
const TRACK_PRESET_END = "<!-- maomao:track-preset:end -->";
const STYLE_ANCHOR_START = "<!-- maomao:style-anchor:start -->";
const STYLE_ANCHOR_END = "<!-- maomao:style-anchor:end -->";
const STYLE_ANCHOR_HEADING = "## 本书文风锚点（Style Anchor）";
const STYLE_ANCHOR_INSTRUCTION =
  "创作或润色正文时，请优先贴合以下基准段落的句式节奏、用词质感、情绪张力与对白密度（不要照搬具体情节）：";
const LEGACY_STYLE_ANCHOR_INSTRUCTION =
  "以下为作者选定的本书标杆正文片段。撰写正文时请对齐其句长节奏、断句呼吸感、对白密度与叙事口吻，但严禁照搬原句或剧情：";

class TruncatedBookAgentsMdError extends Error {}

function readMarkedBlock(
  content: string,
  startMarker: string,
  endMarker: string
): string | null {
  const lines = content.replace(/\r\n?/gu, "\n").split("\n");
  const start = lines.findIndex((line) => line.trim() === startMarker);
  if (start < 0) return null;
  const end = lines.findIndex(
    (line, index) => index > start && line.trim() === endMarker
  );
  if (end < 0) return null;
  return lines
    .slice(start + 1, end)
    .join("\n")
    .trim();
}

export function inspectBookAgentsMd(content: string): BookAgentsMdInspection {
  const trackPresetBody = readMarkedBlock(
    content,
    TRACK_PRESET_START,
    TRACK_PRESET_END
  );
  const trackPresetPreview = trackPresetBody ?? "";
  const rawStyleAnchor = readMarkedBlock(
    content,
    STYLE_ANCHOR_START,
    STYLE_ANCHOR_END
  );
  const styleAnchorText = (rawStyleAnchor ?? "")
    .split("\n")
    .filter(
      (line) =>
        !line.trim().startsWith("<!-- maomao:style-source:") &&
        !line.trim().startsWith("<!-- maomao:style-chapters:") &&
        !line.trim().startsWith("<!-- maomao:initial-style-revision:") &&
        !line.trim().startsWith("<!-- maomao:initial-style-source:") &&
        !line.startsWith("以下为开书匹配的真实正文片段") &&
        !line.startsWith("以下为旧版开书风格说明") &&
        line.trim() !== STYLE_ANCHOR_HEADING &&
        line.trim() !== STYLE_ANCHOR_INSTRUCTION &&
        line.trim() !== LEGACY_STYLE_ANCHOR_INSTRUCTION
    )
    .map((line) => line.replace(/^\s*> ?/u, ""))
    .join("\n")
    .trim();
  let styleAnchorKind: BookStyleAnchorKind = "none";
  const source = styleAnchorSourceFromAgentsMd(content);
  if (source === "initial_excerpt") {
    styleAnchorKind = "initial_excerpt";
  } else if (source === "book_chapter_1") {
    styleAnchorKind = "legacy_auto_chapter";
  } else if (source === "book_chapters") {
    styleAnchorKind = "book_chapter";
  } else if (styleAnchorText) {
    if (
      styleAnchorText.includes("【实测定量节奏指纹】") ||
      styleAnchorText.startsWith("来源：本地真实样章")
    ) {
      styleAnchorKind = "fingerprint";
    } else if (/^《.+》的初始文风锚点/u.test(styleAnchorText)) {
      styleAnchorKind = "initial_preset";
    } else {
      styleAnchorKind = "author_prose";
    }
  }
  return {
    narrativeMode: parseNarrativeModeFromAgentsMd(content),
    chapters: styleAnchorChaptersFromAgentsMd(content),
    hasTrackPreset: trackPresetBody !== null,
    generatedStoryRulesPreview:
      extractGenreSuiteBlockFromAgentsMd(content) ?? "",
    trackPresetPreview,
    styleAnchorKind,
    styleAnchorText,
    styleAnchorCharCount: Array.from(styleAnchorText).length,
    totalCharCount: Array.from(content).length
  };
}

export async function saveBookNarrativeMode(
  api: MaomaoxiezuoApi,
  book: WritableBook,
  mode: WebnovelNarrativeMode,
  locale: WebnovelOnboardingLocale
): Promise<
  | { ok: true; content: string; totalChars: number }
  | { ok: false; reason: string }
> {
  const result = await mergeBookAgentsMd(api, book, (content) => {
    const updated = upsertNarrativeModeInAgentsMd(
      content,
      webnovelNarrativeModeBody(locale, mode)
    );
    return updated;
  });
  return result.ok
    ? { ok: true, content: result.content, totalChars: result.totalChars }
    : result;
}

export function removeStyleAnchorFromAgentsMd(content: string): string {
  const normalized = content.replace(/\r\n?/gu, "\n");
  const start = /^<!-- maomao:style-anchor:start -->[ \t]*$/mu.exec(normalized);
  if (!start || start.index === undefined) return normalized.trim();
  const afterStart = normalized.slice(start.index + start[0].length);
  const end = /^<!-- maomao:style-anchor:end -->[ \t]*$/mu.exec(afterStart);
  if (!end || end.index === undefined) return normalized.trim();
  return normalized
    .slice(0, start.index)
    .concat(afterStart.slice(end.index + end[0].length))
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

export async function readBookAgentsMd(
  api: MaomaoxiezuoApi,
  book: WritableBook
): Promise<BookAgentsMdInspection> {
  const loaded =
    book.workspaceType === "long"
      ? await api.long.readAgentsMd({ bookId: book.id })
      : await api.catalog.readWritingContext({ bookId: book.id });
  return inspectBookAgentsMd(loaded.content);
}

export async function clearBookStyleAnchor(
  api: MaomaoxiezuoApi,
  book: WritableBook
): Promise<{ ok: true } | { ok: false; reason: "truncated" }> {
  try {
    const result = await mergeBookAgentsMd(api, book, (content) => ({
      ok: true as const,
      content: removeStyleAnchorFromAgentsMd(content)
    }));
    return result.ok ? { ok: true } : result;
  } catch (error) {
    if (error instanceof TruncatedBookAgentsMdError)
      return { ok: false, reason: "truncated" };
    throw error;
  }
}

export async function migrateBookToOpenStoryDirections(
  api: BookAgentsMdApi,
  book: WritableBook
): Promise<{ ok: true } | { ok: false; reason: string }> {
  return mergeBookAgentsMd(api, book, (original) => {
    let content = original.replace(
      /^<!-- maomao:track-preset:start -->\n[\s\S]*?\n<!-- maomao:track-preset:end -->\n?/mu,
      ""
    );
    // The pre-suite header was generated metadata. Preserve its author's real
    // style excerpt while dropping only the old hard-coded routing suffix.
    content = content.replace(
      /^(《[^\n]+?》的初始文风锚点)（[^\n]*?｜匹配标签：[\s\S]*?｜[ABC]档）：/mu,
      "$1："
    );
    const suite = upsertGenreSuiteInAgentsMd(
      content,
      webnovelGenreSuiteAnchorBody(
        book.workspaceType === "script" ? "short" : book.workspaceType,
        "",
        "free",
        blankChoice()
      )
    );
    return suite;
  });
}

export function writableBookKey(book: WritableBook): string {
  return `${book.workspaceType}:${book.id}`;
}
type MergeResult =
  { ok: true; content: string } | { ok: false; reason: string };
const pending = new Map<string, Promise<unknown>>();
const t = createScopedTranslator("extras.webnovelPolish");

/** Serialize both UI entry points per book; Core owns the atomic file write. */
export async function mergeBookAgentsMd<T extends MergeResult>(
  api: BookAgentsMdApi,
  book: WritableBook,
  merge: (content: string) => T | Promise<T>,
  compareContent = false
): Promise<T> {
  const key = writableBookKey(book);
  const previous = pending.get(key);
  const operation = (async () => {
    await previous?.catch(() => {});
    const result = await (book.workspaceType === "long"
      ? api.long.readAgentsMd({ bookId: book.id })
      : api.catalog!.readWritingContext({ bookId: book.id }));
    if (result.truncated)
      throw new TruncatedBookAgentsMdError(t("incompleteContext"));
    if (result.bookId !== book.id) throw new Error(t("incompleteContext"));
    const merged = await merge(result.content);
    if (merged.ok) {
      const input = {
        bookId: book.id,
        content: merged.content,
        ...(compareContent ? { expectedContent: result.content } : {})
      };
      if (merged.content !== result.content) {
        if (book.workspaceType === "long") await api.long.writeAgentsMd(input);
        else await api.catalog!.writeWritingContext(input);
      }
      const initial = initialStyleAnchorFromAgentsMd(merged.content);
      if (initial) bookInitialStyleAnchors.set(key, initial);
      else bookInitialStyleAnchors.delete(key);
      if (styleAnchorSourceFromAgentsMd(merged.content) === "none")
        booksWithStyleAnchor.delete(key);
      else booksWithStyleAnchor.add(key);
      if (styleAnchorSourceFromAgentsMd(merged.content) === "book_chapter_1")
        booksWithLegacyAutoAnchor.add(key);
      else booksWithLegacyAutoAnchor.delete(key);
      bookStyleAnchorSelections.set(
        key,
        styleAnchorChaptersFromAgentsMd(merged.content)
      );
    }
    return merged;
  })();
  pending.set(key, operation);
  try {
    return await operation;
  } finally {
    if (pending.get(key) === operation) pending.delete(key);
  }
}

export function saveBookStyleAnchor(
  api: MaomaoxiezuoApi,
  book: WritableBook,
  excerpt: string
) {
  return mergeBookAgentsMd(api, book, (content) =>
    upsertStyleAnchorInAgentsMd(
      content,
      excerpt,
      /【实测定量节奏指纹】|来源：本地真实样章/u.test(excerpt)
        ? "fingerprint"
        : "author_prose"
    )
  );
}

export { saveDerivedBookStyleAnchor } from "./derivedBookStyleAnchor";
