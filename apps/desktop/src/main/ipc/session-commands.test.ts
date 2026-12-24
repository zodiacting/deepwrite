import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  CommandEnvelopeSchema,
  DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES,
  createDefaultGeneralSettings,
  createDefaultBookPlotFusionState,
  BookPlotFusionStateSchema,
  createEnvelope,
  type CommandEnvelope,
  type PlotFusionBlock
} from "@maomaoxiezuo/contracts";
import { shortWorkspaceRuntimeFixture } from "../../../../../packages/contracts/src/index.test-support";
import type { IpcCommandContext } from "./command-types";
import { handleSessionCommands } from "./session-commands";

const emptyTeamCatalog = {
  teams: [],
  enabledTeamIds: {},
  builtinSubagents: {
    skill: { enabled: false, description: "" },
    material: { enabled: false, description: "" },
    team: { enabled: false, description: "" }
  }
};

it("accepts a legacy dispatch-only prompt as a run with Main-resolved settings", async () => {
  const sessionId = "session_missing_team";
  const shortWorkspace = shortWorkspaceRuntimeFixture();
  const agentProfile = {
    ...DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES[0]!,
    systemPrompt: "Main-configured writing instructions for this test."
  };
  const runtimeConfig = {
    id: "writer",
    label: "Writer",
    provider: "openai",
    modelId: "writer-model",
    api: "openai-responses" as const,
    baseUrl: "https://api.example.test/v1",
    apiKey: "dw_sk_test_only_invalid",
    reasoning: true,
    defaultThinkingLevel: "medium" as const,
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.1, 0.7, 1]
  };
  const command = CommandEnvelopeSchema.parse(
    createEnvelope(
      "session.prompt",
      {
        sessionId,
        message: "Delegate the draft",
        modelId: runtimeConfig.id,
        writeApprovalMode: "request-approval",
        agentTeamMode: "team",
        teamDispatchOnly: true,
        workspaceContext: { shortWorkspace }
      },
      { id: "command_missing_team", context: { sessionId } }
    )
  );
  const activeRuns = new Map();
  const resolveModel = vi.fn(async () => runtimeConfig);
  const resolveForWorkspace = vi.fn(async () => agentProfile);
  const resolveTeam = vi.fn(async () => []);
  const fusionBlock: PlotFusionBlock = {
    blockId: "block_session_fusion",
    sourceRef: {
      kind: "paste",
      pasteId: "paste_session_fusion",
      title: "参考事件",
      chapterLabel: "第一节",
      text: "风暴中夺取信物"
    },
    title: "风暴夺信",
    summary: "主角冒险夺取信物",
    charCount: 8,
    estimatedTokens: 8
  };
  const fusionState = BookPlotFusionStateSchema.parse({
    ...createDefaultBookPlotFusionState("2026-12-22T00:00:00.000Z"),
    blocks: { [fusionBlock.blockId]: fusionBlock },
    tree: [
      {
        nodeId: "node_session_fusion",
        blockId: fusionBlock.blockId,
        parentId: null,
        order: 0,
        relation: "sequence",
        enabled: true,
        rawTextOverride: "inherit",
        styleAnchor: false,
        instruction: "",
        targetLinks: []
      }
    ]
  });
  const runId = "run_single_writer";
  const requestCommand = vi.fn(
    async (target: string, cmd: CommandEnvelope) => ({
      status: "accepted" as const,
      requestId: cmd.id,
      payload:
        target === "core" && cmd.type === "bookPlotFusion.getState"
          ? fusionState
          : target === "core"
            ? { status: "ok", entries: [], total: 0, notices: [] }
            : {
                runId,
                sessionId,
                acceptedAt: "2026-10-17T00:00:00.000Z",
                runtime: {
                  mode: "provider",
                  provider: runtimeConfig.provider,
                  model: runtimeConfig.modelId
                }
              }
    })
  );
  const ctx = {
    activeRuns,
    terminalRuns: new Set(),
    pendingUsageContexts: new Map(),
    supervisor: { requestCommand },
    requireModelConfigStore: () => ({ resolve: resolveModel }),
    requireWorkspaceAgentConfigStore: () => ({
      resolveForWorkspace
    }),
    requireAgentTeamConfigStore: () => ({
      cloudOnly: true,
      resolve: resolveTeam,
      list: async () => emptyTeamCatalog
    }),
    requireGeneralSettingsStore: () => ({
      list: async () => ({ settings: createDefaultGeneralSettings() })
    }),
    previewBookPlotFusionBlock: async (block: PlotFusionBlock) => {
      if (block.sourceRef.kind !== "paste")
        throw new Error("Unexpected test source kind");
      return {
        block,
        text: block.sourceRef.text,
        contentHash: createHash("sha256")
          .update(block.sourceRef.text, "utf8")
          .digest("hex")
      };
    }
  } as unknown as IpcCommandContext;

  await expect(handleSessionCommands(ctx, command)).resolves.toMatchObject({
    status: "accepted",
    requestId: command.id,
    payload: { runId, sessionId }
  });
  expect(resolveModel).toHaveBeenCalledExactlyOnceWith(runtimeConfig.id);
  expect(resolveForWorkspace).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: shortWorkspace.id }),
    "short"
  );
  expect(resolveTeam).not.toHaveBeenCalled();
  const agentCalls = requestCommand.mock.calls.filter(
    ([target]) => target === "agent"
  );
  expect(agentCalls).toHaveLength(1);
  const agentCommand = agentCalls[0]![1];
  expect(agentCommand).toMatchObject({
    type: "agent.prompt",
    payload: {
      message: "Delegate the draft",
      agentProfile,
      runtimeConfig,
      writeApprovalMode: "request-approval"
    }
  });
  expect(agentCommand.payload).not.toHaveProperty("agentTeamMode");
  expect(agentCommand.payload).not.toHaveProperty("teamDispatchOnly");
  expect(agentCommand.payload).not.toHaveProperty("subagentDefinitions");
  expect(agentCommand.payload).not.toHaveProperty("subagentRuntimeConfigs");
  expect(agentCommand.payload).not.toHaveProperty("parallelSubagents");
  const fusionRunPayload =
    "bookPlotFusionRun" in agentCommand.payload
      ? agentCommand.payload.bookPlotFusionRun
      : undefined;
  expect(fusionRunPayload).toMatchObject({
    book: { projectType: "short", projectId: shortWorkspace.id },
    corpusMode: "base",
    corpusMessage: expect.stringContaining("风暴中夺取信物")
  });
  expect(activeRuns.get(runId)).toMatchObject({ sessionId, accepted: true });
});

