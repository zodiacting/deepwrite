import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type {
  AgentContextCompactionReason,
  ConversationCheckpoint
} from "@maomaoxiezuo/contracts";
import type { ContextBudget } from "./budget";
import {
  findCutPoint,
  pinnedMessageIndices,
  pinnedPrefixEnd
} from "./cut-point";
import {
  summarizeInPlace,
  type InPlaceSummaryTarget
} from "./summarize-in-place";
import { pruneMessages, toolCallsById } from "./prune";
import type { ConversationContextState } from "./state";
import {
  summarizeMessages,
  summarizeTurnPrefix,
  type SummaryModel,
  type SummaryUsage
} from "./summarize";
import { estimateMessagesTokens } from "./token-count";
import type { ContextCompactionOutcome, ContextPolicy } from "./types";

import { checkpointMessage, withoutRefsBlock } from "./checkpoint";
export {
  CHECKPOINT_PREFIX,
  CHECKPOINT_SUFFIX,
  checkpointMessage
} from "./checkpoint";
export interface CompactionRequest {
  messages: readonly AgentMessage[];
  state: ConversationContextState;
  policy: ContextPolicy;
  budget: ContextBudget;
  reason: AgentContextCompactionReason;
  /** Messages from here on are never pruned. */
  protectFrom: number;
  /** Tokens of the request before compaction (usage-anchored when possible). */
  tokensBefore: number;
  /** System prompt and tool schemas, which compaction cannot shrink. */
  fixedTokens: number;
  /** Summarize even below the thresholds (manual and overflow). */
  force: boolean;
  allowSplitTurn: boolean;
  summaryModel: SummaryModel;
  /** Present when the policy summarizes a split turn in place. */
  inPlace?: InPlaceSummaryTarget;
  signal: AbortSignal;
  /** Called once, right before the first summary request. */
  onSummaryStart(): void;
  onUsage(usage: SummaryUsage): void;
}

export interface CompactionResult {
  messages: AgentMessage[];
  outcome: ContextCompactionOutcome;
}

/** Records business references from tool calls before their output shrinks. */
export function collectRefs(
  messages: readonly AgentMessage[],
  end: number,
  state: ConversationContextState,
  policy: ContextPolicy
): void {
  const results = new Map<
    string,
    Extract<AgentMessage, { role: "toolResult" }>
  >();
  for (const message of messages.slice(0, end)) {
    if (message.role === "toolResult") results.set(message.toolCallId, message);
  }
  for (const [id, call] of toolCallsById(messages.slice(0, end))) {
    const result = results.get(id);
    if (!result || result.isError) continue;
    const refs = policy.toolCompactors[call.name]?.refs?.(call, result);
    if (refs) state.addRefs(refs);
  }
}

function runIdFrom(
  messages: readonly AgentMessage[],
  index: number,
  state: ConversationContextState
): string | undefined {
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    const runId = state.runStarts.get(messages[cursor]!);
    if (runId !== undefined) return runId;
  }
  return undefined;
}

/**
 * Two-level compaction. Stale tool output and snapshots are pruned first; if
 * the context is still over its threshold (or the caller forces it), older
 * turns are folded into the conversation checkpoint and source content the
 * policy names is re-attached after it.
 */
