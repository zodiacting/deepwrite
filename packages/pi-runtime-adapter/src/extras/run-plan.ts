import { bookTitleDesignAgent } from "./agents/book-identity/title-design";
import { bookSynopsisDesignAgent } from "./agents/book-identity/synopsis-design";
import { bookCoverDesignAgent } from "./agents/book-identity/cover-design";
import {
  assertExtrasAgentBudget,
  assertConversationPromptBudget,
  type ExtrasAgentResolvedTask,
  type ExtrasAgentRunSpec
} from "@maomaoxiezuo/contracts";
import type { ContextPolicy } from "../kernel/context";
import type { AgentRunPlan, AgentRunTarget } from "../kernel/run-plan";
import type { LongCommandExecutor } from "../long-agent-tools";
import { buildSpawnSubagentTool } from "../subagent-runtime";
import type { AgentRunBuildContext } from "../kernel/run-plan";
import { rawUserMessageContent } from "../prompts-user-message";
import { buildCloudWebSearchTools } from "../maomao-web-search-tool";
import { finalOutputEvents } from "./final-output";
import { plotFusionAgent, plotFusionRunOptions } from "./agents/plot-fusion";
import { plotFusionSliceAgent } from "./agents/plot-fusion-slice";
import { wireUserContent } from "../kernel/run-model";
import { chatNormalAgent } from "./agents/chat-normal";
import { chatProjectAgent } from "./agents/chat-project";
import { chatRoleplayAgent } from "./agents/chat-roleplay";
import { longBookAnalysisAgent } from "./agents/long-book-analysis";
import { longBookDecompositionAgent } from "./agents/long-book-decomposition/definition";
import { longMaterialGuideAgent } from "./agents/long-material-guide";
import { continuityStateAgent } from "./agents/continuity-state";
import { longBookTransformationAgent } from "./agents/long-book-transformation/definition";
import { revisionAnalysisAgent } from "./agents/revision-analysis";
import { shortBookAnalysisAgent } from "./agents/short-book-analysis";
import { styleComparisonAgent } from "./agents/style-comparison";
import {
  bindExtrasAgent,
  bindExtrasConversationAgent,
  type BoundExtrasAgent,
  type ExtrasAgentRunServices
} from "./definition";

export interface ExtrasAgentRunInput {
  runId: string;
  spec: ExtrasAgentRunSpec;
  signal?: AbortSignal;
  longCommandExecutor?: LongCommandExecutor;
  bookIdentitySubmit?: ExtrasAgentRunServices["bookIdentitySubmit"];
  longBookTransformationSubmit?: ExtrasAgentRunServices["longBookTransformationSubmit"];
  decompositionQuery?: ExtrasAgentRunServices["decompositionQuery"];
  decompositionSubmit?: ExtrasAgentRunServices["decompositionSubmit"];
  decompositionPlanTopic?: ExtrasAgentRunServices["decompositionPlanTopic"];
}

/** The extras agent registry: every agent id maps to exactly one definition. */
export function resolveExtrasAgent(
  task: ExtrasAgentResolvedTask
): BoundExtrasAgent {
  switch (task.agentId) {
    case "book-title-design":
      return bindExtrasAgent(bookTitleDesignAgent, task);
    case "book-synopsis-design":
      return bindExtrasAgent(bookSynopsisDesignAgent, task);
    case "book-cover-design":
      return bindExtrasAgent(bookCoverDesignAgent, task);
    case "revision-analysis":
      return bindExtrasAgent(revisionAnalysisAgent, task);
    case "short-book-analysis":
      return bindExtrasAgent(shortBookAnalysisAgent, task);
    case "long-book-analysis":
      return bindExtrasAgent(longBookAnalysisAgent, task);
    case "long-book-decomposition":
      return bindExtrasAgent(longBookDecompositionAgent, task);
    case "long-book-transformation":
      return bindExtrasAgent(longBookTransformationAgent, task);
    case "long-material-guide":
      return bindExtrasAgent(longMaterialGuideAgent, task);
    case "continuity-state":
      return bindExtrasAgent(continuityStateAgent, task);
    case "style-comparison":
      return bindExtrasAgent(styleComparisonAgent, task);
    case "plot-fusion":
      return bindExtrasConversationAgent(plotFusionAgent, task);
    case "plot-fusion-slice":
      return bindExtrasAgent(plotFusionSliceAgent, task);
    case "chat-normal":
      return bindExtrasConversationAgent(chatNormalAgent, task);
    case "chat-project":
      return bindExtrasConversationAgent(chatProjectAgent, task);
    case "chat-roleplay":
      return bindExtrasConversationAgent(chatRoleplayAgent, task);
  }
}

/**
 * Plans a "更多功能" run; see `ExtrasTaskAgentDefinition` for one-shot tasks
 * and `ExtrasConversationAgentDefinition` for chats.
 */
