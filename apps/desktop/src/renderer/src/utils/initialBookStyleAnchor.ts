import {
  initialStyleAnchorFromAgentsMd,
  styleAnchorSourceFromAgentsMd,
  initialStyleReference,
  upsertInitialStyleReference,
  extractGenreSuiteBlockFromAgentsMd,
  type MaomaoxiezuoApi,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts/renderer";
import { mergeBookAgentsMd, type WritableBook } from "./bookAgentsMd";

/** Serialized with manual selection; a late cloud response can never replace it. */
export async function ensureInitialBookStyleAnchor(
  api: MaomaoxiezuoApi,
  book: WritableBook,
  query: string,
  onUnanchoredRead?: (content: string) => void
): Promise<string> {
  const result = await mergeBookAgentsMd(
    api,
    book,
    async (content) => {
      const source = styleAnchorSourceFromAgentsMd(content);
      if (source === "initial_excerpt") {
        if (initialStyleReference(content))
          return { ok: true as const, content };
        const legacy = initialStyleAnchorFromAgentsMd(content);
        if (!legacy)
          throw new Error("初始文风片段不完整，请重新指定真实样章或章节锚点。");
        return upsertInitialStyleReference(content, legacy.sha256);
      }
      if (source !== "none" && source !== "initial_preset")
        return { ok: true as const, content };
      if (source === "none") onUnanchoredRead?.(content);
      if (!api.maomaoCloudSkills?.initialStyleAnchor)
        throw new Error(
          "真实文风片段服务不可用，请更新客户端或指定真实样章/章节锚点。"
        );
      const anchor = await api.maomaoCloudSkills.initialStyleAnchor({
        workspaceType: book.workspaceType === "long" ? "long" : "short",
        query: [query, extractGenreSuiteBlockFromAgentsMd(content)]
          .filter(Boolean)
          .join("\n")
          .slice(0, 2000)
      });
      return upsertInitialStyleReference(content, anchor.sha256);
    },
    true
  );
  if (!result.ok)
    throw new Error("真实文风片段未能保存，请检查作品上下文后重试。");
  return result.content;
}

/** Used by both short/long sends with the injected API, before a user message is submitted. */
export async function prepareInitialBookStyleAnchor(
  api: MaomaoxiezuoApi,
  context: WorkspaceRuntimeContext | undefined
): Promise<void> {
  if (!context || context.scriptWorkspace || context.libraryWorkspace) return;
  const workspace = context.longWorkspace ?? context.shortWorkspace;
  if (!workspace) return;
  const long = context.longWorkspace;
  const short = context.shortWorkspace;
  let verifiedRules: string | undefined;
  try {
    workspace.agentsMd = await ensureInitialBookStyleAnchor(
      api,
      {
        id: long?.bookId ?? short!.id,
        title: long?.title ?? short!.title,
        workspaceType: long ? "long" : "short"
      },
      [long?.genre, ...(short?.categories ?? [])].filter(Boolean).join(" ") ||
        workspace.title,
      (content) => {
        verifiedRules = content;
      }
    );
  } catch (error) {
    // A previous snapshot cannot stand in for the author's latest selection.
    // Keep fresh book rules when the optional initial excerpt is unavailable;
    // never use a stale anchor or fabricate a field on a failed first read.
    if (verifiedRules !== undefined && workspace.agentsMd !== undefined)
      workspace.agentsMd = verifiedRules;
    else if (workspace.agentsMd !== undefined) workspace.agentsMd = "";
    throw error;
  }
}
