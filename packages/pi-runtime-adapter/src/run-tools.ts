import { scopedWritingTools } from "./writing-context-tools";
import { hasUserStyleExemplarOverride } from "./writer-style-exemplar";
import {
  applyWritingContextPolicy,
  writingContextRole,
  isNovelWritingContext
} from "./writing-context-policy";
import { proseVoiceQuery } from "./writing-context-policy";
import { shouldRunLocalPolish } from "./anti-ai-mode";
import { createRuntimeLocalPolishRunner } from "./prose-local-polish-runner";
import { createWritingReader } from "./short-agent-tools/core-reader";
import { settleWritingMutations } from "./short-agent-tools/settlement";
import type { AgentWriteApprovalResponse } from "@maomaoxiezuo/contracts";
import { buildScriptAdaptationTools } from "./script-adaptation-tools";
import type {
  AgentMessage,
  AgentTool,
  ThinkingLevel as PiThinkingLevel
} from "@earendil-works/pi-agent-core";
import type { AgentRunInput, AgentUserInputRequester } from "./runtime-types";
import type { BuildSpawnSubagentToolInput } from "./subagent-types";
import type { PortableToolSchemaProfile } from "./portable-tool-schema";
import { isCloudSkillId } from "@maomaoxiezuo/contracts";
import { buildAttachedSkillTool } from "./resolve-attached-skill";
import { createLibraryManagementRuntime } from "./library-management-runtime";
import { createMaterialQueryRunner } from "./material-query-runtime";
import { buildDomainLibraryAgentTools } from "./library-agent-tools/domain-tools";
import { continuityGuideTarget } from "./drafting-context-prefetch";
import {
  buildLongWorkspaceTools,
  createLongWorkspaceToolSharedState
} from "./long-agent-tools";
import {
  buildScriptWorkspaceTools,
  buildShortWorkspaceTools,
  createScriptWorkspaceToolSharedState,
  createShortWorkspaceToolSharedState
} from "./short-agent-tools";
import { buildSubagentAuthoringTools } from "./subagent-authoring-tools";
import { projectWritingSkills } from "./workspace-skill-references";
import { buildCloudWebSearchTools } from "./maomao-web-search-tool";
import { buildScriptAdaptationHandoffTools } from "./script-adaptation-handoff-tool";
import { buildReadFusionSourceBlockTool } from "./book-plot-fusion-source-tool";
export interface BuildRunToolsOptions extends Pick<
  BuildSpawnSubagentToolInput,
  | "model"
  | "streamFn"
  | "parentRuntime"
  | "parentSignal"
  | "toolExecutionHooks"
  | "retryPolicy"
  | "timeoutMs"
