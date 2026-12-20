import type { AgentMessage } from "@earendil-works/pi-agent-core";
import { estimateMessageTokens } from "./token-count";

/** Never insert a checkpoint between a pinned tool call and its results. */
export function pinnedPrefixEnd(
  messages: readonly AgentMessage[],
  count = 0,
  summary?: AgentMessage
): number {
  let remaining = Math.trunc(count);
  if (!(remaining > 0)) return 0;
  let end = 0;
  while (end < messages.length && remaining > 0) {
    const message = messages[end++]!;
    if (message.role !== "system" && message !== summary) remaining--;
  }
  while (messages[end]?.role === "toolResult") end++;
  return end;
}

export function pinnedMessageIndices(
  messages: readonly AgentMessage[],
  options: {
    pinnedPrefixMessages?: number | undefined;
    pinnedMessageIndices?: readonly number[] | undefined;
    isPinnedMessage?:
      ((message: AgentMessage, index: number) => boolean) | undefined;
    summary?: AgentMessage | undefined;
  } = {}
): Set<number> {
  const result = new Set<number>();
  const prefixEnd = pinnedPrefixEnd(
    messages,
    options.pinnedPrefixMessages,
    options.summary
  );
  for (let index = 0; index < prefixEnd; index += 1) result.add(index);
  for (const index of options.pinnedMessageIndices ?? [])
    if (Number.isInteger(index) && index >= 0 && index < messages.length)
      result.add(index);
  if (options.isPinnedMessage)
    messages.forEach((message, index) => {
      if (options.isPinnedMessage!(message, index)) result.add(index);
    });
  return result;
}

export function pinnedMessagesEnd(
  messages: readonly AgentMessage[],
  options: Parameters<typeof pinnedMessageIndices>[1] = {}
): number {
  const pins = pinnedMessageIndices(messages, options);
  return pins.size ? Math.max(...pins) + 1 : 0;
}

export interface CutPoint {
  /** First message kept verbatim. */
  firstKeptIndex: number;
  /** Start of the run being split, or -1 when the cut is at a run start. */
  turnStartIndex: number;
  isSplitTurn: boolean;
}

/**
 * Walks back from the newest message until about `keepRecentTokens` are kept,
 * then cuts at the nearest run start. Only when a single run exceeds the
 * budget does it cut inside that run, and never before a tool result, which
 * must stay with its call. Returns undefined when nothing can be summarized.
 */
export function findCutPoint(
  messages: readonly AgentMessage[],
  start: number,
  keepRecentTokens: number,
  isRunStart: (message: AgentMessage) => boolean,
  allowSplitTurn: boolean,
  isMidRunMessage: (message: AgentMessage) => boolean = () => false,
  pinnedPrefixMessages = 0
): CutPoint | undefined {
  start = Math.max(start, pinnedPrefixEnd(messages, pinnedPrefixMessages));
  if (messages.length - start < 2) return undefined;
  // A steering message is a user message inside a run, not a run start.
  const boundary = (message: AgentMessage): boolean =>
    isRunStart(message) ||
    (message.role === "user" && !isMidRunMessage(message));
  let accumulated = 0;
  let budgetIndex = start;
  for (let index = messages.length - 1; index >= start; index -= 1) {
    accumulated += estimateMessageTokens(messages[index]!);
    if (accumulated >= keepRecentTokens) {
      budgetIndex = index;
      break;
    }
  }
  if (accumulated < keepRecentTokens) return undefined;

  for (let index = budgetIndex; index < messages.length; index += 1) {
    if (index > start && boundary(messages[index]!)) {
      return { firstKeptIndex: index, turnStartIndex: -1, isSplitTurn: false };
    }
  }
  if (!allowSplitTurn) return undefined;

  for (
    let index = Math.max(budgetIndex, start + 1);
    index < messages.length;
    index += 1
  ) {
    if (messages[index]!.role !== "assistant") continue;
    let turnStart = -1;
    for (let back = index - 1; back >= start; back -= 1) {
      if (boundary(messages[back]!)) {
        turnStart = back;
        break;
      }
    }
    if (turnStart < 0) {
      return { firstKeptIndex: index, turnStartIndex: -1, isSplitTurn: false };
    }
    // The run's own request stays verbatim; there must be work to summarize.
    if (index - turnStart < 2) continue;
    return {
      firstKeptIndex: index,
      turnStartIndex: turnStart,
      isSplitTurn: true
    };
  }
  return undefined;
}
