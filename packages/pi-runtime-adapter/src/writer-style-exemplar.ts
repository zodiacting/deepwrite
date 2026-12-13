import {
  extractStyleAnchorBlockFromAgentsMd,
  styleAnchorSourceFromAgentsMd,
  isUserStyleSample,
  initialStyleAnchorFromAgentsMd,
  styleAnchorExcerptFromAgentsMd,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { attachedMaterialMetadata } from "./material-catalog";
import {
  createMaterialQueryRunner,
  materialCatalogEntries
} from "./material-query-runtime";
import type { AgentRunInput } from "./runtime-types";

const STYLE_EXEMPLAR_MAX_CHARS = 1_800;

type MaterialEntry = NonNullable<
  WorkspaceRuntimeContext["attachedMaterials"]
>[number];

/** Author-authored anchors always outrank derived or preset anchors, even when short. */
export function hasCustomStyleAnchorExcerpt(
  agentsMd: string | undefined
): boolean {
  return [
    "author_prose",
    "fingerprint",
    "book_chapters",
    "initial_excerpt"
  ].includes(styleAnchorSourceFromAgentsMd(agentsMd ?? ""));
}

export function isAfterFirstChapter(input: AgentRunInput): boolean {
  const context = input.workspaceContext;
  const long = context?.longWorkspace;
  if (long) {
    const volumes = new Map(
      long.navigation.volumes.map((volume) => [volume.id, volume.order])
    );
    const chapters = [...long.navigation.chapterCards].sort(
      (a, b) =>
        (volumes.get(a.volumeId) ?? Infinity) -
          (volumes.get(b.volumeId) ?? Infinity) ||
        a.narrativeOrder - b.narrativeOrder
    );
    const target =
      input.prompt.match(/\bchapter_[A-Za-z0-9_-]+\b/u)?.[0] ??
      long.activeChapterCardId ??
      chapters.find((chapter) => chapter.bodyStatus !== "written")?.id;
    return chapters.findIndex((chapter) => chapter.id === target) > 0;
  }
  const short = context?.shortWorkspace;
  if (!short) return false;
  const target =
    short.expertDraft.sections.find((section) =>
      input.prompt.includes(section.id)
    )?.id ??
    short.activeSectionId ??
    short.expertDraft.sections.find((section) => !section.body.content.trim())
      ?.id;
  return (
    short.expertDraft.sections.findIndex((section) => section.id === target) > 0
  );
}

export function loadBookChapterStyleAnchor(input: AgentRunInput): string {
  const agentsMd =
    input.workspaceContext?.longWorkspace?.agentsMd ??
    input.workspaceContext?.shortWorkspace?.agentsMd ??
    "";
  const source = styleAnchorSourceFromAgentsMd(agentsMd);
  if (source === "initial_excerpt") {
    const sample = initialStyleAnchorFromAgentsMd(agentsMd);
    return sample
      ? formatUserStyleExemplarBlock(
          `《${sample.title}》· ${sample.author} · ${sample.chapter}`,
          sample.excerpt,
          input.promptLocale === "en-US"
        )
      : "";
  }
  if (source === "author_prose") {
    const excerpt = styleAnchorExcerptFromAgentsMd(agentsMd);
    if (excerpt)
      return formatUserStyleExemplarBlock(
        "作者指定锚点",
        excerpt,
        input.promptLocale === "en-US"
      );
  }
  if (
    (hasUserStyleExemplarOverride(input) &&
      styleAnchorSourceFromAgentsMd(agentsMd) !== "book_chapters") ||
    (styleAnchorSourceFromAgentsMd(agentsMd) === "book_chapter_1" &&
      !isAfterFirstChapter(input)) ||
    !["book_chapter_1", "book_chapters"].includes(
      styleAnchorSourceFromAgentsMd(agentsMd)
    )
  )
    return "";
  const excerpt = (extractStyleAnchorBlockFromAgentsMd(agentsMd) ?? "")
    .split("\n")
    .filter((line) => line.startsWith("> "))
    .map((line) => line.slice(2))
    .join("\n");
  return excerpt
    ? `【本书章节文风锚点：仅学习表达，禁止当作本章剧情事实】\n${excerpt}`
    : "";
}

function isStyleExemplarCandidate(item: {
  kind?: string | undefined;
  title: string;
  metadata?: MaterialEntry["metadata"];
}): boolean {
  return isUserStyleSample(item);
}

/** Returns true when the book carries user-owned style exemplars that should outrank generic cloud exemplars. */
export function hasUserStyleExemplarOverride(input: AgentRunInput): boolean {
  const ctx = input.workspaceContext;
  if (!ctx) return false;
  const agentsMd =
    ctx.longWorkspace?.agentsMd ??
    ctx.scriptWorkspace?.agentsMd ??
    ctx.shortWorkspace?.agentsMd;
  if (hasCustomStyleAnchorExcerpt(agentsMd)) return true;
  const items = ctx.materialCatalog
    ? materialCatalogEntries(ctx.materialCatalog)
    : (ctx.attachedMaterials ?? []);
  return items.some((item) => isStyleExemplarCandidate(item));
}

function extractRepresentativeExcerpt(
  content: string,
  maxChars = STYLE_EXEMPLAR_MAX_CHARS
): string {
  const normalized = content
    .replace(/^---[\s\S]*?---\s*/u, "")
    .replace(/\r\n?/gu, "\n")
    .trim();
  if (!normalized) return "";
  if (normalized.length <= maxChars) return normalized;
  // Prefer clean paragraph boundaries near maxChars so sentences don't cut mid-thought.
  const slice = normalized.slice(0, maxChars);
  const lastParagraphBreak = slice.lastIndexOf("\n\n");
  if (lastParagraphBreak >= Math.floor(maxChars * 0.65)) {
    return slice.slice(0, lastParagraphBreak).trim();
  }
  const lastLineBreak = slice.lastIndexOf("\n");
  if (lastLineBreak >= Math.floor(maxChars * 0.75)) {
    return slice.slice(0, lastLineBreak).trim();
  }
  return slice.trim();
}

export function formatUserStyleExemplarBlock(
  title: string,
  excerpt: string,
  english = false
): string {
  const trimmed = excerpt.trim();
  if (!trimmed) return "";
  return english
    ? `[Author style/exemplar reference: ${title} (prioritize matching sentence rhythm, tone, and dialogue voice; never copy names or plot beats)]\n${trimmed}`
    : `【用户参考样章/文风精选：${title}（优先对齐句式、节奏与语感，严禁照抄示例人名与桥段）】\n${trimmed}`;
}

/**
 * Loads up to 1,800 chars of the user's highest-priority attached style/exemplar
 * material so writers can match tone directly without spending a tool turn.
 */
export async function loadUserStyleExemplarContext(
  input: AgentRunInput,
  signal?: AbortSignal
): Promise<string> {
  const ctx = input.workspaceContext;
  if (!ctx) return "";
  const english = input.promptLocale === "en-US";
  const anchorSource = styleAnchorSourceFromAgentsMd(
    ctx.longWorkspace?.agentsMd ?? ctx.shortWorkspace?.agentsMd ?? ""
  );
  // An explicit chapter selection is the latest author decision.
  if (
    ["book_chapters", "initial_excerpt", "author_prose"].includes(anchorSource)
  )
    return loadBookChapterStyleAnchor(input);
  const attached = (ctx.attachedMaterials ?? []).filter((item) =>
    isStyleExemplarCandidate(item)
  );
  if (attached.length > 0) {
    const picked =
      attached.find((item) => item.kind === "draft") ?? attached[0]!;
    const excerpt = extractRepresentativeExcerpt(picked.content);
    if (excerpt) {
      return formatUserStyleExemplarBlock(
        attachedMaterialMetadata(picked).name || picked.title,
        excerpt,
        english
      );
    }
  }
  if (!ctx.materialCatalog) return loadBookChapterStyleAnchor(input);
  const catalogItems = materialCatalogEntries(ctx.materialCatalog).filter(
    (item) => isStyleExemplarCandidate(item)
  );
  if (catalogItems.length === 0) return loadBookChapterStyleAnchor(input);
  const picked =
    catalogItems.find((item) => item.kind === "draft") ?? catalogItems[0]!;
  const runner = createMaterialQueryRunner(input);
  if (!runner) return "";
  try {
    const raw = await runner(
      { mode: "read", entry_id: picked.id },
      ctx.materialCatalog.scope.kinds,
      signal
    );
    const body = raw
      .replace(/^(?:[^\n]*\n\n)?【[^】]+】(?:（[^）]+）)?\s*/u, "")
      .trim();
    const excerpt = extractRepresentativeExcerpt(body);
    if (!excerpt) return "";
    return formatUserStyleExemplarBlock(
      attachedMaterialMetadata(picked).name || picked.title,
      excerpt,
      english
    );
  } catch {
    return "";
  }
}
