import {
  chatAssistantProjectKey,
  CommandEnvelopeSchema,
  EXTRAS_AGENT_USAGE_MODULES,
  SessionPromptAcceptedPayloadSchema,
  assertExtrasAgentBudget,
  conversationPromptBudgetError,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult,
  type ExtrasAgentRunSpec
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
import { withCompactionUsageConfig } from "../../main/context-compaction-run";
import { resolveModelRunSettings } from "../../main/model-run-settings";
import { createUsageRunContext } from "../../main/usage-observation";
import { prepareExtrasTask, type ExtrasTaskResolution } from "./task-resolver";
import { decompositionModelCapacity } from "./long-book-decomposition/model-capacity";
import {
  awaitFusionAcceptance,
  PlotFusionTransaction
} from "./plot-fusion/transaction";
import type {
  ExtrasAgentRunDependencies,
  ExtrasAgentRunCommand
} from "./run-types";
export type {
  ExtrasAgentActiveRun,
  ExtrasAgentRunDependencies
} from "./run-types";
const pendingIdentityScopes = new WeakMap<object, Set<string>>();

function rejected(
  command: CommandEnvelope,
  message: string,
  code = "extras_agent.run_failed"
): CommandResult {
  return {
    status: "rejected",
    requestId: command.id,
    error: { code, message }
  };
}

/**
 * Resolves the saved profile, model and budget for a "更多功能" run and hands
 * the authoritative spec to the Agent Utility. Mirrors `session.prompt`
 * bookkeeping so usage, aborts and busy checks see extras runs too.
 */
export async function runExtrasAgent(
  deps: ExtrasAgentRunDependencies,
  command: ExtrasAgentRunCommand
): Promise<CommandResult> {
  const { correlationId } = command.context;
  const { task, conversation, sessionId } = command.payload;
  const ownerId = conversation ? createId("prompt") : command.id;
  const identityScope =
    task.agentId === "book-title-design" ||
    task.agentId === "book-synopsis-design" ||
    task.agentId === "book-cover-design"
      ? `${chatAssistantProjectKey(task.input.book)}:${task.agentId}`
      : undefined;
  let pending = pendingIdentityScopes.get(deps.activeRuns);
  if (!pending) {
    pending = new Set();
    pendingIdentityScopes.set(deps.activeRuns, pending);
  }
  if (
    identityScope &&
    (pending.has(identityScope) ||
      [...deps.activeRuns.values()].some(
        (run) =>
          run.bookIdentity &&
          `${chatAssistantProjectKey(run.bookIdentity.book)}:book-${run.bookIdentity.field === "title" ? "title" : run.bookIdentity.field === "synopsis" ? "synopsis" : "cover"}-design` ===
            identityScope
      ))
  )
    return rejected(
      command,
      "同一本书的该字段正在生成，请等待或停止当前运行。",
      "book_identity.field_busy"
    );
  if (identityScope) pending.add(identityScope);
  const release = conversation
    ? deps.acquireConversation(sessionId, ownerId)
    : () => undefined;
  if (!release) {
    if (identityScope) pending.delete(identityScope);
    return rejected(
      command,
      "此对话仍在运行或管理历史，请稍后重试。",
      "agent.session_busy"
    );
  }
  let finishAcceptance: (() => void) | undefined;
  let resolution: ExtrasTaskResolution | undefined;
  let acceptedRun = false;
  let keepOwnership = false;
  let startFailureCode: string | undefined;
  try {
    const runtimeConfig = await deps.resolveModel(command.payload.modelId);
    const prepared = await prepareExtrasTask(deps, command, runtimeConfig);
    resolution = prepared.resolution;
    if (
      resolution.task.agentId === "long-book-decomposition" &&
      command.payload.modelId !== resolution.task.input.modelId
    )
      throw new Error("运行模型必须与任务快照一致。");
    if (
      resolution.transformationModelId &&
      command.payload.modelId !== resolution.transformationModelId
    )
      throw new Error("运行模型必须与改编任务快照一致。");
    const budgetModel =
      resolution.task.agentId === "long-book-decomposition"
        ? runtimeConfig
          ? await decompositionModelCapacity(
              deps.requestAgent,
              command,
              runtimeConfig,
              "run"
            )
          : deps.evaluationMode
            ? { contextWindow: 128_000, maxTokens: 8192 }
            : undefined
        : (prepared.capacity ??
          runtimeConfig ??
          (deps.evaluationMode && resolution.bookIdentity
            ? { contextWindow: 128_000, maxTokens: 8192 }
            : undefined));
    assertExtrasAgentBudget(resolution.task, budgetModel);
    if (resolution.bookIdentity && runtimeConfig)
      resolution.bookIdentity.model = {
        id: runtimeConfig.id,
        label: runtimeConfig.label
      };
    const { thinkingLevel, temperature } = resolveModelRunSettings(
      runtimeConfig,
      {
        thinkingLevel:
          resolution.task.agentId === "long-book-decomposition"
            ? resolution.task.input.thinkingLevel
            : command.payload.thinkingLevel,
        temperature: command.payload.temperature
      }
    );
    const compaction =
      conversation || task.agentId === "long-book-decomposition"
        ? await deps.resolveContextCompaction(runtimeConfig?.id)
        : undefined;
    if (compaction && task.agentId === "long-book-decomposition")
      compaction.contextCompactionSettings.enabled = true;
    if (conversation) {
      const promptError = conversationPromptBudgetError(
        conversation,
        compaction?.contextCompactionSettings.budgetTokens
      );
      if (promptError)
        return {
          status: "rejected",
          requestId: command.id,
          error: promptError
        };
    }
    const spec: ExtrasAgentRunSpec = {
      sessionId,
      ...(runtimeConfig ? { runtimeConfig } : {}),
      ...(thinkingLevel ? { thinkingLevel } : {}),
      ...(temperature !== undefined ? { temperature } : {}),
      task: resolution.task,
      ...(conversation
        ? {
            conversation: resolution.plotFusionPendingTurn?.turn.rebuiltContext
              ? { ...conversation, historyMode: "replace" as const }
              : conversation
          }
        : {}),
      ...compaction
    };
    const usageContext = createUsageRunContext(
      EXTRAS_AGENT_USAGE_MODULES[task.agentId],
      runtimeConfig,
      compaction ? withCompactionUsageConfig({}, compaction) : {}
    );
    deps.pendingUsageContexts.set(correlationId, usageContext);
    const internalCommand = CommandEnvelopeSchema.parse(
      createEnvelope("agent.extras_run", spec, {
        id: ownerId,
        context: command.context
      })
    );
    if (resolution.plotFusionPendingTurn)
      finishAcceptance = awaitFusionAcceptance(
        deps.activeRuns,
        sessionId,
        correlationId
      );
    keepOwnership = true;
    const result = await deps.requestAgent(internalCommand);
    if (result.status !== "accepted") {
      keepOwnership = false;
      startFailureCode = result.error.code;
      return { ...result, requestId: command.id };
    }
    const accepted = SessionPromptAcceptedPayloadSchema.parse(result.payload);
    acceptedRun = true;
    const provisional = [...deps.activeRuns.entries()].find(
      ([, run]) => run.correlationId === correlationId
    );
    if (
      accepted.sessionId !== sessionId ||
      (provisional && provisional[0] !== accepted.runId)
    ) {
      return rejected(
        command,
        "Agent acceptance does not match the extras agent run.",
        "ipc.invalid_agent_acceptance"
      );
    }
    if (!deps.terminalRuns.has(accepted.runId)) {
      deps.activeRuns.set(accepted.runId, {
        sessionId: accepted.sessionId,
        correlationId,
        runtime: accepted.runtime,
        accepted: true,
        promptRequestId: internalCommand.id,
        ...(resolution.resourceId ? { resourceId: resolution.resourceId } : {}),
        usageContext,
        ...(resolution.bookIdentity
          ? { bookIdentity: resolution.bookIdentity }
          : {}),
        ...(resolution.transformation
          ? { transformation: resolution.transformation }
          : {}),
        ...(resolution.plotFusionPendingTurn
          ? {
              plotFusion: new PlotFusionTransaction(
                resolution.plotFusionPendingTurn
              )
            }
          : {}),
        ...(resolution.decompositionJobId
          ? {
              decompositionJobId: resolution.decompositionJobId,
              decompositionOutputVersion: resolution.decompositionOutputVersion,
              decompositionAttemptId: resolution.decompositionAttemptId,
              decompositionUnitIds: resolution.decompositionUnitIds,
              decompositionPhase: resolution.decompositionPhase
            }
          : {})
      });
    }
    return { status: "accepted", requestId: command.id, payload: accepted };
  } catch (error: unknown) {
    return rejected(
      command,
      error instanceof Error ? error.message : "启动智能体失败。"
    );
  } finally {
    finishAcceptance?.();
    if (!acceptedRun && resolution?.transformation)
      await deps.cancelTransformation?.(resolution);
    if (!acceptedRun && resolution?.decompositionJobId)
      await deps.cancelDecomposition?.(resolution, startFailureCode);
    deps.pendingUsageContexts.delete(correlationId);
    if (!keepOwnership) release();
    if (identityScope) pending.delete(identityScope);
  }
}
