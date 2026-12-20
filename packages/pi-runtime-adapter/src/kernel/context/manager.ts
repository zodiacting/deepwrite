import type {
  AgentLoopTurnUpdate,
  AgentMessage,
  PrepareNextTurnContext
} from "@earendil-works/pi-agent-core";
import {
  getCurrentSystemMessage,
  isContextOverflow,
  type AssistantMessage,
  type UserMessage
} from "@earendil-works/pi-ai";
import type { SessionConversationHistoryMessage } from "@maomaoxiezuo/contracts";
import type { WireConversationHistory } from "../run-plan";
import { checkpointMessage } from "./checkpoint";
import { pinnedMessagesEnd } from "./cut-point";
import { CompactionExecutor } from "./compaction-executor";
import { estimateContextTokens } from "./token-count";
export type { RunContextManagerOptions } from "./compaction-executor";

/**
 * Applies a plan's context policy to one run: compaction before the reply,
 * between turns of a long run, and once after a context-overflow failure.
 */
export class RunContextManager extends CompactionExecutor {
  private overflowRecovered = false;

  /**
   * Seeds a newly created agent from the persisted checkpoint and marks which
   * restored messages started runs. A cached agent keeps its own history.
   */
  async restore(
    history:
      | readonly SessionConversationHistoryMessage[]
      | WireConversationHistory
      | undefined
  ): Promise<void> {
    const { agent, policy } = this.options;
    const messages = agent.state.messages.filter(
      (message) => message.role !== "system"
    );
    (history ?? []).forEach((item, index) => {
      const message = messages[index];
      if (item.role === "user" && item.runId && message) {
        this.state.runStarts.set(message, item.runId);
      }
    });
    const checkpoint = policy.checkpoint;
    if (!checkpoint) return;
    this.state.checkpoint = checkpoint;
    if (checkpoint.refs) this.state.addRefs(checkpoint.refs);
    const summary = checkpointMessage(
      checkpoint,
      undefined,
      Date.parse(checkpoint.createdAt) || Date.now()
    );
    this.state.summaryMessage = summary;
    this.state.pruned.add(summary);
    this.state.compactedAt = Date.now();
    const system = getCurrentSystemMessage(agent.state.messages);
    messages.splice(
      pinnedMessagesEnd(messages, {
        pinnedPrefixMessages: policy.pinnedPrefixMessages,
        pinnedMessageIndices: policy.pinnedMessageIndices,
        isPinnedMessage: policy.isPinnedMessage
      }),
      0,
      summary
    );
    agent.state.messages = [...(system ? [system] : []), ...messages];
  }

  /** True once when compaction dropped the fixed context of an earlier run. */
  consumeFixedContextRefresh(): boolean {
    return this.state.consumeFixedContextRefresh();
  }

  noteRunStart(
    message: UserMessage,
    rawContent: UserMessage["content"] | undefined
  ): void {
    this.runStart = message;
    this.state.runStarts.set(message, this.options.runId);
    if (rawContent !== undefined && rawContent !== message.content) {
      this.state.runtimeTurns.set(message, { rawContent, snapshot: true });
    }
  }

