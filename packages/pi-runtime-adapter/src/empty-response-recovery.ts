import type { Agent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { getModelContentBlockReason } from "@maomaoxiezuo/contracts";

/** A successful stop is not a deliverable if it contains only hidden reasoning. */
export function classifyEmptyResponse(
  message: AssistantMessage
): { reason: string; retryable: boolean } | undefined {
  if (
    message.errorMessage ||
    getModelContentBlockReason(message) ||
    !["stop", "toolUse", "length"].includes(message.stopReason) ||
    message.content.some(
      (item) =>
        item.type === "toolCall" ||
        (item.type === "text" && item.text.trim().length > 0)
    )
  )
    return;

  if (message.stopReason === "length") {
    return {
      reason:
        "模型达到单次输出上限，但没有生成正文或工具调用。请降低思考强度、提高输出上限或缩小本次任务后重试。",
      retryable: false
    };
  }
  const thinkingOnly =
    message.content.some(
      (item) => item.type === "thinking" && item.thinking.trim().length > 0
    ) || (message.usage.reasoning ?? 0) > 0;
  return {
    reason: thinkingOnly
      ? "模型只返回了思考内容，没有正文或工具调用，任务尚未完成。自动续接后仍无结果时，请重试或检查模型线路。"
      : "模型线路返回了空回复（没有正文或工具调用），任务尚未完成。自动续接后仍无结果时，请重试或检查模型线路。",
    retryable: true
  };
}

/** Change the retry request without persisting a fabricated user message. */
export async function continueAfterEmptyResponse(agent: Agent): Promise<void> {
  const previous = agent.transformContext;
  let injected = false;
  const transform: NonNullable<Agent["transformContext"]> = async (
    messages,
    signal
  ) => {
    const context = previous ? await previous(messages, signal) : messages;
    if (injected) return context;
    injected = true;
    return [
      ...context,
      {
        role: "user",
        content:
          "【空回复恢复】上一轮模型没有交付正文或工具调用。请继续原任务，本轮先完成一个最小必要步骤并返回可见结果或有效工具调用。已有工具结果继续有效，不要重复已经完成的创建、修改或提交；遵守原有审批和任务范围。",
        timestamp: Date.now()
      }
    ];
  };
  agent.transformContext = transform;
  try {
    await agent.continue();
  } finally {
    if (agent.transformContext === transform) {
      if (previous) agent.transformContext = previous;
      else delete agent.transformContext;
    }
  }
}
