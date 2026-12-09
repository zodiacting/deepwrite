import {
  applyWritingContextPolicy,
  type WritingContextRole
} from "./writing-context-policy";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
  type Context,
  type Model
} from "@earendil-works/pi-ai";
import { DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES } from "@maomaoxiezuo/contracts";
import { buildRunTools } from "./run-tools";
import type { AgentRunInput } from "./runtime-types";
import { shortProfile, shortWorkspace } from "./short-agent-tools.test-support";
import { inspectTranscript } from "./transcript.test-support";
import type { BuildRunToolsOptions } from "./run-tools";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { buildSpawnSubagentTool } from "./subagent-runtime";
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
import { createWritingReader } from "./short-agent-tools/core-reader";
import { createMaterialQueryRunner } from "./material-query-runtime";
import { buildSubagentMaterialContext } from "./prompts-material";
import {
  selectedSkillMethods,
  selectedSkillMethodsForChild
} from "./workspace-selected-skills";
import { draftingContextPreparation } from "./drafting-context-prefetch";
import { createTeamDispatchResultStore } from "./team-dispatch-guard";
import { workspaceContextPolicy } from "./workspace-context-policy";
import { writingSubagentContext } from "./writing-subagent-context";
import { longSubagentContext } from "./long-subagent-requirements";
import { buildScriptAdaptationTools } from "./script-adaptation-tools";
import { buildProviderRuntime, toPiThinkingLevel } from "./provider-runtime";

const model: Model<"openai-completions"> = {
  id: "handoff-test-model",
  name: "Handoff Test",
  provider: "handoff-test",
  api: "openai-completions",
  baseUrl: "https://provider.example.test/v1",
  reasoning: false,
  input: ["text"],
  contextWindow: 128_000,
  maxTokens: 4_000,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
};

export function writingInput(
  type: "short" | "script",
  stage: "character_design" | "plot_design" | "draft" = "draft"
): AgentRunInput {
  const workspace = shortWorkspace(stage, { characterList: true });
  return {
    sessionId: "handoff-session",
    runId: "handoff-run",
    prompt: "先创建对象，再读取对象。",
    writeApprovalMode: "auto-approve",
    ...(type === "script"
      ? {
          scriptAgentProfile: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!,
          workspaceContext: {
            scriptWorkspace: { ...workspace, activeAgentId: "script" }
          }
        }
      : {
          agentProfile: shortProfile(),
          workspaceContext: { shortWorkspace: workspace }
        }),
    subagentDefinitions: ["creator", "reader"].map((id) => ({
      id,
      name: id,
      description: "交接测试",
      systemPrompt: "完成指定任务。",
      enabled: true,
      modelMode: "inherit" as const,
      agentMode: "standard" as const
    }))
  };
}

/**
 * Workspace runs deliberately have no dispatch tool. Subagent behavior tests
 * assemble the lower-level tool explicitly and share the run's workspace state.
 */
