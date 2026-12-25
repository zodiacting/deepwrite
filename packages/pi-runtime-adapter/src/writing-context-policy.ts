import {
  extractGenreSuiteBlockFromAgentsMd,
  extractLegacyGenreSuiteFromAgentsMd,
  upsertGenreSuiteInAgentsMd,
  styleAnchorSourceFromAgentsMd,
  isUserStyleSample
} from "@maomaoxiezuo/contracts";
import {
  hasUserStyleExemplarOverride,
  isAfterFirstChapter
} from "./writer-style-exemplar";
import type { AgentRunInput } from "./runtime-types";
import { isDraftingPrompt } from "./workspace-skill-references";
import { withoutProseFeedback } from "./prose-feedback-history";
import { isGenreMethod, genreProseMethod } from "./genre-prose-method";
import {
  isProseVoiceReference,
  proseVoiceReference
} from "./prose-voice-reference";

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
    genreCards: true,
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
  // Review is a task inside either conversation, not a change of channel or permissions.
  if (
    /^(?:请|帮我|麻烦)?\s*(?:这次|本轮)?\s*(?:只(?:做)?(?:审稿|审校|审读|审一下|审这|检查正文|检查剧本)|(?:审稿|审校|审读|审一下)(?:$|[，。！\s]|这)|(?:review|audit) only\b)/iu.test(
      input.prompt.trim()
    )
  )
    return "review";
  if (input.conversationRole && input.conversationRole !== "auto")
    return input.conversationRole;
  if (
    /(?:不要|别|禁止|不)\s*(?:重写|续写|写|起草).*正文|(?:只做规划|只(?:给|写|出)(?:大纲|章卡|人设|设定)|(?:不要|别|不)写(?:分场|剧本|台词)|分集(?:计划|大纲|规划))|(?:do not|don['’]t).*?(?:write|draft|rewrite).*?prose|(?:outline|chapter card) only|chapter\s+\d+\s+(?:outline|card)/iu.test(
      input.prompt
    )
  )
    return "planning";
  if (
    /^(?:请|帮我|麻烦)?\s*(?:(?:去(?:除)?|消除|降低)\s*ai\s*味|remove\s+(?:the\s+)?ai\s+(?:voice|tone))/iu.test(
      input.prompt
    )
  )
    return "local_polish";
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
    input.workspaceContext?.scriptWorkspace &&
    /(?:写|起草|润色|修改|只改|续接).{0,10}(?:集|场|剧本|对白|台词)|(?:continue|write|draft|rewrite|polish)\s+(?:the\s+)?(?:episode|scene|script|screenplay|dialogue)\b/iu.test(
      input.prompt
    )
  )
    return "drafting";
  if (
    /润色|重写|修改正文|续写|动笔|交稿|正文|polish|rewrite|draft/iu.test(
      input.prompt
    )
  )
    return "drafting";
  if (
    /^(?:继续|继续吧|开始|开始吧|下一章|接着写|continue|go on)[。.!！\s]*$/iu.test(
      input.prompt.trim()
    ) &&
    (input.workspaceContext?.longWorkspace?.activeRoot === "draft" ||
      input.workspaceContext?.shortWorkspace?.activeStageId === "draft" ||
      input.workspaceContext?.scriptWorkspace?.activeStageId === "draft")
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
  // Only the selected, persisted passage enters the drafting context. The full
  // corpus stays in Main for narrow projection and never becomes a tool option.
  if (/initial-prose-anchors\.md/iu.test(descriptor)) return false;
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
  return true;
}

export function proseVoiceQuery(input: AgentRunInput): string {
  const context = input.workspaceContext;
  return [
    context?.longWorkspace?.genre,
    ...(context?.shortWorkspace?.categories ?? []),
    extractGenreSuiteBlockFromAgentsMd(
      context?.longWorkspace?.agentsMd ??
        context?.shortWorkspace?.agentsMd ??
        ""
    ) ?? ""
  ]
    .filter(Boolean)
    .join(" ");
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
  const bookNotes = (markdown: string) => {
    if (anchorAllowed(markdown)) return markdown;
    const facts = stripStyleAnchorContext(markdown);
    // Some older books stored the genre only in the generated anchor heading.
    // Keep only its routing metadata in this read-only copy, never its excerpt.
    if (
      !policy.genreCards ||
      extractGenreSuiteBlockFromAgentsMd(facts) ||
      (markdown.includes("<!-- maomao:style-source:") &&
        styleAnchorSourceFromAgentsMd(markdown) !== "initial_preset")
    )
      return facts;
    const legacy = extractLegacyGenreSuiteFromAgentsMd(markdown);
    if (!legacy) return facts;
    const routed = upsertGenreSuiteInAgentsMd(facts, legacy);
    return routed.ok ? routed.content : facts;
  };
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
      (context.longWorkspace || context.shortWorkspace) &&
      input.conversationRole &&
      input.conversationRole !== "auto"
    );
  return {
    ...(preserveHistory ? input : withoutHistory),
    ...(preserveHistory && input.conversationHistory
      ? {
          conversationHistory: input.conversationHistory.map((message) =>
            message.role === "assistant"
              ? { ...message, content: withoutProseFeedback(message.content) }
              : message
          )
        }
      : {}),
    ...(preserveHistory && input.conversationCheckpoint
      ? {
          conversationCheckpoint: {
            ...input.conversationCheckpoint,
            summary:
              withoutProseFeedback(
                input.conversationCheckpoint.summary
              ).trim() || "历史机器格式回执已省略；作品事实请从当前稿件读取。"
          }
        }
      : {}),
    ...(!preserveHistory ? { conversationHistory: [] } : {}),
    workspaceContext: {
      ...context,
      ...(context.attachedSkills
        ? {
            attachedSkills: context.attachedSkills
              .filter(
                (item) =>
                  allowedWritingSkill(item, role) &&
                  !(
                    role === "drafting" &&
                    isGenreMethod(item) &&
                    !genreProseMethod(item.content)
                  ) &&
                  !(
                    isProseVoiceReference(item) &&
                    (hasUserStyleExemplarOverride(input) ||
                      !proseVoiceReference(
                        item.content,
                        input.promptLocale === "en-US",
                        proseVoiceQuery(input)
                      ))
                  )
              )
              .map((item) =>
                role === "drafting" && isGenreMethod(item)
                  ? { ...item, content: genreProseMethod(item.content)! }
                  : isProseVoiceReference(item)
                    ? {
                        ...item,
                        content: proseVoiceReference(
                          item.content,
                          input.promptLocale === "en-US",
                          proseVoiceQuery(input)
                        )
                      }
                    : item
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
              agentsMd: bookNotes(context.longWorkspace.agentsMd ?? "")
            }
          }
        : {}),
      ...(context.shortWorkspace
        ? {
            shortWorkspace: {
              ...context.shortWorkspace,
              agentsMd: bookNotes(context.shortWorkspace.agentsMd ?? "")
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
