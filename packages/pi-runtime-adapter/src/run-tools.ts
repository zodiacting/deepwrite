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
import { createTeamManagementRuntime } from "./team-management-runtime";
import { createMaterialQueryRunner } from "./material-query-runtime";
import { buildDomainLibraryAgentTools } from "./library-agent-tools/domain-tools";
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
import { draftingContextPreparation } from "./drafting-context-prefetch";
import { buildSubagentMaterialContext } from "./prompts-material";
import {
  selectedSkillMethods,
  selectedSkillMethodsForChild
} from "./workspace-selected-skills";
import { buildSpawnSubagentTool } from "./subagent-runtime";
import { workspaceContextPolicy } from "./workspace-context-policy";
import { longSubagentContext } from "./long-subagent-requirements";
import { writingSubagentContext } from "./writing-subagent-context";
import { buildProviderRuntime, toPiThinkingLevel } from "./provider-runtime";
import { buildCloudWebSearchTools } from "./maomao-web-search-tool";
import { buildScriptAdaptationHandoffTools } from "./script-adaptation-handoff-tool";
import {
  createTeamDispatchResultStore,
  parentTeamDispatchTools,
  type TeamDispatchToolsInput
} from "./team-dispatch-guard";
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
  const {
    model,
    thinkingLevel: effectiveThinkingLevel,
    streamFn: spawnStreamFn,
    parentRuntime: runtime,
    requestUserInput,
    portableToolSchemaProfile
  } = options;
  const {
    shortWorkspace,
    scriptWorkspace,
    longWorkspace,
    libraryWorkspace,
    subagentAuthoring
  } = input.workspaceContext ?? {};
  const resultStore = createTeamDispatchResultStore(input);
  const parentDispatchTools = parentTeamDispatchTools(input, resultStore);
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
  const buildWritingTools = (
    onContextCompacted = options.onContextCompacted,
    dispatchTools?: TeamDispatchToolsInput
  ): AgentTool[] => {
    if (scriptWorkspace && input.scriptAgentProfile) {
      return buildScriptWorkspaceTools({
        ...dispatchTools,
        promptLocale: input.promptLocale,
        writingReader: createWritingReader(input, scriptWorkspace.id, "script"),
        workspace: scriptWorkspace,
        profile: input.scriptAgentProfile,
        writeApprovalMode: input.writeApprovalMode ?? "request-approval",
        attachedSkills: input.workspaceContext?.attachedSkills,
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
          ...dispatchTools,
          promptLocale: input.promptLocale,
          writingReader: createWritingReader(input, shortWorkspace.id, "short"),
          workspace: shortWorkspace,
          profile: input.agentProfile,
          writeApprovalMode: input.writeApprovalMode ?? "request-approval",
          attachedSkills: input.workspaceContext?.attachedSkills,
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
  const buildLongTools = (
    includeAskUserQuestion = true,
    onContextCompacted = options.onContextCompacted,
    dispatchTools?: TeamDispatchToolsInput
  ): AgentTool[] =>
    longWorkspace && input.longAgentProfile
      ? buildLongWorkspaceTools({
          ...dispatchTools,
          promptLocale: input.promptLocale,
          workspace: longWorkspace,
          profile: input.longAgentProfile,
          sessionId: input.sessionId,
          runId: input.runId,
          writeApprovalMode: input.writeApprovalMode ?? "request-approval",
          attachedSkills: input.workspaceContext?.attachedSkills,
          attachedMaterials: input.workspaceContext?.attachedMaterials,
          queryMaterials: createMaterialQueryRunner(input),
          ...(input.longCommandExecutor
            ? { executor: input.longCommandExecutor }
            : {}),
          requestUserInput,
          includeAskUserQuestion,
          ...(onContextCompacted ? { onContextCompacted } : {}),
          ...(longToolSharedState ? { sharedState: longToolSharedState } : {})
        })
      : [];
  const management = createLibraryManagementRuntime(input);
  options.onWriteApprovalSettled?.(() => management.reset?.());
  const teamManagement = createTeamManagementRuntime(input, requestUserInput);
  const webSearchTools = buildCloudWebSearchTools(input, {
    ...((options.parentSignal ?? input.signal)
      ? { signal: options.parentSignal ?? input.signal }
      : {})
  });
  const cloudSkills = (input.workspaceContext?.attachedSkills ?? []).filter(
    (skill) => isCloudSkillId(skill.id)
  );
  let tools: AgentTool[] = subagentAuthoring
    ? buildSubagentAuthoringTools(subagentAuthoring)
    : libraryWorkspace && input.libraryAgentProfile
      ? buildDomainLibraryAgentTools(
          {
            workspace: libraryWorkspace,
            profile: input.libraryAgentProfile,
            writeApprovalMode: input.writeApprovalMode ?? "request-approval",
            attachedSkills: input.workspaceContext?.attachedSkills
          },
          input
        )
      : longWorkspace && input.longAgentProfile
        ? buildLongTools(true, options.onContextCompacted, parentDispatchTools)
        : (scriptWorkspace && input.scriptAgentProfile) ||
            (shortWorkspace && input.agentProfile)
          ? buildWritingTools(options.onContextCompacted, parentDispatchTools)
          : cloudSkills.length
            ? [buildAttachedSkillTool(cloudSkills)]
            : [];
  if (
    ((scriptWorkspace && input.scriptAgentProfile) ||
      (shortWorkspace && input.agentProfile) ||
      (longWorkspace && input.longAgentProfile)) &&
    resultStore
  ) {
    tools = [...tools, ...management.tools, ...teamManagement.tools];
    const parentPolicy = workspaceContextPolicy(input);
    const childContextPolicy = parentPolicy && {
      settings: parentPolicy.settings,
      task: parentPolicy.task,
      toolCompactors: parentPolicy.toolCompactors,
      ...(parentPolicy.rehydrate ? { rehydrate: parentPolicy.rehydrate } : {})
    };
    const resultReader = resultStore.tool(input.promptLocale);
    tools.push(resultReader);
    const childDraftingCache = new Map<string, Promise<string>>();
    const draftingContext = (taskHint?: string) => {
      const chapterHint = taskHint?.match(
        /\bchapter_[A-Za-z0-9_-]{3,}\b/u
      )?.[0];
      const cacheKey = chapterHint ?? "__default__";
      let pending = childDraftingCache.get(cacheKey);
      if (!pending) {
        const prep = draftingContextPreparation(input, chapterHint);
        pending = prep
          ? prep({
              signal:
                options.parentSignal ??
                input.signal ??
                new AbortController().signal,
              emit: () => {}
            }).catch(() => "")
          : Promise.resolve("");
        childDraftingCache.set(cacheKey, pending);
      }
      return pending;
    };
    const spawnTool = buildSpawnSubagentTool({
      resultStore,
      teamDispatchOnly: input.teamDispatchOnly === true,
      promptLocale: input.promptLocale,
      ...(input.teamOutputSettings
        ? { teamOutputSettings: input.teamOutputSettings }
        : {}),
      parentSessionId: input.sessionId,
      ...((options.parentSignal ?? input.signal)
        ? { parentSignal: options.parentSignal ?? input.signal }
        : {}),
      parentRuntime: runtime,
      ...(input.runtimeConfig
        ? { parentRuntimeConfig: input.runtimeConfig }
        : {}),
      ...(input.compactionRuntimeConfig
        ? { compactionRuntimeConfig: input.compactionRuntimeConfig }
        : {}),
      model,
      thinkingLevel: effectiveThinkingLevel,
      streamFn: spawnStreamFn,
      requestUserInput,
      pausesForWriteApproval: input.writeApprovalMode !== "auto-approve",
      definitions: input.subagentDefinitions ?? [],
      getParentMessages: options.getParentMessages,
      ...(childContextPolicy ? { contextPolicy: childContextPolicy } : {}),
      materialContext: buildSubagentMaterialContext(input),
      skillContext: selectedSkillMethods(input),
      skillContextForChild: (definition, request) =>
        selectedSkillMethodsForChild(input, definition, request),
      draftingContext,
      ...(input.subagentRuntimeConfigs
        ? { subagentRuntimeConfigs: input.subagentRuntimeConfigs }
        : {}),
      buildCustomModelRuntime: (config, options) => {
        const childThinking =
          options?.thinkingLevel ?? config.defaultThinkingLevel ?? "medium";
        const childTemperature =
          childThinking === "off"
            ? (options?.temperature ?? config.temperatureOptions[1])
            : undefined;
        const childRuntime = buildProviderRuntime(
          config,
          childTemperature,
          childThinking,
          { portableToolSchemaProfile }
        );
        return {
          model: childRuntime.model,
          streamFn: childRuntime.streamFn,
          thinkingLevel: toPiThinkingLevel(childThinking)
        };
      },
      buildChildTools: (listener) => [
        ...(longWorkspace && input.longAgentProfile
          ? buildLongTools(false, listener)
          : buildWritingTools(listener)),
        ...webSearchTools,
        resultReader,
        ...buildScriptAdaptationTools(input)
      ],
      ...(scriptWorkspace || shortWorkspace
        ? writingSubagentContext(input, writingToolSharedState)
        : longWorkspace
          ? longSubagentContext(input, longToolSharedState)
          : {}),
      toolExecutionHooks: options.toolExecutionHooks,
      ...(options.retryPolicy ? { retryPolicy: options.retryPolicy } : {}),
      ...(options.subagentTimeoutMs === undefined
        ? {}
        : { timeoutMs: options.subagentTimeoutMs }),
      depth: 0,
      ...(input.parallelSubagents === true && input.subagentDefinitions?.length
        ? { parallel: true }
        : {})
    });
    if (spawnTool) tools = [...tools, spawnTool];
  }

  return [
    ...tools,
    ...buildScriptAdaptationTools(input),
    ...buildScriptAdaptationHandoffTools(input),
    ...webSearchTools
  ];
}
