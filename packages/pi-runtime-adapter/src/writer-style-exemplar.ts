import {
  extractStyleAnchorBlockFromAgentsMd,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { attachedMaterialMetadata } from "./material-catalog";
import {
  createMaterialQueryRunner,
  materialCatalogEntries
} from "./material-query-runtime";
import type { AgentRunInput } from "./runtime-types";

const STYLE_EXEMPLAR_TITLE_PATTERN =
  /样章|文风|范文|仿写|参考章|笔风|style|exemplar|sample/iu;
const STYLE_EXEMPLAR_MAX_CHARS = 1_800;
const CUSTOM_ANCHOR_OVERRIDE_MIN_NON_WS = 200;

type MaterialEntry = NonNullable<
  WorkspaceRuntimeContext["attachedMaterials"]
>[number];

function nonWhitespaceCount(text: string): number {
  return Array.from(text.replace(/\s/gu, "")).length;
}

/** True when AGENTS.md holds a substantial author-supplied style excerpt rather than a generated preset summary. */
export function hasCustomStyleAnchorExcerpt(
  agentsMd: string | undefined
): boolean {
  const block = extractStyleAnchorBlockFromAgentsMd(agentsMd ?? "");
  if (!block) return false;
  if (/匹配标签：|的初始文风锚点/u.test(block)) return false;
  return nonWhitespaceCount(block) >= CUSTOM_ANCHOR_OVERRIDE_MIN_NON_WS;
}

function isStyleExemplarCandidate(item: {
  kind?: string | undefined;
  title: string;
  metadata?: MaterialEntry["metadata"];
}): boolean {
  const name = item.metadata?.name ?? "";
  return STYLE_EXEMPLAR_TITLE_PATTERN.test(`${item.title} ${name}`);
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
  if (!ctx.materialCatalog) return "";
  const catalogItems = materialCatalogEntries(ctx.materialCatalog).filter(
    (item) => isStyleExemplarCandidate(item)
  );
  if (catalogItems.length === 0) return "";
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