export function buildWorkspaceSubagentTestTools(
  input: AgentRunInput,
  options: BuildRunToolsOptions
): { parentTools: AgentTool[]; tools: AgentTool[]; spawnTool?: AgentTool } {
  const parentTools = buildRunTools(input, options);
  const workspace = input.workspaceContext;
  const short = workspace?.shortWorkspace;
  const script = workspace?.scriptWorkspace;
  const long = workspace?.longWorkspace;
  const writingState =
    script && input.scriptAgentProfile
      ? createScriptWorkspaceToolSharedState(script)
      : short && input.agentProfile
        ? createShortWorkspaceToolSharedState(short)
        : undefined;
  const longState =
    long && input.longAgentProfile
      ? createLongWorkspaceToolSharedState()
      : undefined;
  const webTools = parentTools.filter(
    ({ name }) => name === "web_search" || name === "web_fetch"
  );
  const resultStore = createTeamDispatchResultStore(input);
  const resultReader = resultStore?.tool(input.promptLocale);
  const buildWorkspaceTools = (
    onContextCompacted: BuildRunToolsOptions["onContextCompacted"],
    includeAskUserQuestion: boolean,
    role?: WritingContextRole
  ): AgentTool[] => {
    const scoped = applyWritingContextPolicy(input, role);
    const workspace = scoped.workspaceContext;
    const queryMaterials = createMaterialQueryRunner(scoped);
    const writingTools =
      script && input.scriptAgentProfile
        ? buildScriptWorkspaceTools({
            promptLocale: input.promptLocale,
            workspace: script,
            writingReader: createWritingReader(input, script.id, "script"),
            profile: input.scriptAgentProfile,
            writeApprovalMode: input.writeApprovalMode ?? "request-approval",
            attachedSkills: workspace?.attachedSkills,
            attachedMaterials: workspace?.attachedMaterials,
            queryMaterials,
            requestUserInput: options.requestUserInput,
            ...(onContextCompacted ? { onContextCompacted } : {}),
            ...(writingState ? { sharedState: writingState } : {})
          })
        : short && input.agentProfile
          ? buildShortWorkspaceTools({
              promptLocale: input.promptLocale,
              workspace: short,
              writingReader: createWritingReader(input, short.id, "short"),
              profile: input.agentProfile,
              writeApprovalMode: input.writeApprovalMode ?? "request-approval",
              attachedSkills: workspace?.attachedSkills,
              attachedMaterials: workspace?.attachedMaterials,
              queryMaterials,
              requestUserInput: options.requestUserInput,
              ...(onContextCompacted ? { onContextCompacted } : {}),
              ...(writingState ? { sharedState: writingState } : {})
            })
          : [];
    const longTools =
      long && input.longAgentProfile
        ? buildLongWorkspaceTools({
            promptLocale: input.promptLocale,
            workspace: long,
            profile: input.longAgentProfile,
            sessionId: input.sessionId,
            runId: input.runId,
            writeApprovalMode: input.writeApprovalMode ?? "request-approval",
            attachedSkills: workspace?.attachedSkills,
            attachedMaterials: workspace?.attachedMaterials,
            queryMaterials,
            ...(input.longCommandExecutor
              ? { executor: input.longCommandExecutor }
              : {}),
            requestUserInput: options.requestUserInput,
            includeAskUserQuestion,
            ...(onContextCompacted ? { onContextCompacted } : {}),
            ...(longState ? { sharedState: longState } : {})
          })
        : [];
    return [
      ...writingTools,
      ...longTools,
      ...webTools,
      ...(resultReader ? [resultReader] : []),
      ...buildScriptAdaptationTools(input)
    ];
  };
  const contextPolicy = workspaceContextPolicy(input);
  const childContextPolicy = contextPolicy && {
    settings: contextPolicy.settings,
    task: contextPolicy.task,
    toolCompactors: contextPolicy.toolCompactors,
    ...(contextPolicy.rehydrate ? { rehydrate: contextPolicy.rehydrate } : {})
  };
  const draftCache = new Map<string, Promise<string>>();
  const draftingContext = (
    taskHint?: string,
    role?: WritingContextRole
  ): Promise<string> => {
    const key = `${role ?? "auto"}:${taskHint ?? "__default__"}`;
    let pending = draftCache.get(key);
    if (!pending) {
      const prepare = draftingContextPreparation(
        input,
        taskHint,
        role ? { role } : {}
      );
      pending = prepare
        ? prepare({
            signal:
              options.parentSignal ??
              input.signal ??
              new AbortController().signal,
            emit: () => {}
          }).catch(() => "")
        : Promise.resolve("");
      draftCache.set(key, pending);
    }
    return pending;
  };
  const childContext =
    script || short
      ? writingSubagentContext(input, writingState)
      : long
        ? longSubagentContext(input, longState)
        : {};
  const spawn = buildSpawnSubagentTool({
    writingWorkspaceType: script ? "script" : long ? "long" : "short",
    ...(resultStore ? { resultStore } : {}),
    teamDispatchOnly: input.teamDispatchOnly === true,
    promptLocale: input.promptLocale,
    ...(input.teamOutputSettings
      ? { teamOutputSettings: input.teamOutputSettings }
      : {}),
    parentSessionId: input.sessionId,
    ...(options.parentSignal ? { parentSignal: options.parentSignal } : {}),
    parentRuntime: options.parentRuntime,
    ...(input.runtimeConfig
      ? { parentRuntimeConfig: input.runtimeConfig }
      : {}),
    ...(input.compactionRuntimeConfig
      ? { compactionRuntimeConfig: input.compactionRuntimeConfig }
      : {}),
    model: options.model,
    thinkingLevel: options.thinkingLevel,
    streamFn: options.streamFn,
    requestUserInput: options.requestUserInput,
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
    buildCustomModelRuntime: (config, settings) => {
      const level =
        settings?.thinkingLevel ?? config.defaultThinkingLevel ?? "medium";
      const temperature =
        level === "off"
          ? (settings?.temperature ?? config.temperatureOptions[1])
          : undefined;
      const runtime = buildProviderRuntime(config, temperature, level, {
        portableToolSchemaProfile: options.portableToolSchemaProfile
      });
      return {
        model: runtime.model,
        streamFn: runtime.streamFn,
        thinkingLevel: toPiThinkingLevel(level)
      };
    },
    buildChildTools: (listener, role) =>
      buildWorkspaceTools(listener, false, role),
    ...childContext,
    toolExecutionHooks: options.toolExecutionHooks,
    ...(options.retryPolicy ? { retryPolicy: options.retryPolicy } : {}),
    ...(options.subagentTimeoutMs === undefined
      ? {}
      : { timeoutMs: options.subagentTimeoutMs }),
    ...(input.parallelSubagents === true && input.subagentDefinitions?.length
      ? { parallel: true }
      : {})
  });
  return {
    parentTools,
    tools: [
      ...buildWorkspaceTools(options.onContextCompacted, true),
      ...(spawn ? [spawn] : [])
    ],
    ...(spawn ? { spawnTool: spawn } : {})
  };
}

