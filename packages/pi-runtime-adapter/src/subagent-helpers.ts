import {
  AI_DRAMA_DELIVERY_SCOPE,
  AI_DRAMA_BODY_REQUIREMENTS,
  SCRIPT_ADAPTATION_WORKFLOW,
  SCREENPLAY_DELIVERY_EXAMPLE,
  type PromptLocale
} from "@maomaoxiezuo/contracts";
import type {
  AgentMessage,
  AgentTool,
  AgentToolResult
} from "@earendil-works/pi-agent-core";
import type {
  Api,
  Model,
  AssistantMessage,
  Usage
} from "@earendil-works/pi-ai";
import type {
  AgentUsage,
  AgentRuntimeRef,
  AgentProviderRuntimeConfig,
  AgentUsageObservationStatus
} from "@maomaoxiezuo/contracts";
import type { RuntimeSubagentDefinition } from "./subagent-types";
import { webSearchPromptFor } from "./web-search/prompt";
import { bookImagePreservationRule } from "./prompts-book-images";
export const SUBAGENT_SUMMARY_MAX_LENGTH = 20_000;
export function textResult<T>(text: string, details: T): AgentToolResult<T> {
  return { content: [{ type: "text", text }], details };
}

export function namespaceChildToolCallId(
  subagentRunId: string,
  toolCallId: string
): string {
  return `${subagentRunId}:${toolCallId}`;
}

export function readAssistantText(message: AssistantMessage): string {
  return message.content
    .filter((item) => item.type === "text")
    .map((item) => item.text)
    .join("");
}

export function normalizeUsage(
  usage: Usage | undefined
): AgentUsage | undefined {
  if (!usage) return undefined;
  const values = [
    usage.input,
    usage.output,
    usage.cacheRead,
    usage.cacheWrite,
    usage.totalTokens
  ];
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    return undefined;
  }
  return {
    inputTokens: usage.input,
    outputTokens: usage.output,
    cacheReadTokens: usage.cacheRead,
    cacheWriteTokens: usage.cacheWrite,
    totalTokens: usage.totalTokens
  };
}

export function runtimeFromConfig(
  config: AgentProviderRuntimeConfig
): AgentRuntimeRef {
  return {
    provider: config.provider,
    model: config.modelId,
    mode: "provider",
    configId: config.id
  };
}

export function runtimeFromModel(model: Model<Api>): AgentRuntimeRef {
  return {
    provider: model.provider,
    model: model.id,
    mode: "provider"
  };
}

export function usageObservationStatus(
  message: AssistantMessage
): AgentUsageObservationStatus {
  if (message.stopReason === "aborted") return "aborted";
  if (message.stopReason === "error" || message.errorMessage) return "error";
  return "completed";
}

