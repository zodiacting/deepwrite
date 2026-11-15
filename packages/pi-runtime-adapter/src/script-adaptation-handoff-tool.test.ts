import { expect, it, vi } from "vitest";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { buildScriptAdaptationHandoffTools } from "./script-adaptation-handoff-tool";
import { buildRunTools } from "./run-tools";
import { buildSpawnSubagentTool } from "./subagent-runtime";
import { profile, workspace } from "./long-agent-tools.test-support";
import type { AgentRunInput, AgentRuntimeEvent } from "./runtime-types";
import { AgentUserInputBroker } from "./user-input-broker";
import { ConversationAgentCache } from "./kernel/run-agent";
import { AgentRunKernel } from "./kernel/run-kernel";

vi.mock("./subagent-runtime", async (original) => ({
  ...(await original<typeof import("./subagent-runtime")>()),
  buildSpawnSubagentTool: vi.fn()
}));

function input(): AgentRunInput {
  return {
    sessionId: "source-session",
    runId: "source-run",
    prompt: "先进入关联剧本，等我命令",
    longAgentProfile: profile("long"),
    workspaceContext: { longWorkspace: workspace("long", "draft") }
  };
}

it("provides workspace handoff only to the original-book parent, never studio children", () => {
  const withoutProfile = input();
  delete withoutProfile.longAgentProfile;
  expect(buildScriptAdaptationHandoffTools(withoutProfile)).toEqual([]);
  const withoutWorkspace = input();
  delete withoutWorkspace.workspaceContext;
  expect(buildScriptAdaptationHandoffTools(withoutWorkspace)).toEqual([]);
  const tools = buildRunTools(input(), {
    model: {},
    parentRuntime: {},
    thinkingLevel: "off",
    toolExecutionHooks: {},
    getParentMessages: () => [],
    portableToolSchemaProfile: "writing-workspace"
  } as unknown as Parameters<typeof buildRunTools>[1]);
  expect(tools.map(({ name }) => name)).toContain("open_adaptation_workspace");
  const spawn = vi.mocked(buildSpawnSubagentTool).mock.calls.at(-1)![0];
  expect(spawn.buildChildTools!().map(({ name }) => name)).not.toContain(
    "open_adaptation_workspace"
  );
});

it("rejects a cancelled handoff before emitting success", async () => {
  const tool = buildScriptAdaptationHandoffTools(input())[0]!;
  await expect(
    tool.execute("call", { reason: "进入后等待" }, AbortSignal.abort())
  ).rejects.toThrow("已取消");
});

it("completes the real Pi tool round and waits without requesting another writing response", async () => {
  const runtime = {
    mode: "local-faux" as const,
    provider: "example",
    model: "fixture"
  };
  const kernel = new AgentRunKernel({
    agents: new ConversationAgentCache(new Map(), {}),
    userInputBroker: new AgentUserInputBroker(),
    idleTimeoutMs: 0,
    tokensPerSecond: 0,
    evaluationMode: false,
    retryPolicy: { delaysMs: [] },
    describe: () => runtime
  });
  const source = input();
  const events: AgentRuntimeEvent[] = [];
  for await (const event of kernel.run({
    target: source,
    eventSource: source,
    agentKey: "source",
    portableToolSchemaProfile: "default",
    build: () => ({
      systemPrompt: "Enter the associated screenplay and wait.",
      tools: buildScriptAdaptationHandoffTools(source)
    }),
    userMessageContent: () => source.prompt,
    fauxResponses: () => [
      fauxAssistantMessage(
        fauxToolCall("open_adaptation_workspace", {
          reason: "进入后等待作者命令"
        }),
        { stopReason: "toolUse" }
      ),
      fauxAssistantMessage("不应自动开写的正文")
    ]
  }))
    events.push(event);
  expect(
    events.filter((event) => event.type === "agent.tool_completed")
  ).toMatchObject([
    { payload: { toolName: "open_adaptation_workspace", isError: false } }
  ]);
  expect(events.filter((event) => event.type === "agent.error")).toEqual([]);
  expect(events.at(-1)?.type).toBe("agent.completed");
  expect(
    events.filter((event) => event.type === "agent.turn_started")
  ).toHaveLength(1);
  expect(JSON.stringify(events)).not.toContain("不应自动开写的正文");
});