export function handoffRuntime(
  input: AgentRunInput,
  reply: (context: Context, index: number) => AssistantMessage
) {
  const contexts: Context[] = [];
  const streamFn: StreamFn = (_model, transcript) => {
    const context = inspectTranscript(transcript);
    const message = reply(context, contexts.length);
    contexts.push(context);
    const stream = createAssistantMessageEventStream();
    stream.push({
      type: "done",
      reason: message.stopReason === "toolUse" ? "toolUse" : "stop",
      message
    });
    return stream;
  };
  const options: BuildRunToolsOptions = {
    model,
    streamFn,
    thinkingLevel: "off",
    parentRuntime: {
      provider: model.provider,
      model: model.id,
      mode: "provider"
    },
    // Auto-save runs confirm changes to the shared plot structure first.
    requestUserInput: async (request) => {
      if (request.source !== "plot_structure_change") {
        throw new Error("Unexpected user-input request in handoff test");
      }
      return {
        sessionId: input.sessionId,
        runId: input.runId,
        requestId: "plot-structure",
        answers: [
          { id: request.questions[0]!.id, selectedOptionIds: ["allow_once"] }
        ]
      };
    },
    getParentMessages: () => [],
    portableToolSchemaProfile: "writing-workspace",
    toolExecutionHooks: {},
    retryPolicy: { delaysMs: [] }
  };
  const tools = buildWorkspaceSubagentTestTools(input, options).tools;
  return { tools, contexts };
}

/** Extract ids from the model's own directory, never from a fixture oracle. */
export function directoryId(
  directory: string | undefined,
  title: string
): string {
  const line = directory?.split("\n").find((item) => item.includes(title));
  const suffix = line?.slice(line.indexOf(title) + title.length).trim();
  const match = /^[（(](?:kind=plot_stage[，,]\s*id=)?([^）)]+)[）)]/u.exec(
    suffix ?? ""
  );
  if (!match) throw new Error(`Directory does not contain ${title}`);
  return match[1]!;
}

export function lastToolText(context: Context): string {
  const message = [...context.messages]
    .reverse()
    .find((item) => item.role === "toolResult");
  if (message?.role !== "toolResult") throw new Error("Missing tool result");
  return message.content
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n");
}