export function planExtrasRun(input: ExtrasAgentRunInput): AgentRunPlan {
  const { runId, spec, signal } = input;
  const agent = resolveExtrasAgent(spec.task);
  const identity = { runId, sessionId: spec.sessionId };
  const services: ExtrasAgentRunServices = {
    ...identity,
    ...(input.longBookTransformationSubmit
      ? { longBookTransformationSubmit: input.longBookTransformationSubmit }
      : {}),
    ...(input.bookIdentitySubmit
      ? { bookIdentitySubmit: input.bookIdentitySubmit }
      : {}),
    ...(input.decompositionQuery
      ? { decompositionQuery: input.decompositionQuery }
      : {}),
    ...(input.decompositionSubmit
      ? { decompositionSubmit: input.decompositionSubmit }
      : {}),
    ...(input.decompositionPlanTopic
      ? { decompositionPlanTopic: input.decompositionPlanTopic }
      : {}),
    ...(input.longCommandExecutor
      ? { longCommandExecutor: input.longCommandExecutor }
      : {})
  };
  const target: AgentRunTarget = {
    ...identity,
    ...(signal ? { signal } : {}),
    ...(spec.runtimeConfig ? { runtimeConfig: spec.runtimeConfig } : {}),
    ...(spec.thinkingLevel ? { thinkingLevel: spec.thinkingLevel } : {}),
    ...(spec.temperature !== undefined ? { temperature: spec.temperature } : {})
  };
  const shared = {
    eventSource: identity,
    portableToolSchemaProfile: "default" as const,
    assertModelBudget: (
      model: Parameters<typeof assertExtrasAgentBudget>[1]
    ) => {
      assertExtrasAgentBudget(spec.task, model);
      if (spec.conversation)
        assertConversationPromptBudget(
          spec.conversation,
          spec.contextCompactionSettings?.budgetTokens
        );
    },
    build: (context: AgentRunBuildContext) => {
      const runServices = {
        ...services,
        localFaux: context.runtime.mode === "local-faux"
      };
      const tools = [
        ...agent.tools(runServices),
        ...buildCloudWebSearchTools(
          {
            ...target,
            webSearchEnabled:
              agent.interaction === "conversation" && agent.webSearchEnabled
          },
          { signal: context.parentSignal }
        )
      ];
      const orchestration =
        agent.interaction === "task"
          ? agent.orchestration?.(runServices)
          : undefined;
      if (orchestration) {
        const spawn = buildSpawnSubagentTool({
          parentSessionId: spec.sessionId,
          parentSignal: context.parentSignal,
          parentRuntime: context.runtime,
          model: context.model,
          thinkingLevel: context.thinkingLevel,
          streamFn: context.spawnStreamFn,
          getParentMessages: context.getParentMessages,
          definitions: orchestration.definitions,
          prepareChild: orchestration.prepareChild,
          buildChildTools: () => [],
          parallel: true,
          ...(orchestration.maxConcurrency
            ? { maxConcurrency: orchestration.maxConcurrency }
            : {}),
          workspaceAccess: "none",
          ...(agent.interaction === "task" &&
          agent.contextTask &&
          spec.contextCompactionSettings
            ? {
                contextPolicy: {
                  settings: spec.contextCompactionSettings,
                  task: agent.contextTask,
                  toolCompactors: agent.toolCompactors ?? {}
                }
              }
            : {})
        });
        if (spawn) tools.push(spawn);
      }
      return { systemPrompt: agent.systemPrompt, tools };
    }
  };
  if (agent.interaction === "task") {
    return {
      ...shared,
      target: {
        ...target,
        ...(spec.compactionRuntimeConfig
          ? { compactionRuntimeConfig: spec.compactionRuntimeConfig }
          : {})
      },
      ...(agent.contextTask && spec.contextCompactionSettings
        ? {
            contextPolicy: {
              settings: spec.contextCompactionSettings,
              task: agent.contextTask,
              toolCompactors: agent.toolCompactors ?? {}
            }
          }
        : {}),
      fauxResponses: () => agent.faux(runId),
      userMessageContent: () => agent.userMessage,
      ...(agent.requiredOutputTool
        ? { requiredOutputTool: agent.requiredOutputTool }
        : {}),
      ...(agent.finalOutput
        ? { completionEvents: (event) => finalOutputEvents(agent, event) }
        : {})
    };
  }
  const fusion =
    spec.task.agentId === "plot-fusion" ? spec.task.input : undefined;
  const turn = spec.conversation;
  if (!turn)
    throw new Error("Conversation agents require the conversation turn.");
  // One-shot analyses are budgeted up front and never compacted: dropping
  // source text would silently weaken their evidence. Chats are compacted.
  const contextPolicy: ContextPolicy | undefined =
    spec.contextCompactionSettings && {
      settings: spec.contextCompactionSettings,
      task: fusion
        ? "plot-fusion"
        : spec.task.agentId === "chat-roleplay"
          ? "roleplay"
          : "chat",
      ...(fusion
        ? {
            pinnedPrefixMessages: plotFusionRunOptions(fusion).pinned,
            isPinnedMessage: plotFusionRunOptions(fusion).isPinnedMessage
          }
        : {}),
      toolCompactors: {},
      ...(turn.checkpoint ? { checkpoint: turn.checkpoint } : {}),
      ...(turn.compaction ? { manual: turn.compaction } : {})
    };
  return {
    ...shared,
    target: {
      ...target,
      ...(fusion ? plotFusionRunOptions(fusion).target : {}),
      ...(turn.history?.length ? { conversationHistory: turn.history } : {}),
      ...(turn.historyMode === "replace"
        ? { conversationHistoryMode: "replace" as const }
        : {}),
      ...(fusion?.historyMode === "replace"
        ? { conversationHistoryMode: "replace" as const }
        : {}),
      ...(turn.attachments?.length ? { attachments: turn.attachments } : {}),
      ...(agent.webSearchEnabled ? { webSearchEnabled: true } : {}),
      ...(spec.compactionRuntimeConfig
        ? { compactionRuntimeConfig: spec.compactionRuntimeConfig }
        : {})
    },
    ...(contextPolicy ? { contextPolicy } : {}),
    agentKey: `${spec.sessionId}:extras:${agent.conversationKey}`,
    fauxResponses: (thinkingLevel) =>
      agent.faux({ message: turn.message, thinking: thinkingLevel !== "off" }),
    userMessageContent: () =>
      fusion
        ? wireUserContent(fusion.userWireBlocks)
        : rawUserMessageContent({
            prompt: turn.message,
            ...(turn.attachments ? { attachments: turn.attachments } : {})
          })
  };
}
