import {
  styleAnchorSourceFromAgentsMd,
  isUserStyleSample
} from "@maomaoxiezuo/contracts";
import {
  hasUserStyleExemplarOverride,
  isAfterFirstChapter
} from "./writer-style-exemplar";
import type { AgentRunInput } from "./runtime-types";
import { isDraftingPrompt } from "./workspace-skill-references";

export type WritingContextRole =
  "planning" | "drafting" | "review" | "local_polish" | "style_anchor";
export const WRITING_CONTEXT_POLICIES = {
  planning: {
    externalSamples: false,
    userSamples: false,
    genreCards: true,
    contrasts: false,
    styleAnchor: false,
    previousTail: false
  },
  drafting: {
    externalSamples: false,
    userSamples: true,
    genreCards: false,
    contrasts: true,
    styleAnchor: true,
    previousTail: true
  },
  review: {
    externalSamples: false,
    userSamples: false,
    genreCards: true,
    contrasts: false,
    styleAnchor: false,
    previousTail: true
  },
  local_polish: {
    externalSamples: false,
    userSamples: false,
    genreCards: false,
    contrasts: true,
    styleAnchor: false,
    previousTail: false
  },
  style_anchor: {
    externalSamples: false,
    userSamples: true,
    genreCards: false,
    contrasts: false,
    styleAnchor: true,
    previousTail: false
  }
} as const;

export function writingContextRole(input: AgentRunInput): WritingContextRole {
  if (input.conversationRole && input.conversationRole !== "auto")
    return input.conversationRole;
  if (
    /(?:不要|别|禁止|不)\s*(?:重写|续写|写|起草).*正文|(?:只做规划|只(?:给|写|出)(?:大纲|章卡|人设|设定))|(?:do not|don['’]t).*?(?:write|draft|rewrite).*?prose|(?:outline|chapter card) only|chapter\s+\d+\s+(?:outline|card)/iu.test(
      input.prompt
    )
  )
    return "planning";
  if (/审稿|审校|检查正文|review|audit/iu.test(input.prompt)) return "review";
  if (
    isDraftingPrompt(input.prompt) ||
    /写出?正文|(?:写|续写|重写).{0,5}章正文|(?:write|draft|rewrite)\s+(?:the\s+)?(?:prose|manuscript|body|chapter)(?!\s+(?:card|outline))/iu.test(
      input.prompt
    )
  )
    return "drafting";
  if (
    /(?:重写|写|创建|细化|拆|出|给|做|定|设计|修改|规划).{0,8}(?:章卡|大纲|细纲|节拍|人设|设定)|只做规划|outline only|chapter card only/iu.test(
      input.prompt
    )
  )
    return "planning";
  if (
    /润色|重写|修改正文|续写|动笔|交稿|正文|polish|rewrite|draft/iu.test(
      input.prompt
    )
  )
    return "drafting";
  return "planning";
}

/** Restrict tool-visible material bodies as well as automatically loaded context. */
export function isStyleSample(item: {
  title: string;
  metadata?: { name?: string | undefined } | undefined;
}): boolean {
  return isUserStyleSample(item);
}

export function stripStyleAnchorContext(agentsMd: string): string {
  const lines = agentsMd
    .replace(
      /<!-- maomao:style-anchor:start -->[\s\S]*?<!-- maomao:style-anchor:end -->/gu,
      ""
    )
    .split("\n");
  const kept: string[] = [];
  let skippedDepth: number | undefined;
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.+)$/u.exec(line);
    if (
      skippedDepth !== undefined &&
      heading &&
      heading[1]!.length <= skippedDepth
    )
      skippedDepth = undefined;
    if (heading && /文风锚点|style anchor/iu.test(heading[2]!)) {
      skippedDepth = heading[1]!.length;
      continue;
    }
    if (skippedDepth === undefined) kept.push(line);
  }
  return kept.join("\n").trim();
}

export function allowedWritingSkill(
  item: { id: string; title: string; description?: string | undefined },
  role: WritingContextRole
): boolean {
  const descriptor = `${item.id} ${item.title} ${item.description ?? ""}`;
  if (
    /references\/samples\/|:ref:samples\/|:ref:exemplar-|cloud:maomao-webnovel-exemplars/iu.test(
      descriptor
    )
  )
    return false;
  if (role !== "drafting" && /anti-ai-contrastive-examples/iu.test(descriptor))
    return false;
  if (
    role !== "review" &&
    /anti-ai-review|reader-poison-checklist/iu.test(descriptor)
  )
    return false;
  if (
    role !== "drafting" &&
    role !== "local_polish" &&
    /anti-ai-slop/iu.test(descriptor)
  )
    return false;
  if (role === "drafting" && /(?:^|[/:])genre-[\w-]+\.md/iu.test(descriptor))
    return false;
  return true;
}