  /** Compaction before the reply: threshold-driven or requested by the user. */
  async beforeRun(incoming?: UserMessage): Promise<void> {
    const { agent, policy } = this.options;
    // Rebuild recovered source content from this run's authorized snapshot.
    // Cached checkpoints must not pin an old skill body or draft version.
    if (this.state.checkpoint && this.state.summaryMessage) {
      const index = agent.state.messages.indexOf(this.state.summaryMessage);
      if (index >= 0) {
        const previous = this.state.summaryMessage;
        const refreshed = checkpointMessage(
          this.state.checkpoint,
          await policy.rehydrate?.(
            this.state.refs,
            this.budget.rehydrateTokens
          ),
          previous.timestamp
        );
        agent.state.messages[index] = refreshed;
        this.state.summaryMessage = refreshed;
        this.state.pruned.add(refreshed);
        this.state.compactedAt = Date.now();
      }
    }
    const force = policy.manual !== undefined;
    if (
      !force &&
      (!policy.settings.enabled || policy.thresholdCompaction === false)
    )
      return;
    const messages = incoming
      ? [...agent.state.messages, incoming]
      : agent.state.messages;
    const tokensBefore = this.tokens(messages);
    if (!force && tokensBefore <= this.budget.pruneAt) return;
    let protectFrom = messages.length;
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (this.state.isRunStart(messages[index]!)) {
        protectFrom = index;
        break;
      }
    }
    const result = await this.compact(force ? "manual" : "threshold", {
      messages,
      protectFrom,
      tokensBefore,
      force,
      allowSplitTurn: true
    });
    if (result)
      agent.state.messages = incoming
        ? result.filter((item) => item !== incoming)
        : result;
  }

  /** Between two turns of one run: keeps a long run under the working budget. */
  readonly prepareNextTurn = async (
    context: PrepareNextTurnContext
  ): Promise<AgentLoopTurnUpdate | undefined> => {
    if (!this.options.policy.settings.enabled) return undefined;
    const messages = context.context.messages;
    const tokensBefore = this.tokens(messages);
    if (tokensBefore <= this.budget.working) return undefined;
    const result = await this.compact("run_limit", {
      messages,
      protectFrom: this.protectCurrentRun(messages),
      tokensBefore,
      force: false,
      allowSplitTurn: true
    });
    if (!result) {
      if (tokensBefore > this.budget.hardLimit)
        throw new Error(
          "本轮读取内容超过模型上下文容量，压缩未能释放足够空间。请缩小处理范围。"
        );
      return undefined;
    }
    this.options.agent.state.messages = result;
    if (this.tokens(result) > this.budget.hardLimit)
      throw new Error("保留的任务原文仍超过模型上下文容量，请缩小处理范围。");
    return { context: { ...context.context, messages: result.slice() } };
  };

  /** A provider rejection this run can still recover from by compacting. */
  matchesOverflow(message: AssistantMessage): boolean {
    return (
      this.options.policy.settings.enabled &&
      !this.overflowRecovered &&
      message.stopReason === "error" &&
      message.provider === this.options.model.provider &&
      message.model === this.options.model.id &&
      isContextOverflow(message, this.options.model.contextWindow)
    );
  }

  /**
   * After the provider rejected the request as too long: compacts once so the
   * retry coordinator can continue. The failed message is already removed.
   */
  async recoverOverflow(failed: AssistantMessage): Promise<boolean> {
    const { agent } = this.options;
    if (!this.matchesOverflow(failed)) return false;
    this.overflowRecovered = true;
    const messages = agent.state.messages;
    const result = await this.compact("overflow", {
      messages,
      protectFrom: this.protectCurrentRun(messages),
      tokensBefore: Math.max(this.tokens(messages), this.budget.hardLimit),
      force: true,
      allowSplitTurn: true
    });
    if (!result) return false;
    agent.state.messages = result;
    return true;
  }

  assertFits(incoming: UserMessage): void {
    const tokens = this.tokens([
      ...this.options.agent.state.messages,
      incoming
    ]);
    if (tokens > this.budget.hardLimit) {
      throw new Error(
        `当前任务原文、技能或附件仍超过模型上下文容量（估算 ${tokens.toLocaleString("zh-CN")} / 可用 ${this.budget.hardLimit.toLocaleString("zh-CN")} tokens，其中系统与工具 ${this.options.fixedTokens.toLocaleString("zh-CN")}）。请缩小本次处理范围或选择更大窗口的模型。原文已保留。`
      );
    }
  }

  /** Run after the final answer, before the terminal event is persisted. */
  async afterRun(): Promise<void> {
    if (!this.options.policy.settings.enabled) return;
    const messages = this.options.agent.state.messages;
    const tokensBefore = this.tokens(messages);
    if (tokensBefore <= this.budget.summarizeAt) return;
    const result = await this.compact("idle", {
      messages,
      protectFrom: this.protectCurrentRun(messages),
      tokensBefore,
      force: false,
      allowSplitTurn: true
    });
    if (result) this.options.agent.state.messages = result;
  }

  private tokens(messages: readonly AgentMessage[]): number {
    return estimateContextTokens(
      messages,
      this.options.fixedTokens,
      this.state.compactedAt,
      this.options.model
    ).tokens;
  }

  private protectCurrentRun(messages: readonly AgentMessage[]): number {
    const index = this.runStart ? messages.indexOf(this.runStart) : -1;
    return index >= 0 ? index : messages.length;
  }
}
