import type { Agent, AgentMessage } from "@earendil-works/pi-agent-core";
import {
  getCurrentSystemMessage,
  type Api,
  type Model,
  type UserMessage
} from "@earendil-works/pi-ai";
import type {
  AgentContextCompactionReason,
  AgentRuntimeRef
} from "@maomaoxiezuo/contracts";
import { normalizeUsage } from "../../event-mapping";
import type { AgentRuntimeEvent } from "../../runtime-types";
import { resolveContextBudget, type ContextBudget } from "./budget";
import { pinnedMessagesEnd } from "./cut-point";
import { compactMessages } from "./compact";
import {
  conversationContextState,
  type ConversationContextState
} from "./state";
import type { SummaryModel, SummaryUsage } from "./summarize";
import { estimateMessagesTokens } from "./token-count";
import type { ContextCompactionOutcome, ContextPolicy } from "./types";

export interface RunContextManagerOptions {
  agent: Agent;
  policy: ContextPolicy;
  model: Model<Api>;
  summaryModel: SummaryModel;
  runId: string;
  turnNamespace?: string;
  sessionId: string;
  messageId: string;
  runtime: AgentRuntimeRef;
  /** System prompt and tool schemas of this run. */
  fixedTokens: number;
  signal: AbortSignal;
  emit(event: AgentRuntimeEvent): void;
  /** Marks a compaction in flight so the idle watchdog stays quiet. */
  setBusy(busy: boolean): void;
  /** Tells run tools that earlier reads left the context. */
  notifyCompacted(removedToolCallIds?: readonly string[]): void;
  refreshUserContent?(): UserMessage["content"];
}

function errorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.trim().slice(0, 4_000) || "上下文压缩失败。";
}

export class CompactionExecutor {
  readonly state: ConversationContextState;
  readonly budget: ContextBudget;
  protected runStart: AgentMessage | undefined;
  private sequence = 0;

  constructor(protected readonly options: RunContextManagerOptions) {
    this.state = conversationContextState(options.agent);
    this.budget = resolveContextBudget(options.model, options.policy.settings);
  }

  protected async compact(
    reason: AgentContextCompactionReason,
    input: {
      messages: readonly AgentMessage[];
      protectFrom: number;
      tokensBefore: number;
      force: boolean;
      allowSplitTurn: boolean;
    }
  ): Promise<AgentMessage[] | undefined> {
    const { policy, summaryModel } = this.options;
    let started = false;
    this.options.setBusy(true);
    try {
      const system = getCurrentSystemMessage(input.messages);
      const conversation = input.messages.filter(
        (message) => message.role !== "system"
      );
      const staged = this.state.fork(conversation);
      const { agent } = this.options;
      const result = await compactMessages({
        ...input,
        messages: conversation,
        protectFrom: input.messages
          .slice(0, input.protectFrom)
          .filter((message) => message.role !== "system").length,
        state: staged,
        policy,
        budget: this.budget,
        reason,
        fixedTokens: this.options.fixedTokens,
        summaryModel,
        ...(policy.inPlaceSummary &&
        summaryModel.model.provider === this.options.model.provider &&
        summaryModel.model.id === this.options.model.id
          ? {
              inPlace: {
                systemPrompt: agent.state.systemPrompt,
                tools: agent.state.tools,
                sessionId: agent.sessionId
              }
            }
          : {}),
        signal: this.options.signal,
        onSummaryStart: () => {
          started = true;
          this.emitCompaction({
            phase: "started",
            reason,
            level: "summary",
            tokensBefore: input.tokensBefore
          });
        },
        onUsage: (usage) => this.emitUsage(usage)
      });
      if (!result) {
        if (input.force) {
          this.emitCompaction({
            phase: "completed",
            reason,
            level: "prune",
            tokensBefore: input.tokensBefore,
            tokensAfter: input.tokensBefore
          });
        }
        return undefined;
      }
      this.options.signal.throwIfAborted();
      if (staged.consumeFixedContextRefresh()) {
        const pinned = pinnedMessagesEnd(conversation, {
          pinnedPrefixMessages: policy.pinnedPrefixMessages,
          pinnedMessageIndices: policy.pinnedMessageIndices,
          isPinnedMessage: policy.isPinnedMessage,
          summary: this.state.summaryMessage
        });
        if (
          this.runStart?.role === "user" &&
          !conversation.slice(0, pinned).includes(this.runStart) &&
          this.options.refreshUserContent
        ) {
          this.runStart.content = this.options.refreshUserContent();
        } else staged.markFixedContextStale();
      }
      result.outcome.tokensAfter =
        this.options.fixedTokens + estimateMessagesTokens(result.messages);
      this.state.adopt(staged, result.messages);
      this.state.compactedAt = Date.now();
      const originals = new Map(
        input.messages.flatMap((message) =>
          message.role === "toolResult"
            ? [[message.toolCallId, message] as const]
            : []
        )
      );
      const removed = result.messages.flatMap((message) =>
        message.role === "toolResult" &&
        originals.get(message.toolCallId) !== message
          ? [message.toolCallId]
          : []
      );
      this.options.notifyCompacted(
        result.outcome.level === "summary" ? undefined : removed
      );
      this.emitOutcome(result.outcome);
      return [...(system ? [system] : []), ...result.messages];
    } catch (error: unknown) {
      if (this.options.signal.aborted) throw error;
      this.emitCompaction({
        phase: "failed",
        reason,
        ...(started ? { level: "summary" as const } : {}),
        tokensBefore: input.tokensBefore,
        errorMessage: errorMessage(error)
      });
      return undefined;
    } finally {
      this.options.setBusy(false);
    }
  }

  private emitOutcome(outcome: ContextCompactionOutcome): void {
    this.emitCompaction({
      phase: "completed",
      reason: outcome.reason,
      level: outcome.level,
      tokensBefore: outcome.tokensBefore,
      tokensAfter: outcome.tokensAfter,
      ...(outcome.checkpoint ? { checkpoint: outcome.checkpoint } : {})
    });
  }

  private emitCompaction(
    payload: Omit<
      Extract<
        AgentRuntimeEvent,
        { type: "agent.context_compaction" }
      >["payload"],
      "messageId" | "runtime"
    >
  ): void {
    const { runId, sessionId, messageId, runtime } = this.options;
    this.options.emit({
      type: "agent.context_compaction",
      runId,
      sessionId,
      payload: { ...payload, messageId, runtime }
    });
  }

  private emitUsage({ usage, runtime, status }: SummaryUsage): void {
    const normalized = normalizeUsage(usage);
    if (!normalized) return;
    const { runId, sessionId, messageId } = this.options;
    const turnId = `${this.options.turnNamespace ?? runId}:compaction:${++this.sequence}`;
    this.options.emit({
      type: "agent.usage_observed",
      runId,
      sessionId,
      payload: {
        observationId: `${turnId}:attempt:1`,
        observedAt: new Date().toISOString(),
        messageId,
        turnId,
        attempt: 1,
        status,
        hadToolCall: false,
        usage: normalized,
        runtime
      }
    });
  }
}