> {
  parentRuntime: NonNullable<BuildSpawnSubagentToolInput["parentRuntime"]>;
  toolExecutionHooks: NonNullable<
    BuildSpawnSubagentToolInput["toolExecutionHooks"]
  >;
  thinkingLevel: PiThinkingLevel;
  requestUserInput: AgentUserInputRequester;
  getParentMessages: () => readonly AgentMessage[];
  portableToolSchemaProfile: PortableToolSchemaProfile;
  subagentTimeoutMs?: number;
  onContextCompacted?: (
    listener: (removedToolCallIds?: readonly string[]) => void
  ) => void;
  onWriteApprovalSettled?: (
    listener: (
      toolCallIds: string[],
      response?: AgentWriteApprovalResponse
    ) => void
  ) => void;
}
export function buildRunTools(
  input: AgentRunInput,
  options: BuildRunToolsOptions
): AgentTool[] {
  input = projectWritingSkills(applyWritingContextPolicy(input));
  const attachedSkills = input.workspaceContext?.attachedSkills;
  const { requestUserInput, onContextCompacted } = options;
  const {
    shortWorkspace,
    scriptWorkspace,
    longWorkspace,
    libraryWorkspace,
    subagentAuthoring
  } = input.workspaceContext ?? {};
  const localPolish = shouldRunLocalPolish(input.antiAiMode)
    ? {
        localPolishRunner: createRuntimeLocalPolishRunner({
          ...options,
          parentSessionId: input.sessionId
        })
      }
    : {};
  // Team configurations stay available to the management UI. A creation-space
  // run never builds member-dispatch tools, even for a stale direct caller.
  const writingToolSharedState =
    scriptWorkspace && input.scriptAgentProfile
      ? createScriptWorkspaceToolSharedState(scriptWorkspace)
      : shortWorkspace && input.agentProfile
        ? createShortWorkspaceToolSharedState(shortWorkspace)
        : undefined;
  const longToolSharedState =
    longWorkspace && input.longAgentProfile
      ? createLongWorkspaceToolSharedState()
      : undefined;
  if (longToolSharedState)
    options.onWriteApprovalSettled?.(() =>
      longToolSharedState.proposalOverlay.clear()
    );
  if (writingToolSharedState)
    options.onWriteApprovalSettled?.((ids, response) =>
      settleWritingMutations(writingToolSharedState, ids, response)
    );
  const buildWritingTools = (): AgentTool[] => {
    if (scriptWorkspace && input.scriptAgentProfile) {
      return buildScriptWorkspaceTools({
        promptLocale: input.promptLocale,
        ...(input.bookPlotFusionRun
          ? {
              fusionSourceNodeIds:
                input.bookPlotFusionRun.linkNodeIds ??
                input.bookPlotFusionRun.activeNodeIds
            }
          : {}),
        writingReader: createWritingReader(input, scriptWorkspace.id, "script"),
        workspace: scriptWorkspace,
        ...(input.antiAiMode ? { antiAiMode: input.antiAiMode } : {}),
        proseAgentsMd: scriptWorkspace.agentsMd,
        profile: input.scriptAgentProfile,
        writeApprovalMode: input.writeApprovalMode ?? "request-approval",
        attachedSkills,
        attachedMaterials: input.workspaceContext?.attachedMaterials,
        queryMaterials: createMaterialQueryRunner(input),
        requestUserInput,
        ...(onContextCompacted ? { onContextCompacted } : {}),
        ...(writingToolSharedState
          ? { sharedState: writingToolSharedState }
          : {})
      });
    }
    return shortWorkspace && input.agentProfile
      ? buildShortWorkspaceTools({
          ...localPolish,
          promptLocale: input.promptLocale,
          ...(input.bookPlotFusionRun
            ? {
                fusionSourceNodeIds:
                  input.bookPlotFusionRun.linkNodeIds ??
                  input.bookPlotFusionRun.activeNodeIds
              }
            : {}),
          writingReader: createWritingReader(input, shortWorkspace.id, "short"),
          workspace: shortWorkspace,
          ...(input.antiAiMode ? { antiAiMode: input.antiAiMode } : {}),
          proseAgentsMd: shortWorkspace.agentsMd,
          profile: input.agentProfile,
          writeApprovalMode: input.writeApprovalMode ?? "request-approval",
          attachedSkills,
          attachedMaterials: input.workspaceContext?.attachedMaterials,
          queryMaterials: createMaterialQueryRunner(input),
          requestUserInput,
          ...(onContextCompacted ? { onContextCompacted } : {}),
          ...(writingToolSharedState
            ? { sharedState: writingToolSharedState }
            : {})
        })
      : [];
  };
  const buildLongTools = (): AgentTool[] =>
    longWorkspace && input.longAgentProfile
      ? buildLongWorkspaceTools({
          ...localPolish,
          promptLocale: input.promptLocale,
          workspace: longWorkspace,
          continuityTargetId: continuityGuideTarget(input)?.data,
          ...(input.bookPlotFusionRun
            ? { bookPlotFusionRun: input.bookPlotFusionRun }
            : {}),
          conversationRole: input.conversationRole,
          reviewOnlyContext: writingContextRole(input) === "review",
          ...(input.antiAiMode ? { antiAiMode: input.antiAiMode } : {}),
          profile: input.longAgentProfile,
          sessionId: input.sessionId,
          runId: input.runId,
          writeApprovalMode: input.writeApprovalMode ?? "request-approval",
          attachedSkills,
          attachedMaterials: input.workspaceContext?.attachedMaterials,
          queryMaterials: createMaterialQueryRunner(input),
          ...(input.longCommandExecutor
            ? { executor: input.longCommandExecutor }
            : {}),
          ...(input.rewriteSourceBlockExecutor
            ? { rewriteSourceBlockExecutor: input.rewriteSourceBlockExecutor }
            : {}),
          requestUserInput,
          ...(onContextCompacted ? { onContextCompacted } : {}),
          ...(longToolSharedState ? { sharedState: longToolSharedState } : {})
        })
      : [];
  const webSearchTools = buildCloudWebSearchTools(input, {
    ...((options.parentSignal ?? input.signal)
      ? { signal: options.parentSignal ?? input.signal }
      : {})
  });
  const cloudSkills = (attachedSkills ?? []).filter((skill) =>
    isCloudSkillId(skill.id)
  );
  const management = createLibraryManagementRuntime(input);
  options.onWriteApprovalSettled?.(() => management.reset?.());
  let tools: AgentTool[] = subagentAuthoring
    ? buildSubagentAuthoringTools(subagentAuthoring)
    : libraryWorkspace && input.libraryAgentProfile
      ? buildDomainLibraryAgentTools(
          {
            workspace: libraryWorkspace,
            profile: input.libraryAgentProfile,
            writeApprovalMode: input.writeApprovalMode ?? "request-approval",
            attachedSkills
          },
          input
        )
      : longWorkspace && input.longAgentProfile
        ? buildLongTools()
        : (scriptWorkspace && input.scriptAgentProfile) ||
            (shortWorkspace && input.agentProfile)
          ? buildWritingTools()
          : cloudSkills.length
            ? [buildAttachedSkillTool(cloudSkills)]
            : [];
  if (
    (scriptWorkspace && input.scriptAgentProfile) ||
    (shortWorkspace && input.agentProfile) ||
    (longWorkspace && input.longAgentProfile)
  ) {
    tools = [...tools, ...management.tools];
  }
  const fusionReadTool = buildReadFusionSourceBlockTool(input);
  const result = [
    ...tools,
    ...(fusionReadTool ? [fusionReadTool] : []),
    ...buildScriptAdaptationTools(input),
    ...buildScriptAdaptationHandoffTools(input),
    ...webSearchTools
  ];
  const permitted =
    longWorkspace && input.conversationRole === "review"
      ? result.filter((tool) =>
          [
            "list",
            "read",
            "search",
            "load_skill",
            "query_linked_material_entries",
            "ask_user_question",
            "read_fusion_source_block",
            "web_search"
          ].includes(tool.name)
        )
      : result;
  return isNovelWritingContext(input)
    ? scopedWritingTools(
        permitted,
        writingContextRole(input),
        hasUserStyleExemplarOverride(input),
        proseVoiceQuery(input)
      )
    : permitted;
}