export async function compactMessages(
  request: CompactionRequest
): Promise<CompactionResult | undefined> {
  const { state, policy, budget, reason, messages } = request;
  collectRefs(messages, request.protectFrom, state, policy);
  const pruned = pruneMessages(
    messages,
    request.protectFrom,
    policy.toolCompactors,
    state,
    policy.pinnedPrefixMessages,
    policy.pinnedMessageIndices,
    policy.isPinnedMessage
  );
  if (pruned.snapshotStubbed) state.markFixedContextStale();
  const saved =
    estimateMessagesTokens(messages) - estimateMessagesTokens(pruned.messages);
  const afterPrune = Math.max(0, request.tokensBefore - saved);
  const limit =
    reason === "threshold" || reason === "idle"
      ? budget.summarizeAt
      : budget.working;
  const pruneOutcome: CompactionResult | undefined = pruned.changed
    ? {
        messages: pruned.messages,
        outcome: {
          reason,
          level: "prune",
          tokensBefore: request.tokensBefore,
          tokensAfter: afterPrune
        }
      }
    : undefined;
  if (!request.force && afterPrune <= limit) return pruneOutcome;

  const summaryIndex = state.summaryMessage
    ? pruned.messages.indexOf(state.summaryMessage)
    : -1;
  const pinnedSet = pinnedMessageIndices(messages, {
    pinnedPrefixMessages: policy.pinnedPrefixMessages,
    pinnedMessageIndices: policy.pinnedMessageIndices,
    isPinnedMessage: policy.isPinnedMessage,
    summary: state.summaryMessage
  });
  const pinned = pinnedPrefixEnd(
    messages,
    policy.pinnedPrefixMessages,
    state.summaryMessage
  );
  const start = Math.max(pinned, summaryIndex + 1);
  const cut = findCutPoint(
    pruned.messages,
    start,
    Math.min(
      budget.keepRecentTokens,
      Math.floor(
        estimateMessagesTokens(
          pinned ? pruned.messages.slice(start) : pruned.messages
        ) * 0.5
      )
    ),
    (message) => state.isRunStart(message),
    request.allowSplitTurn,
    (message) => state.isMidRunMessage(message)
  );
  if (!cut) return pruneOutcome;

  const historyEnd = cut.isSplitTurn ? cut.turnStartIndex : cut.firstKeptIndex;
  collectRefs(pruned.messages, cut.firstKeptIndex, state, policy);
  const summaryRequest = {
    task: policy.task,
    ...(policy.manual?.instructions
      ? { instructions: policy.manual.instructions }
      : {}),
    targetTokens: budget.summaryTargetTokens,
    signal: request.signal,
    state,
    onUsage: request.onUsage
  };
  const previous = state.checkpoint
    ? withoutRefsBlock(state.checkpoint.summary)
    : undefined;
  // Summary sees original messages; L1 stubs must not erase decisions before
  // the summary has had a chance to preserve them.
  const history = messages
    .slice(start, historyEnd)
    .map((message, offset) => {
      const index = start + offset;
      if (!policy.isPinnedMessage?.(message, index)) return message;
      const stripCorpus = (text: string) =>
        text.replace(
          /<(fusion_source_corpus|corpus_append)\b[^>]*>[\s\S]*?<\/\1\s*>/giu,
          ""
        );
      if (typeof message.content === "string") {
        const content = stripCorpus(message.content);
        return content.trim() ? { ...message, content } : undefined;
      }
      const content = message.content
        .map((part) =>
          part.type === "text" ? { ...part, text: stripCorpus(part.text) } : part
        )
        .filter((part) => part.type !== "text" || part.text.trim().length > 0);
      return content.length ? { ...message, content } : undefined;
    })
    .filter((message): message is AgentMessage => message !== undefined);
  request.onSummaryStart();
  let summary = history.length
    ? await summarizeMessages(
        request.summaryModel,
        history,
        previous,
        summaryRequest
      )
    : (previous ?? "");
  const kept: AgentMessage[] = [];
  if (cut.isSplitTurn) {
    const runStart = messages[cut.turnStartIndex]!;
    const prefix = messages.slice(cut.turnStartIndex + 1, cut.firstKeptIndex);
    // Without earlier history the turn so far is exactly what the run sent,
    // so an in-place summary can reuse the provider's cached prefix.
    const hasNonPrefixPins = [...pinnedSet].some((index) => index >= pinned);
    const inPlace =
      request.inPlace && !pinned && !hasNonPrefixPins && !history.length
        ? await summarizeInPlace(
            request.summaryModel,
            request.inPlace,
            messages.slice(0, cut.firstKeptIndex),
            summaryRequest
          ).catch((error: unknown) => {
            if (request.signal.aborted) throw error;
            return undefined;
          })
        : undefined;
    const prefixSummary =
      inPlace ??
      (await summarizeTurnPrefix(
        request.summaryModel,
        [runStart, ...prefix],
        summaryRequest
      ));
    summary = `${summary || "（此前没有更早的对话。）"}\n\n---\n\n**当前这一轮的前半段：**\n\n${prefixSummary}`;
    kept.push(runStart);
  }
  kept.push(...pruned.messages.slice(cut.firstKeptIndex));

  // A text-only summarizer cannot replace visual evidence. Preserve the
  // original image-bearing requests even when surrounding text is summarized.
  let restoreStart = historyEnd;
  for (let index = historyEnd - 1; index >= start; index -= 1) {
    const original = messages[index]!;
    if (
      original.role === "user" &&
      Array.isArray(original.content) &&
      original.content.some((block) => block.type === "image")
    ) {
      kept.unshift(pruned.messages[index]!);
      restoreStart = Math.min(restoreStart, index);
    }
  }

  if (summary.length > 38_000) throw new Error("摘要过长，保留原上下文。");
  const checkpoint: ConversationCheckpoint = {
    summary: summary.trim(),
    ...(() => {
      const runId = runIdFrom(pruned.messages, restoreStart, state);
      return runId ? { firstKeptRunId: runId } : {};
    })(),
    firstKeptCreatedAt: new Date(
      messages[restoreStart]!.timestamp
    ).toISOString(),
    tokensBefore: request.tokensBefore,
    createdAt: new Date().toISOString(),
    refs: structuredClone(state.refs)
  };
  const rehydration = await policy.rehydrate?.(
    state.refs,
    budget.rehydrateTokens
  );
  const message = checkpointMessage(checkpoint, rehydration, Date.now());
  state.checkpoint = checkpoint;
  state.summaryMessage = message;
  state.pruned.add(message);
  state.markFixedContextStale();
  const prefix = messages
    .slice(0, pinned)
    .filter((_, index) => index !== summaryIndex);
  const retainedPins = pruned.messages.filter(
    (_, index) => index >= start && index < historyEnd && pinnedSet.has(index)
  );
  const next = [...prefix, message, ...retainedPins, ...kept];
  return {
    messages: next,
    outcome: {
      reason,
      level: "summary",
      tokensBefore: request.tokensBefore,
      tokensAfter: request.fixedTokens + estimateMessagesTokens(next),
      checkpoint
    }
  };
}
