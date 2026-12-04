import { draftingContextPreparation } from "./drafting-context-prefetch";
import { adaptationSourceRequirements } from "./script-adaptation-tools";
import { longScreenplayRequirements } from "./long-subagent-requirements";
import {
  fauxAssistantMessage,
  fauxText,
  fauxThinking
} from "@earendil-works/pi-ai";
import type { AgentTurnRetryPolicyOptions } from "./agent-turn-retry";
import { assertConversationPromptBudget } from "@maomaoxiezuo/contracts";
import { conversationAgentKey } from "./conversation-agent-rebuild";
import { buildLocalThinking, buildLocalWritingResponse } from "./faux-local";
import type { AgentRunPlan } from "./kernel/run-plan";
import { libraryManagementParentPrompt } from "./library-management-runtime";
import { teamManagementParentPrompt } from "./team-management-runtime";
import { resolvePortableToolSchemaProfile } from "./portable-tool-schema";
import { buildLongRuntimeToolBoundary } from "./prompts-long";
import {
  buildEffectiveSystemPrompt,
  buildFollowUpRawUserMessageContent,
  buildLongFollowUpTurnUserMessageContent,
  buildRawUserMessage,
  buildRuntimeUserMessageContent,
  longAgentRefreshesDesignContextOnLaterTurns
} from "./prompts";
import { buildRunTools } from "./run-tools";
import type { AgentRunInput } from "./runtime-types";
import type { AgentToolExecutionHooks } from "./subagent-runtime";
import { workspaceContextPolicy } from "./workspace-context-policy";
import { selectedSkillPreparation } from "./workspace-selected-skills";
import { teamDispatchRule } from "./team-dispatch-guard";

export interface WorkspaceRunPlanOptions {
  /** Overrides the localized ground rules; normally omitted. */
  basePrompt?: string;
  toolExecutionHooks: AgentToolExecutionHooks;
  retryPolicy?: AgentTurnRetryPolicyOptions;
  subagentTimeoutMs?: number;
}

/**
 * Assembles creation-space and library runs that arrive through
 * `session.prompt`. "更多功能" agents, chat included, use `planExtrasRun`.
 */
export function planWorkspaceRun(
  input: AgentRunInput,
  options: WorkspaceRunPlanOptions
): AgentRunPlan {
  const shortWorkspace = input.workspaceContext?.shortWorkspace;
  const scriptWorkspace = input.workspaceContext?.scriptWorkspace;
  const contextPolicy = workspaceContextPolicy(input);
  const portableToolSchemaProfile = resolvePortableToolSchemaProfile(
    input.workspaceContext
  );
  return {
    target: input,
    eventSource: input,
    agentKey: conversationAgentKey(input),
    portableToolSchemaProfile,
    pausesForWriteApproval: input.writeApprovalMode !== "auto-approve",
    assertModelBudget: () =>
      assertConversationPromptBudget(
        { message: input.prompt, attachments: input.attachments },
        input.contextCompactionSettings?.budgetTokens
      ),
    fauxResponses: (thinkingLevel) => [
      fauxAssistantMessage(
        thinkingLevel === "off"
          ? [fauxText(buildLocalWritingResponse(input))]
          : [
              fauxThinking(buildLocalThinking(input)),
              fauxText(buildLocalWritingResponse(input))
            ]
      )
    ],
    build: (context) => {
      const tools = buildRunTools(input, {
        model: context.model,
        thinkingLevel: context.thinkingLevel,
        streamFn: context.spawnStreamFn,
        parentRuntime: context.runtime,
        parentSignal: context.parentSignal,
        requestUserInput: context.requestUserInput,
        portableToolSchemaProfile,
        toolExecutionHooks: options.toolExecutionHooks,
        ...(options.retryPolicy ? { retryPolicy: options.retryPolicy } : {}),
        ...(options.subagentTimeoutMs === undefined
          ? {}
          : { subagentTimeoutMs: options.subagentTimeoutMs }),
        getParentMessages: context.getParentMessages,
        onContextCompacted: context.onContextCompacted,
        onWriteApprovalSettled: context.onWriteApprovalSettled
      });
      const skillPreparation = selectedSkillPreparation(
        input,
        tools,
        context.runtime
      );
      // In teamDispatchOnly mode the parent lead is forbidden from drafting;
      // route drafting prefetch directly to writer/reviewer subagents instead.
      const draftingPreparation =
        input.teamDispatchOnly && input.subagentDefinitions?.length
          ? undefined
          : draftingContextPreparation(input);
      return {
        ...(skillPreparation ? { prepareInstructions: skillPreparation } : {}),
        ...(draftingPreparation
          ? { prepareTurnContext: draftingPreparation }
          : {}),
        systemPrompt: [
          buildEffectiveSystemPrompt(
            options.basePrompt,
            input,
            tools.map((tool) => tool.name)
          ),
          libraryManagementParentPrompt(input),
          teamManagementParentPrompt(input),
          adaptationSourceRequirements(input),
          input.workspaceContext?.longWorkspace
            ? "【长篇改编流程】原长篇保留原文和拆书成果。用户明确要求改编、开写剧本或进入关联剧本时，主智能体调用 open_adaptation_workspace，客户端在本回合结束后创建或打开原书下面的关联剧本，承接当前规划和团队成果；随后在剧本里继续对话。不要仅在原书会话输出剧本后就声称已经保存，也不要要求作者自己找菜单或复制成稿。仅讨论方案或续写小说时保留当前原书。素材库不是前置条件，禁止覆盖原著存剧本。若作者要求进入后等待，不自动写正文。"
            : "",
          input.longAgentProfile ? longScreenplayRequirements(input) : "",
          input.longAgentProfile && input.workspaceContext?.longWorkspace
            ? buildLongRuntimeToolBoundary(tools, input.promptLocale)
            : "",
          input.teamDispatchOnly &&
          tools.some((tool) => tool.name === "spawn_subagent")
            ? teamDispatchRule(input.promptLocale)
            : ""
        ]
          .filter(Boolean)
          .join("\n\n"),
        tools
      };
    },
    fastToolContinuation:
      input.teamDispatchOnly && input.subagentDefinitions?.length
        ? "dispatch"
        : "creative",
    ...(contextPolicy ? { contextPolicy } : {}),
    rawUserMessageContent: () => buildRawUserMessage(input).content,
    // Writing runs refresh navigation and AGENTS.md in the system prompt.
    userMessageContent: (firstTurn) =>
      firstTurn ||
      (input.agentProfile && shortWorkspace) ||
      (input.scriptAgentProfile && scriptWorkspace)
        ? buildRuntimeUserMessageContent(input)
        : longAgentRefreshesDesignContextOnLaterTurns(
              input.longAgentProfile?.id
            ) && input.workspaceContext?.longWorkspace
          ? buildLongFollowUpTurnUserMessageContent(input)
          : buildFollowUpRawUserMessageContent(input)
  };
}
