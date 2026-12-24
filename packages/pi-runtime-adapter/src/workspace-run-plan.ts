import {
  applyWritingContextPolicy,
  isNovelWritingContext,
  writingContextRole
} from "./writing-context-policy";
import {
  continuityGuidePreparation,
  draftingContextPreparation
} from "./drafting-context-prefetch";
import {
  draftingBookFacts,
  requiredStyleAnchorPreparation
} from "./required-style-anchor";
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
import { resolvePortableToolSchemaProfile } from "./portable-tool-schema";
import {
  buildLongRuntimeToolBoundary,
  buildLongConversationRoleRules
} from "./prompts-long";
import {
  buildEffectiveSystemPrompt,
  buildFollowUpRawUserMessageContent,
  buildLongFollowUpTurnUserMessageContent,
  buildRawUserMessage,
  buildRuntimeUserMessageContent,
  longAgentRefreshesDesignContextOnLaterTurns
} from "./prompts";
import { requiredChapterWrite } from "./required-chapter-write";
import { buildRunTools } from "./run-tools";
import type { AgentRunInput } from "./runtime-types";
import type { AgentToolExecutionHooks } from "./subagent-runtime";
import { workspaceContextPolicy } from "./workspace-context-policy";
import {
  fusionCacheTarget,
  fusionSystemRules,
  fusionUserMessage,
  protectFusionPrefix
} from "./book-plot-fusion-runtime";
import {
  isPlanningHandbook,
  isTeamOrchestrationSkill,
  selectedSkillPreparation
} from "./workspace-selected-skills";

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
  requestedInput: AgentRunInput,
  options: WorkspaceRunPlanOptions
): AgentRunPlan {
  const {
    subagentDefinitions: _definitions,
    subagentRuntimeConfigs: _memberModels,
    parallelSubagents: _parallelSubagents,
    teamDispatchOnly: _teamDispatchOnly,
    teamManagement: _teamManagement,
    teamOutputSettings: _teamOutputSettings,
    ...unscopedInput
  } = requestedInput;
  const input = applyWritingContextPolicy(unscopedInput);
  const promptInput = draftingBookFacts(input);
  const continuity = continuityGuidePreparation(input);
  const skills = input.workspaceContext?.attachedSkills;
  const drafting =
    isNovelWritingContext(input) && writingContextRole(input) === "drafting";
  const visibleSkills = skills?.filter(
    (skill) =>
      !isTeamOrchestrationSkill(skill) &&
      !(drafting && isPlanningHandbook(skill))
  );
  const displayInput =
    visibleSkills && visibleSkills.length !== skills?.length
      ? {
          ...promptInput,
          workspaceContext: {
            ...promptInput.workspaceContext,
            attachedSkills: visibleSkills
          }
        }
      : promptInput;
  const shortWorkspace = input.workspaceContext?.shortWorkspace;
  const scriptWorkspace = input.workspaceContext?.scriptWorkspace;
  const contextPolicy = protectFusionPrefix(
    workspaceContextPolicy(displayInput),
    input
  );
  const portableToolSchemaProfile = resolvePortableToolSchemaProfile(
    input.workspaceContext
  );
  return {
    target: { ...input, ...fusionCacheTarget(input) },
    eventSource: input,
    absoluteTimeoutMs: 10 * 60_000,
    absoluteTimeoutScope: "preparation",
    abortGraceMs: 5_000,
    agentKey:
      conversationAgentKey(input) +
      (continuity ? ":saved-continuity" : "") +
      (isNovelWritingContext(input)
        ? `:context:${writingContextRole(input)}:channel:${input.conversationRole ?? "auto"}:real-style-anchor-v4`
        : ""),
    portableToolSchemaProfile,
    // Long writes are proposals even in automatic mode. Wait for the client's
    // settlement so the next turn cannot mistake the overlay for saved files.
    pausesForWriteApproval:
      Boolean(input.workspaceContext?.longWorkspace) ||
      input.writeApprovalMode !== "auto-approve",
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
      const requiredDelivery = requiredChapterWrite(input, context);
      const skillPreparation = selectedSkillPreparation(
        input,
        tools,
        context.runtime
      );
      const stylePreparation = continuity
        ? undefined
        : requiredStyleAnchorPreparation(input);
      const draftingPreparation =
        continuity ??
        draftingContextPreparation(input, input.prompt, {
          requireTarget: true,
          skipStyle: true
        });
      return {
        ...(requiredDelivery ? { requiredDelivery } : {}),
        ...(skillPreparation || stylePreparation || requiredDelivery
          ? {
              prepareInstructions: async (preparation) => {
                if (
                  requiredDelivery &&
                  (!input.longCommandExecutor ||
                    !["read", "edit"].every((name) =>
                      tools.some((tool) => tool.name === name)
                    ))
                ) {
                  throw new Error(
                    "当前工作区未加载章节读写工具，未写入。请重新打开作品后重试。"
                  );
                }
                const style = stylePreparation
                  ? await stylePreparation(preparation)
                  : "";
                const skills = skillPreparation
                  ? await skillPreparation(preparation)
                  : "";
                return [skills, style].filter(Boolean).join("\n\n");
              }
            }
          : {}),
        ...(draftingPreparation
          ? { prepareTurnContext: draftingPreparation }
          : {}),
        systemPrompt: [
          buildEffectiveSystemPrompt(
            options.basePrompt,
            displayInput,
            tools.map((tool) => tool.name)
          ),
          libraryManagementParentPrompt(input),
          adaptationSourceRequirements(displayInput, {
            singleAgentFirst: true
          }),
          ...(fusionSystemRules(input) ? [fusionSystemRules(input)] : []),
          input.workspaceContext?.longWorkspace
            ? "【长篇改编流程】原长篇保留原文和拆书成果。用户明确要求改编、开写剧本或进入关联剧本时，主智能体调用 open_adaptation_workspace，客户端在本回合结束后创建或打开原书下面的关联剧本，承接当前规划和已有成果；随后在剧本里继续对话。不要仅在原书会话输出剧本后就声称已经保存，也不要要求作者自己找菜单或复制成稿。仅讨论方案或续写小说时保留当前原书。素材库不是前置条件，禁止覆盖原著存剧本。若作者要求进入后等待，不自动写正文。"
            : "",
          input.longAgentProfile ? longScreenplayRequirements(input) : "",
          input.workspaceContext?.longWorkspace
            ? buildLongConversationRoleRules(input.conversationRole)
            : "",
          input.longAgentProfile && input.workspaceContext?.longWorkspace
            ? buildLongRuntimeToolBoundary(tools, input.promptLocale)
            : "",
          shortWorkspace ||
          scriptWorkspace ||
          input.workspaceContext?.longWorkspace
            ? input.promptLocale === "en-US"
              ? "[Workspace writing boundary] Complete the writing, revision and alignment yourself. Locate the target in the current directory, chapter card or continuity summary. Read the affected text and only the neighboring evidence needed for this task. Use a proposal for manuscript changes. For whole-book review, agree on a batch scope with the author and work from summaries between batches."
              : "【创作工作区运行边界】由你直接完成写稿、修改和对齐。先从当前目录、章卡或连续性摘要定位，再精读受影响正文和本轮所需的相邻证据。修改文稿使用提案。涉及全书的工作先向作者确认分批范围，批次之间沿用摘要。"
            : ""
        ]
          .filter(Boolean)
          .join("\n\n"),
        tools
      };
    },
    fastToolContinuation: "creative",
    ...(contextPolicy ? { contextPolicy } : {}),
    rawUserMessageContent: () => buildRawUserMessage(input).content,
    // Writing runs refresh navigation and AGENTS.md in the system prompt.
    userMessageContent: (firstTurn) => {
      const content =
        firstTurn ||
        (input.agentProfile && shortWorkspace) ||
        (input.scriptAgentProfile && scriptWorkspace)
          ? buildRuntimeUserMessageContent(displayInput)
          : longAgentRefreshesDesignContextOnLaterTurns(
                input.longAgentProfile?.id
              ) && input.workspaceContext?.longWorkspace
            ? buildLongFollowUpTurnUserMessageContent(displayInput)
            : buildFollowUpRawUserMessageContent(input);
      return fusionUserMessage(input, content);
    }
  };
}