export function applyWritingContextPolicy(
  input: AgentRunInput,
  role = writingContextRole(input)
): AgentRunInput {
  const context = input.workspaceContext;
  if (!context || context.scriptWorkspace || context.libraryWorkspace)
    return input;
  const policy = WRITING_CONTEXT_POLICIES[role];
  const anchorAllowed = (agentsMd: string | undefined) =>
    policy.styleAnchor &&
    (styleAnchorSourceFromAgentsMd(agentsMd ?? "") !== "book_chapter_1" ||
      (isAfterFirstChapter(input) && !hasUserStyleExemplarOverride(input)));
  const {
    conversationHistory: _history,
    conversationCheckpoint: _checkpoint,
    ...withoutHistory
  } = input;
  // Explicit channels restore only their own persisted conversation. Legacy auto
  // histories may mix planning and prose, so keep the conservative legacy filter.
  const preserveHistory =
    policy.userSamples ||
    Boolean(
      context.longWorkspace &&
      input.conversationRole &&
      input.conversationRole !== "auto"
    );
  return {
    ...(preserveHistory ? input : withoutHistory),
    ...(!preserveHistory ? { conversationHistory: [] } : {}),
    workspaceContext: {
      ...context,
      ...(context.attachedSkills
        ? {
            attachedSkills: context.attachedSkills.filter((item) =>
              allowedWritingSkill(item, role)
            )
          }
        : {}),
      ...(context.attachedMaterials
        ? {
            attachedMaterials: context.attachedMaterials.filter(
              (item) => policy.userSamples || !isStyleSample(item)
            )
          }
        : {}),
      ...(context.materialCatalog
        ? {
            materialCatalog: {
              ...context.materialCatalog,
              entries: context.materialCatalog.entries.filter(
                (item) => policy.userSamples || !isStyleSample(item)
              )
            }
          }
        : {}),
      ...(context.longWorkspace
        ? {
            longWorkspace: {
              ...context.longWorkspace,
              agentsMd: anchorAllowed(context.longWorkspace.agentsMd)
                ? context.longWorkspace.agentsMd
                : stripStyleAnchorContext(context.longWorkspace.agentsMd ?? "")
            }
          }
        : {}),
      ...(context.shortWorkspace
        ? {
            shortWorkspace: {
              ...context.shortWorkspace,
              agentsMd: anchorAllowed(context.shortWorkspace.agentsMd)
                ? context.shortWorkspace.agentsMd
                : stripStyleAnchorContext(context.shortWorkspace.agentsMd ?? "")
            }
          }
        : {})
    }
  };
}

export function isNovelWritingContext(input: AgentRunInput): boolean {
  return Boolean(
    (input.workspaceContext?.shortWorkspace ||
      input.workspaceContext?.longWorkspace) &&
    !input.workspaceContext?.scriptWorkspace &&
    !input.workspaceContext?.libraryWorkspace
  );
}

/** Compact context only for explicit prose work without a structural request. */
export function isProseOnlyTask(input: AgentRunInput): boolean {
  const prompt = input.prompt
    .replace(
      /(?:不要|不得|无需|不用|不必|禁止|别)[^，,。.;；\n]{0,32}(?:结构|剧情|章卡|大纲|设定|人物|类型|分类|节拍)/gu,
      ""
    )
    .replace(
      /(?:do not|don't|don’t|without|never)\s+(?:chang(?:e|ing)|revis(?:e|ing)|updat(?:e|ing)|add(?:ing)?|remov(?:e|ing)|reorder(?:ing)?)[^,.;\n]{0,48}(?:outline|structure|plot|chapter card|worldbuilding|characters?|categories|settings?|beats?)/giu,
      ""
    );
  if (writingContextRole({ ...input, prompt }) !== "drafting") return false;
  return !/(?:新增|新建|创建|删除|移除|调整|修改|重排|重做|设计|扩充|拆分|合并|rename|reorder|create|delete|remove|change|revise|update|add|split|merge).{0,24}(?:人物|角色|类型|分类|世界观|设定|大纲|章卡|结构|剧情|节拍|character|categor|worldbuilding|setting|outline|chapter card|structure|plot|beat)/iu.test(
    prompt
  );
}