describe("session user-input commands", () => {
  it("forwards an answer to the authoritative Agent even when Main's run mirror lags", async () => {
    const payload = {
      sessionId: "session_waiting",
      runId: "run_waiting",
      requestId: "request_scope",
      answers: [{ id: "scope", selectedOptionIds: ["all_with_overview"] }]
    };
    const command = CommandEnvelopeSchema.parse(
      createEnvelope("session.user_input_response", payload, {
        id: "command_user_input",
        context: {
          correlationId: "command_user_input",
          sessionId: payload.sessionId,
          runId: payload.runId
        }
      })
    );
    const requestCommand = vi.fn(async () => ({
      status: "accepted" as const,
      requestId: command.id,
      payload: {
        sessionId: payload.sessionId,
        runId: payload.runId,
        requestId: payload.requestId,
        resolvedAt: "2026-08-22T04:08:00.000Z"
      }
    }));
    const ctx = {
      activeRuns: new Map(),
      supervisor: { requestCommand }
    } as unknown as IpcCommandContext;

    await expect(handleSessionCommands(ctx, command)).resolves.toMatchObject({
      status: "accepted",
      payload: {
        sessionId: payload.sessionId,
        runId: payload.runId,
        requestId: payload.requestId
      }
    });
    expect(requestCommand).toHaveBeenCalledWith(
      "agent",
      expect.objectContaining({
        type: "agent.user_input_response",
        payload
      }),
      10_000
    );
  });
});

