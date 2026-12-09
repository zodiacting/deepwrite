import type { TeamResultCapture } from "./team-result-capture";
import { teamResultHandoff } from "./team-result-store";
import type { Agent, AgentEvent } from "@earendil-works/pi-agent-core";
import {
  isRetryableAssistantError,
  type AssistantMessage,
  type UserMessage
} from "@earendil-works/pi-ai";
import type { AgentRuntimeRef } from "@maomaoxiezuo/contracts";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { runAgentWithTurnRetries } from "./agent-turn-retry";
import { createWriteApprovalGate } from "./kernel/write-approval-gate";
import { createSubagentReplyGuard } from "./subagent-reply-guard";
import { createSubagentFailureHandoff } from "./subagent-failure-handoff";
import {
  RunContextManager,
  estimateRunFixedTokens,
  resolveSummaryModel
} from "./kernel/context";
import {
  resolveSubagentIdleTimeoutMs,
  resolveSubagentTimeoutMs,
  subagentIdleTimeoutMessage,
  subagentTimeoutMessage
} from "./subagent-timeout";
import {
  isAssistantMessage,
  namespaceChildToolCallId,
  summarizeToolResult,
  normalizeUsage,
  usageObservationStatus,
  readAssistantText,
  SUBAGENT_SUMMARY_MAX_LENGTH
} from "./subagent-helpers";
import type {
  BuildSpawnSubagentToolInput,
  SubagentProgressBase,
  SubagentTaskOutcome,
  SubagentToolProgress
} from "./subagent-types";
export async function runSubagentLifecycle(
  child: Agent,
  input: BuildSpawnSubagentToolInput,
  progressBase: SubagentProgressBase,
  task: string,
  childRuntime: AgentRuntimeRef,
  emitProgress: (progress: SubagentToolProgress, text: string) => void,
  signal?: AbortSignal,
  notifyCompacted: (removedToolCallIds?: readonly string[]) => void = () => {},
  /**
   * A run that delivers its result through a terminating tool has no final
   * text reply; a returned string completes it with that summary instead.
   */
  finalSummary?: () => string | undefined,
  resultCapture?: TeamResultCapture,
  includeProseGeometry = false,
  childRuntimeConfig?: AgentProviderRuntimeConfig,
  autoShortCircuitSingleUnit = false
): Promise<SubagentTaskOutcome> {
  const subagentRunId = progressBase.subagentRunId;
  const definition = { name: progressBase.name };
  let terminalMessage: AssistantMessage | undefined;
  let terminalError: string | undefined;
  let terminalAborted = false;
  let acceptingActivity = true;
  let cutOff = false;
  const replies = createSubagentReplyGuard(child, resultCapture);
  let lastReceivedText = "";
  let lastStopReason = "";
  const writeApprovalGate =
    input.pausesForWriteApproval && input.requestUserInput
      ? createWriteApprovalGate({
          requestUserInput: input.requestUserInput,
          runtime: childRuntime,
          locale: input.promptLocale
        })
      : undefined;
  const failureHandoff = createSubagentFailureHandoff();
  // Subagents keep one fixed thinking tier for the entire run so upstream
  // providers that split high/low pools never lose their prompt cache mid-run.
  // Eliminating post-submit tail latency is handled via immediate short-circuit
  // once all expected sections are submitted cleanly.
  // Declared before the handler so a cut-off reply can stop the child, and
  // model-stream activity resets the per-turn inactivity timer.
  let stopCutOff = (): void => {};
  let resetTurnIdleTimeout = (): void => {};
  let clearTurnIdleTimeout = (): void => {};
  let modelRequestInFlight = false;
  let turnIdleTimedOut = false;
  let idleTimeoutFatal = false;
  let completedEarly = false;
  let lastTurnHadError = false;
  let lastTurnSubmitted = false;
  let lastAssistantMessage: AssistantMessage | undefined;
  const previousFinishTurn = child.finishTurn;
  if (resultCapture) {
    child.finishTurn = async (turn, turnSignal) => {
      if (
        lastTurnSubmitted &&
        !lastTurnHadError &&
        (resultCapture.isCompleteExpected() ||
          (autoShortCircuitSingleUnit &&
            resultCapture.isCompleteUnstructured()))
      ) {
        completedEarly = true;
        return { action: "end" };
      }
      return (await previousFinishTurn?.(turn, turnSignal)) ?? undefined;
    };
  }
  let currentTurnAttempt = 0;
  let currentTurnMaxAttempts = 1;
  let retryWaiting = false;
  let turnIdleTimeouts = 0;
  const handleChildEvent = (event: AgentEvent): void => {
    if (!acceptingActivity) return;
    if (event.type === "message_start" && isAssistantMessage(event.message)) {
      lastReceivedText = "";
      lastStopReason = "pending";
      lastTurnHadError = false;
      lastTurnSubmitted = false;
      resetTurnIdleTimeout();
    }
    failureHandoff.observe(event);
    if (event.type === "message_update" && isAssistantMessage(event.message)) {
      resetTurnIdleTimeout();
      if (event.assistantMessageEvent.type === "thinking_delta") {
        emitProgress(
          {
            ...progressBase,
            type: "activity",
            activity: {
              type: "thinking_delta",
              delta: event.assistantMessageEvent.delta
            }
          },
          "子智能体正在思考。"
        );
      } else if (event.assistantMessageEvent.type === "text_delta") {
        lastReceivedText += event.assistantMessageEvent.delta;
        emitProgress(
          {
            ...progressBase,
            type: "activity",
            activity: {
              type: "message_delta",
              delta: event.assistantMessageEvent.delta
            }
          },
          "子智能体正在输出交接摘要。"
        );
      }
      return;
    }

    if (event.type === "tool_execution_start") {
      modelRequestInFlight = false;
      clearTurnIdleTimeout();
      emitProgress(
        {
          ...progressBase,
          type: "activity",
          activity: {
            type: "tool_requested",
            toolCallId: namespaceChildToolCallId(
              subagentRunId,
              event.toolCallId
            ),
            toolName: event.toolName,
            args: event.args
          }
        },
        `子智能体正在调用 ${event.toolName}。`
      );
      return;
    }

    if (event.type === "tool_execution_end") {
      if (event.isError) lastTurnHadError = true;
      else if (event.toolName === "submit_team_result")
        lastTurnSubmitted = true;
      const toolCallId = namespaceChildToolCallId(
        subagentRunId,
        event.toolCallId
      );
      writeApprovalGate?.observeToolResult(event, toolCallId);
      emitProgress(
        {
          ...progressBase,
          type: "activity",
          activity: {
            type: "tool_completed",
            toolCallId,
            toolName: event.toolName,
            resultSummary: summarizeToolResult(event.result, event.toolName),
            isError: event.isError
          }
        },
        `子智能体已完成 ${event.toolName}。`
      );
      // Skill reads have no business mutation to forward; their private bodies
      // stay only in the child transcript, including intermediate progress.
      if (event.toolName !== "load_skill")
        emitProgress(
          {
            ...progressBase,
            type: "child_tool_details",
            toolCallId,
            toolName: event.toolName,
            result: event.result,
            isError: event.isError
          },
          `子智能体工具 ${event.toolName} 的业务结果已同步。`
        );
      return;
    }

    if (event.type === "message_end" && isAssistantMessage(event.message)) {
      modelRequestInFlight = false;
      clearTurnIdleTimeout();
      lastAssistantMessage = event.message;
      lastReceivedText = readAssistantText(event.message);
      lastStopReason = event.message.stopReason;
      if (event.message.stopReason === "aborted") {
        if (turnIdleTimedOut) {
          idleTimeoutFatal = true;
          terminalError = subagentIdleTimeoutMessage(idleTimeoutMs);
        } else {
          terminalAborted = true;
          terminalError = event.message.errorMessage || "子智能体运行已中止。";
        }
      } else if (
        event.message.stopReason === "error" ||
        event.message.errorMessage
      ) {
        terminalError =
          event.message.errorMessage || "子智能体模型返回错误终态。";
      } else {
        const verdict = replies.inspect(
          event.message,
          finalSummary?.() !== undefined
        );
        if (verdict === "cut-off") stopCutOff();
        else if (
          verdict === "final" &&
          !event.message.content.some((item) => item.type === "toolCall")
        )
          terminalMessage = event.message;
      }
    }
  };

  type PromptOutcome =
    | { kind: "completed" }
    | { kind: "failed"; error: unknown }
    | { kind: "aborted" }
    | { kind: "timeout" };
  let resolveEarly: ((outcome: PromptOutcome) => void) | undefined;
  let cancellationRequested = signal?.aborted === true;
  const lifecycleController = new AbortController();
  const abortChild = (): void => {
    acceptingActivity = false;
    cancellationRequested = true;
    lifecycleController.abort();
    child.abort();
    resolveEarly?.({ kind: "aborted" });
  };
  if (!cancellationRequested) {
    signal?.addEventListener("abort", abortChild, { once: true });
  }
  stopCutOff = () => {
    acceptingActivity = false;
    cutOff = true;
    lifecycleController.abort();
    child.abort();
    resolveEarly?.({ kind: "timeout" });
  };

  let status: "completed" | "error" | "aborted" = "completed";
  let errorMessage: string | undefined;
  let summary = "";
  let timedOut = false;
  let timeout: NodeJS.Timeout | undefined;
  let idleTimeout: NodeJS.Timeout | undefined;
  let running: Promise<PromptOutcome> | undefined;
  const timeoutMs = resolveSubagentTimeoutMs(input.timeoutMs);
  const idleTimeoutMs = resolveSubagentIdleTimeoutMs(input.idleTimeoutMs);
  clearTurnIdleTimeout = () => {
    if (idleTimeout) clearTimeout(idleTimeout);
    idleTimeout = undefined;
  };
  resetTurnIdleTimeout = () => {
    clearTurnIdleTimeout();
    if (
      !acceptingActivity ||
      !modelRequestInFlight ||
      retryWaiting ||
      idleTimeoutMs <= 0
    ) {
      return;
    }
    idleTimeout = setTimeout(() => {
      idleTimeout = undefined;
      if (!acceptingActivity || !modelRequestInFlight) return;
      turnIdleTimedOut = true;
      turnIdleTimeouts += 1;
      if (
        turnIdleTimeouts <= 1 &&
        currentTurnAttempt < currentTurnMaxAttempts
      ) {
        // Abort only this attempt so the retry coordinator can retry once.
        child.abort();
        return;
      }
      acceptingActivity = false;
      idleTimeoutFatal = true;
      lifecycleController.abort();
      child.abort();
      resolveEarly?.({ kind: "timeout" });
    }, idleTimeoutMs);
    idleTimeout.unref();
  };
  try {
    if (cancellationRequested) {
      status = "aborted";
      errorMessage = "子智能体运行已中止。";
    } else {
      const early = new Promise<PromptOutcome>((resolve) => {
        resolveEarly = resolve;
      });
      // Time spent waiting for the user's approval does not count.
      let remainingMs = timeoutMs;
      let armedAt = Date.now();
      const armTimeout = (): void => {
        armedAt = Date.now();
        timeout = setTimeout(() => {
          acceptingActivity = false;
          timedOut = true;
          lifecycleController.abort();
          child.abort();
          resolveEarly?.({ kind: "timeout" });
        }, remainingMs);
        timeout.unref();
      };
      armTimeout();
      const taskMessage: UserMessage = {
        role: "user",
        content: task,
        timestamp: Date.now()
      };
      const contextGuard = input.contextPolicy
        ? new RunContextManager({
            agent: child,
            policy: input.contextPolicy,
            model: child.state.model,
            summaryModel: resolveSummaryModel(
              {
                model: child.state.model,
                streamFn: child.streamFunction,
                thinkingLevel: child.state.thinkingLevel,
                runtime: childRuntime
              },
              undefined,
              childRuntimeConfig
            ),
            runId: subagentRunId,
            sessionId: input.parentSessionId,
            messageId: `${subagentRunId}_assistant`,
            runtime: childRuntime,
            fixedTokens: estimateRunFixedTokens(
              child.state.systemPrompt,
              child.state.tools
            ),
            signal: lifecycleController.signal,
            emit: (event) => {
              if (event.type !== "agent.usage_observed") return;
              emitProgress(
                { ...progressBase, type: "usage_observed", ...event.payload },
                "子智能体上下文已压缩。"
              );
            },
            setBusy: () => {},
            notifyCompacted
          })
        : undefined;
      if (writeApprovalGate) {
        child.prepareNextTurnWithContext = async (context) => {
          clearTimeout(timeout);
          remainingMs = Math.max(0, remainingMs - (Date.now() - armedAt));
          let approval: UserMessage | undefined;
          try {
            approval = await writeApprovalGate.wait(lifecycleController.signal);
          } finally {
            if (!lifecycleController.signal.aborted) armTimeout();
          }
          if (approval) contextGuard?.state.midRunMessages.add(approval);
          const update = await contextGuard?.prepareNextTurn(context);
          return approval
            ? { ...update, messages: [...(update?.messages ?? []), approval] }
            : update;
        };
      } else if (contextGuard) {
        child.prepareNextTurnWithContext = contextGuard.prepareNextTurn;
      }
      contextGuard?.noteRunStart(taskMessage, undefined);
      running = (async () => {
        await contextGuard?.beforeRun(taskMessage);
        lifecycleController.signal.throwIfAborted();
        contextGuard?.assertFits(taskMessage);
        await runAgentWithTurnRetries({
          agent: child,
          initialPrompt: taskMessage,
          runId: subagentRunId,
          ...(contextGuard
            ? {
                contextOverflow: {
                  matches: (message) => contextGuard.matchesOverflow(message),
                  recover: (message) => contextGuard.recoverOverflow(message)
                }
              }
            : {}),
          signal: lifecycleController.signal,
          ...(input.retryPolicy ? { retryPolicy: input.retryPolicy } : {}),
          classifyFailure: (message) => {
            if (turnIdleTimedOut && message.stopReason === "aborted") {
              return subagentIdleTimeoutMessage(idleTimeoutMs);
            }
            return isRetryableAssistantError(message)
              ? message.errorMessage || "模型连接暂时不可用。"
              : undefined;
          },
          onEvent: handleChildEvent,
          onAssistantMessageEnded: (message, attempt) => {
            const usage = normalizeUsage(message.usage);
            if (!usage) return;
            emitProgress(
              {
                ...progressBase,
                type: "usage_observed",
                observationId: `${attempt.turnId}:attempt:${attempt.attempt}`,
                observedAt: new Date().toISOString(),
                messageId: `${subagentRunId}_assistant`,
                turnId: attempt.turnId,
                attempt: attempt.attempt,
                status: usageObservationStatus(message),
                hadToolCall: message.content.some(
                  (item) => item.type === "toolCall"
                ),
                usage,
                runtime: childRuntime
              },
              "子智能体模型请求已完成。"
            );
          },
          onTurnStarted: (attempt) => {
            retryWaiting = false;
            modelRequestInFlight = true;
            turnIdleTimedOut = false;
            if (attempt.attempt === 1) turnIdleTimeouts = 0;
            currentTurnAttempt = attempt.attempt;
            currentTurnMaxAttempts = attempt.maxAttempts;
            resetTurnIdleTimeout();
            if (!acceptingActivity) return;
            emitProgress(
              {
                ...progressBase,
                type: "activity",
                activity: { type: "turn_started", ...attempt }
              },
              `子智能体正在进行第 ${attempt.attempt} 次模型请求。`
            );
          },
          onRetryRollback: () => {
            modelRequestInFlight = false;
            turnIdleTimedOut = false;
            clearTurnIdleTimeout();
          },
          onRetryScheduled: (retry) => {
            retryWaiting = true;
            modelRequestInFlight = false;
            clearTurnIdleTimeout();
            if (!acceptingActivity) return;
            emitProgress(
              {
                ...progressBase,
                type: "activity",
                activity: { type: "retry_scheduled", ...retry }
              },
              `子智能体网络连接波动，将进行第 ${retry.nextAttempt - 1}/${retry.maxAttempts - 1} 次重试。`
            );
          }
        });
      })()
        .then((): PromptOutcome => ({ kind: "completed" }))
        .catch((error: unknown): PromptOutcome => ({
          kind: "failed",
          error
        }));
      const outcome = await Promise.race([running, early]);
      if (outcome.kind === "failed") throw outcome.error;
      if (outcome.kind === "aborted") {
        status = "aborted";
        errorMessage = "子智能体运行已中止。";
      }
    }
    if (completedEarly) {
      status = "completed";
      errorMessage = undefined;
    } else if (timedOut) {
      status = "error";
      errorMessage = subagentTimeoutMessage(timeoutMs);
    } else if (idleTimeoutFatal) {
      status = "error";
      errorMessage = subagentIdleTimeoutMessage(idleTimeoutMs);
    } else if (cutOff) {
      status = "error";
      errorMessage = replies.cutOffMessage();
    } else if (
      status === "completed" &&
      (cancellationRequested || terminalAborted)
    ) {
      status = "aborted";
      errorMessage = terminalError ?? "子智能体运行已中止。";
    } else if (terminalError) {
      status = "error";
      errorMessage = terminalError;
    } else if (status === "completed" && !terminalMessage) {
      status = "error";
      errorMessage = "子智能体运行结束，但没有返回最终交接摘要。";
    }
  } catch (error: unknown) {
    if (completedEarly) {
      status = "completed";
      errorMessage = undefined;
    } else {
      status = cancellationRequested || signal?.aborted ? "aborted" : "error";
      errorMessage = timedOut
        ? subagentTimeoutMessage(timeoutMs)
        : idleTimeoutFatal
          ? subagentIdleTimeoutMessage(idleTimeoutMs)
          : cutOff
            ? replies.cutOffMessage()
            : error instanceof Error
              ? error.message
              : "子智能体运行失败。";
    }
  } finally {
    acceptingActivity = false;
    if (previousFinishTurn) child.finishTurn = previousFinishTurn;
    else delete child.finishTurn;
    clearTurnIdleTimeout();
    if (timeout) clearTimeout(timeout);
    resolveEarly = undefined;
    signal?.removeEventListener("abort", abortChild);
  }

  const deliveredSummary = finalSummary?.();
  if (
    deliveredSummary &&
    !timedOut &&
    !idleTimeoutFatal &&
    status !== "aborted"
  ) {
    status = "completed";
    errorMessage = undefined;
  }
  if (status === "completed") {
    summary = (
      deliveredSummary ??
      (terminalMessage
        ? readAssistantText(terminalMessage)
        : completedEarly
          ? "本批交付单元已全部提交。"
          : "")
    )
      .trim()
      .slice(0, SUBAGENT_SUMMARY_MAX_LENGTH);
    if (!summary) {
      status = "error";
      errorMessage = "子智能体没有生成可交接的摘要。";
    }
  }
  if (status !== "completed") {
    summary =
      `${status === "aborted" ? "子智能体执行已中止" : "子智能体执行失败"}：${errorMessage}`.slice(
        0,
        SUBAGENT_SUMMARY_MAX_LENGTH
      );
  }

  let savedResult: import("./team-result-store").StoredTeamResult | undefined;
  if (resultCapture && input.resultStore) {
    if (
      !resultCapture.hasSections() &&
      lastReceivedText &&
      lastStopReason !== "length"
    )
      resultCapture.appendFragment(lastReceivedText);
    if (resultCapture.exceeded()) {
      status = "error";
      errorMessage =
        "本次成果超过 200 万字符保存上限；已保留限额内原文，结果不完整。请按集/章拆小任务后从断点续交。";
    }
    const text = resultCapture.text();
    const metadata = resultCapture.metadata(status === "completed");
    if (metadata.missingSections.length && status === "completed") {
      status = "error";
      errorMessage = `尚缺交付单元：${metadata.missingSections.join("、")}；已有成果保留。`;
    }
    if (text) {
      savedResult = {
        id: subagentRunId,
        name: definition.name,
        text,
        metadata,
        ...(resultCapture.hasSections()
          ? { sections: resultCapture.sectionTexts() }
          : {}),
        ...(includeProseGeometry ? { includeProseGeometry: true } : {})
      };
      input.resultStore.put(savedResult);
      if (
        status === "completed" &&
        metadata.complete &&
        input.localPolishRunner
      ) {
        try {
          await input.resultStore.polishCompleted(
            subagentRunId,
            input.localPolishRunner,
            signal
          );
          savedResult = input.resultStore.get(subagentRunId)!;
        } catch (error) {
          status = signal?.aborted ? "aborted" : "error";
          errorMessage =
            error instanceof Error ? error.message : "局部修订失败";
          savedResult = {
            ...savedResult,
            metadata: { ...savedResult.metadata, complete: false }
          };
          input.resultStore.put(savedResult);
        }
      }
      summary = [
        status !== "completed" ? `${errorMessage ?? "任务未完成"}\n` : "",
        await teamResultHandoff(
          savedResult,
          savedResult.includeProseGeometry ? 8_000 : undefined,
          input.promptLocale === "en-US",
          input.resultStore
        )
      ].join("");
    }
  }
  const usageMessage = terminalMessage ?? lastAssistantMessage;
  const usage = usageMessage ? normalizeUsage(usageMessage.usage) : undefined;
  try {
    emitProgress(
      {
        ...progressBase,
        type: "completed",
        status,
        summary,
        ...(savedResult
          ? { output: savedResult.text, result: savedResult.metadata }
          : {}),
        ...(errorMessage ? { errorMessage: errorMessage.slice(0, 4_000) } : {}),
        ...(usage ? { usage } : {})
      },
      status === "completed"
        ? `子智能体「${definition.name}」已完成。`
        : summary
    );
    // Activity already retains the fragment in the UI. Include it in the
    // parent's tool result too, while leaving the terminal error unchanged.
    return failureHandoff.forParent({
      status,
      summary,
      ...(savedResult
        ? { resultId: savedResult.id, result: savedResult.metadata }
        : {})
    });
  } finally {
    // Timeout/abort remains visible immediately. The parent tool still owns
    // this child until its model, tools and retry listeners really finish.
    await running;
  }
}