export function summarizeToolResult(
  result: unknown,
  toolName?: string
): string {
  if (typeof result === "object" && result !== null && "content" in result) {
    const content = (result as { content?: unknown }).content;
    if (Array.isArray(content)) {
      const text = content
        .filter(
          (item): item is { type: "text"; text: string } =>
            typeof item === "object" &&
            item !== null &&
            "type" in item &&
            item.type === "text" &&
            "text" in item &&
            typeof item.text === "string"
        )
        .map((item) => item.text)
        .join("\n");
      if (
        (toolName === "load_skill" && /^(?:【技能：|\[Skill:)/u.test(text)) ||
        text.startsWith("【技能：云端技能 · ")
      )
        return `${text.split("\n", 1)[0]}\n已载入云端技能。`;
      if (text) return text.slice(0, 4_000);
    }
  }
  if (result === undefined || result === null) return "工具执行完成。";
  try {
    return (JSON.stringify(result) || "工具执行完成。").slice(0, 4_000);
  } catch {
    return "工具已执行完成。";
  }
}

export function isAssistantMessage(
  message: AgentMessage
): message is AssistantMessage {
  return (
    typeof message === "object" &&
    message !== null &&
    message.role === "assistant"
  );
}

/**
 * Child agents keep their own role prompt (no parent prompt inheritance). The
 * appended block states only runtime facts the child cannot observe on its own
 * — fresh context, no recursion, the live tool list, and how its final reply is
 * consumed. Whether the child should write through tools or hand information
 * back to the parent is left entirely to `definition.systemPrompt`.
 */
export function buildSubagentSystemPrompt(
  definition: RuntimeSubagentDefinition,
  childTools: readonly AgentTool[],
  systemPromptRequirements?: string,
  runtimeNote?: string,
  locale?: PromptLocale
): string {
  // Remove only exact shared blocks already embedded in this member's prompt.
  // Dynamic source identities, progress and tool/read-only rules stay intact.
  if (
    definition.systemPrompt.includes("【AI剧正文交付契约（由共享源生成）】")
  ) {
    for (const block of [
      AI_DRAMA_DELIVERY_SCOPE,
      AI_DRAMA_BODY_REQUIREMENTS,
      SCRIPT_ADAPTATION_WORKFLOW,
      SCREENPLAY_DELIVERY_EXAMPLE
    ]) {
      if (definition.systemPrompt.includes(block))
        systemPromptRequirements = systemPromptRequirements?.replaceAll(
          block,
          ""
        );
    }
  }
  const toolLines = childTools.map((tool) => {
    const label =
      "label" in tool && typeof tool.label === "string" && tool.label.trim()
        ? tool.label.trim()
        : tool.name;
    return `- ${tool.name}（${label}）`;
  });
  if (locale === "en-US")
    return [
      definition.systemPrompt.trim(),
      systemPromptRequirements,
      `[Current subagent: ${definition.name} / ${definition.id}]`,
      definition.contextMode === "parent-snapshot"
        ? "You inherit a conversation snapshot. Read editing targets with your own tools."
        : "You have fresh context for the assigned task.",
      "You cannot delegate to other agents.",
      bookImagePreservationRule(locale),
      webSearchPromptFor(childTools, locale),
      runtimeNote,
      toolLines.length
        ? `Available tools:\n${toolLines.join("\n")}`
        : "No tools available. Return your findings as text.",
      `Your final response goes to the parent agent and is truncated above ${SUBAGENT_SUMMARY_MAX_LENGTH} characters. Include the information it needs.`
    ]
      .filter(Boolean)
      .join("\n");
  return [
    definition.systemPrompt.trim(),
    ...(systemPromptRequirements?.trim()
      ? ["", "【本轮不可编辑的写作约束】", systemPromptRequirements.trim()]
      : []),
    "",
    `【当前子智能体：${definition.name} / ${definition.id}】`,
    "【本轮运行事实】",
    definition.contextMode === "parent-snapshot"
      ? "你继承了主智能体调用时的对话快照。历史工具结果仅供理解任务，不代表你拥有那些工具或已经读取过待编辑条目；必须使用自己的工具重新读取。"
      : "你由当前主智能体为一个明确子任务临时创建。本次运行使用全新上下文，不继承主对话历史。",
    "你不能创建或调用其它子智能体。",
    bookImagePreservationRule(),
    webSearchPromptFor(childTools, locale),
    ...(runtimeNote ? [runtimeNote] : []),
    ...(toolLines.length > 0
      ? [
          "本轮可用工具：",
          ...toolLines,
          "没有出现在上面清单里的能力本轮不可用，不得声称已经执行。"
        ]
      : ["本轮没有可用工具，只能返回文字结论。"]),
    childTools.some((tool) => tool.name === "submit_team_result")
      ? "成品使用 submit_team_result 分段交付，全文由会话保存。最后只写简短交接；主智能体通过 read_team_result 读取完整成果。不得为了缩短交接而降低成品信息密度。"
      : `你的最终回复会返回给主智能体；超过摘要显示额度的成品应分成更小任务，不能以极简信息冒充完整交付。`
  ].join("\n");
}