describe("session prompt web search", () => {
  it("rejects workspace web search for a model without either search route", async () => {
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "session.prompt",
        {
          sessionId: "session_workspace_search",
          message: "查一下近期同类题材",
          modelId: "writer",
          webSearchEnabled: true
        },
        {
          id: "command_workspace_search",
          context: { sessionId: "session_workspace_search" }
        }
      )
    );
    const ctx = {
      pendingUsageContexts: new Map(),
      activeRuns: new Map(),
      requireModelConfigStore: () => ({
        resolve: vi.fn(async () => ({
          id: "writer",
          label: "Writer",
          provider: "openai",
          modelId: "writer-model",
          api: "openai-responses",
          baseUrl: "https://api.example.test/v1",
          reasoning: true,
          defaultThinkingLevel: "medium",
          thinkingLevelOptions: ["low", "high"],
          temperatureOptions: [0.1, 0.7, 1]
        }))
      })
    } as unknown as IpcCommandContext;

    await expect(handleSessionCommands(ctx, command)).resolves.toMatchObject({
      status: "rejected",
      error: {
        message: expect.stringMatching(/当前模型不支持联网搜索/u)
      }
    });
  });

  it("loads shared catalog and general settings once without resolving a configured team", async () => {
    const sessionId = "session_single_team_load";
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "session.prompt",
        {
          sessionId,
          message: "写第一章",
          agentTeamMode: "team",
          workspaceContext: {
            shortWorkspace: shortWorkspaceRuntimeFixture()
          }
        },
        {
          id: "command_single_team_load",
          context: { sessionId, correlationId: "corr_single_team_load" }
        }
      )
    );
    const listTeams = vi.fn(async () => emptyTeamCatalog);
    const resolveTeam = vi.fn(async () => [
      {
        id: "writer",
        name: "03 主笔",
        description: "写正文",
        systemPrompt: "写",
        enabled: true,
        agentMode: "pure-read" as const,
        modelMode: "inherit" as const
      }
    ]);
    const parallelSubagentsEnabled = vi.fn(async () => true);
    const listGeneralSettings = vi.fn(async () => ({
      settings: createDefaultGeneralSettings()
    }));
    const requestCommand = vi.fn(
      async (target: string, cmd: { id: string; type: string }) => {
        if (target === "core") {
          return {
            status: "accepted" as const,
            requestId: cmd.id,
            payload: {
              status: "ok" as const,
              entries: [],
              total: 0,
              notices: []
            }
          };
        }
        return {
          status: "accepted" as const,
          requestId: cmd.id,
          payload: {
            runId: "run_1",
            sessionId,
            acceptedAt: "2026-10-17T00:00:00.000Z",
            runtime: { mode: "local-faux", provider: "faux", model: "faux" }
          }
        };
      }
    );
    const ctx = {
      activeRuns: new Map(),
      terminalRuns: new Set(),
      pendingUsageContexts: new Map(),
      supervisor: { requestCommand },
      requireModelConfigStore: () => ({ resolve: async () => undefined }),
      requireWorkspaceAgentConfigStore: () => ({
        resolveForWorkspace: async () =>
          structuredClone(DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES[0]!)
      }),
      requireAgentTeamConfigStore: () => ({
        cloudOnly: true,
        list: listTeams,
        resolve: resolveTeam,
        parallelSubagentsEnabled
      }),
      requireGeneralSettingsStore: () => ({ list: listGeneralSettings })
    } as unknown as IpcCommandContext;

    const result = await handleSessionCommands(ctx, command);
    expect(result).toMatchObject({ status: "accepted" });
    expect(listTeams).toHaveBeenCalledTimes(1);
    expect(listGeneralSettings).toHaveBeenCalledTimes(1);
    expect(resolveTeam).not.toHaveBeenCalled();
    expect(parallelSubagentsEnabled).not.toHaveBeenCalled();
  });
});
