import { describe, expect, it } from "vitest";
import { Type } from "typebox";
import {
  Agent,
  type AgentEvent,
  type AgentTool,
  type ThinkingLevel
} from "@earendil-works/pi-agent-core";
import {
  fauxAssistantMessage,
  fauxToolCall,
  type FauxResponseStep
} from "@earendil-works/pi-ai";
import {
  WRITE_APPROVAL_QUESTION_ID,
  type AgentProviderRuntimeConfig,
  type AgentWriteApprovalResult
} from "@maomaoxiezuo/contracts";
import { AgentUserInputBroker } from "../user-input-broker";
import { ConversationAgentCache } from "./run-agent";
import { AgentRunKernel } from "./run-kernel";
import type { AgentRunPlan } from "./run-plan";
import { RunSteeringRegistry } from "./run-steering";
import {
  createToolThinkingGearController,
  resolveFastToolThinkingLevel
} from "./tool-thinking-gear";

const config: AgentProviderRuntimeConfig = {
  id: "fixture",
  label: "Fixture model",
  provider: "custom",
  modelId: "reasoning-fixture",
  api: "openai-completions",
  apiKey: "test-key",
  baseUrl: "https://example.test",
  reasoning: true,
  thinkingLevelOptions: ["off", "high"],
  defaultThinkingLevel: "high",
  temperatureOptions: [0.2, 0.7, 1]
};

describe("fast thinking level", () => {
  it.each<{
    label: string;
    overrides: Partial<AgentProviderRuntimeConfig>;
    expected: ThinkingLevel | undefined;
  }>([
    { label: "OpenAI Completions", overrides: {}, expected: "off" },
    {
      label: "lowest supported non-off level",
      overrides: { thinkingLevelOptions: ["high", "low", "minimal", "off"] },
      expected: "minimal"
    },
    {
      label: "Anthropic Messages",
      overrides: { api: "anthropic-messages" },
      expected: undefined
    },
    {
      label: "Claude through a completions gateway",
      overrides: { modelId: "claude-fixture" },
      expected: undefined
    },
    {
      label: "Claude request alias on Maomao",
      overrides: { provider: "maomao", requestModelId: "Claude-fixture" },
      expected: undefined
    },
    {
      label: "OpenAI Responses",
      overrides: { api: "openai-responses" },
      expected: undefined
    },
    {
      label: "Gemini OpenAI",
      overrides: { requestModelId: "gemini-3.1-pro" },
      expected: undefined
    },
    {
      label: "Z.AI",
      overrides: { provider: "zai" },
      expected: undefined
    },
    {
      label: "catalog model with mandatory thinking",
      overrides: { modelId: "glm-5.3" },
      expected: undefined
    },
    {
      label: "Maomao with a lower reasoning level",
      overrides: { provider: "maomao", thinkingLevelOptions: ["high", "low"] },
      expected: "low"
    },
    {
      label: "Maomao with no lower reasoning level",
      overrides: { provider: "maomao", thinkingLevelOptions: ["high", "max"] },
      expected: "off"
    }
  ])("selects $expected for $label", ({ overrides, expected }) => {
    expect(
      resolveFastToolThinkingLevel({ ...config, ...overrides }, "high")
    ).toBe(expected);
  });

  it("uses minimal for Faux and leaves off and minimal alone", () => {
    expect(resolveFastToolThinkingLevel(undefined, "high")).toBe("minimal");
    expect(resolveFastToolThinkingLevel(config, "off")).toBeUndefined();
    expect(resolveFastToolThinkingLevel(undefined, "minimal")).toBeUndefined();
  });

  it("ranks custom thinking levels on the xhigh carrier", () => {
    expect(
      resolveFastToolThinkingLevel(
        { ...config, thinkingLevelOptions: ["xhigh", "max", "medium"] },
        "xhigh"
      )
    ).toBe("medium");
  });
});

describe("tool thinking gear controller", () => {
  const message = fauxAssistantMessage("Step");
  const turnEnd = { type: "turn_end", message, toolResults: [] } as const;

  it.each([
    ["read", "Draft context", false, "minimal"],
    ["edit", "Write failed", true, "high"],
    ["ask_user_question", "Answered", false, "high"],
    ["spawn_subagent", "完成", false, "minimal"],
    ["spawn_subagent", "已中止，已保存部分成果", false, "high"],
    ["spawn_subagent", "P0 退回 03", false, "high"],
    ["spawn_subagent", "审稿不通过，返修", false, "high"],
    [
      "spawn_subagent",
      "子智能体任务已全部结束：共 2 个，完成 2 个，失败 0 个，中止 0 个，跳过 0 个。\n【a｜作者｜完成】\n完成",
      false,
      "minimal"
    ]
  ])(
    "after %s (%s) uses %s error handling and selects %s",
    (toolName, text, isError, expected) => {
      const agent = new Agent({
        initialState: { thinkingLevel: "high" },
        streamFn: () => {
          throw new Error("Unexpected model request.");
        }
      });
      const gear = createToolThinkingGearController({
        agent,
        baseThinkingLevel: "high",
        fastThinkingLevel: "minimal"
      });
      gear.observeEvent({ type: "message_start", message });
      expect(agent.state.thinkingLevel).toBe("high");
      const toolEnd: AgentEvent = {
        type: "tool_execution_end",
        toolCallId: "call",
        toolName,
        isError,
        result: { content: [{ type: "text", text }] }
      };
      gear.observeEvent(toolEnd);
      gear.observeEvent({ ...turnEnd, toolResults: [] });
      expect(agent.state.thinkingLevel).toBe(expected);
      gear.restore();
      expect(agent.state.thinkingLevel).toBe("high");
    }
  );
});

const target = {
  runId: "run",
  sessionId: "session",
  thinkingLevel: "high"
} as const;

function fixtureTool(name: string, execute: AgentTool["execute"]): AgentTool {
  return {
    name,
    label: name,
    description: "Fixture tool.",
    parameters: Type.Object({}),
    execute
  };
}

function toolResponse(name: string): ReturnType<typeof fauxAssistantMessage> {
  return fauxAssistantMessage(fauxToolCall(name, {}), {
    stopReason: "toolUse"
  });
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }], details: {} };
}

function fixture() {
  const cache = new ConversationAgentCache(new Map(), {});
  const broker = new AgentUserInputBroker();
  const steering = new RunSteeringRegistry();
  const kernel = new AgentRunKernel({
    agents: cache,
    userInputBroker: broker,
    steering,
    idleTimeoutMs: 0,
    tokensPerSecond: 0,
    evaluationMode: false,
    retryPolicy: { delaysMs: [] },
    describe: () => ({
      mode: "local-faux",
      provider: "example",
      model: "fixture"
    })
  });
  const reasoning: (string | undefined)[] = [];

  function run(
    tools: AgentTool[],
    responses: FauxResponseStep[],
    overrides?: Partial<AgentRunPlan>
  ) {
    return kernel.run({
      target,
      eventSource: target,
      agentKey: "conversation",
      portableToolSchemaProfile: "default",
      fastToolContinuation: true,
      build: ({ thinkingLevel }) => {
        expect(thinkingLevel).toBe("high");
        return { systemPrompt: "Run the fixture.", tools };
      },
      userMessageContent: () => "Plan and delegate.",
      fauxResponses: () =>
        responses.map(
          (response): FauxResponseStep =>
            (context, options, state, model) => {
              reasoning.push(options?.reasoning);
              return typeof response === "function"
                ? response(context, options, state, model)
                : response;
            }
        ),
      ...overrides
    });
  }
  return { run, reasoning, cache, broker, steering };
}

describe("AgentRunKernel thinking gears", () => {
  it.each(["clean", "failure", "incomplete", "review"] as const)(
    "uses structured spawn metadata for a %s outcome",
    async (outcome) => {
      const { run, reasoning } = fixture();
      const spawn = fixtureTool("spawn_subagent", async () => ({
        ...textResult(
          outcome === "clean"
            ? "她望着屏幕上的 error，第三次尝试还是失败了。"
            : "交接完成。"
        ),
        details: {
          kind: "subagent-batch-result",
          hasFailure: outcome === "failure",
          hasIncompleteResult: outcome === "incomplete",
          hasReviewFinding: outcome === "review"
        }
      }));
      for await (const event of run(
        [spawn],
        [toolResponse("spawn_subagent"), fauxAssistantMessage("Ready.")]
      )) {
        expect(event.type).not.toBe("agent.error");
      }
      expect(reasoning).toEqual([
        "high",
        outcome === "clean" ? "minimal" : "high"
      ]);
    }
  );
  it.each([
    "error",
    "spawn failure",
    "review rejection",
    "question",
    "steering"
  ] as const)(
    "uses the fast gear after a clean tool and restores full reasoning after %s",
    async (trigger) => {
      const { run, reasoning, cache, steering } = fixture();
      const name =
        trigger === "question"
          ? "ask_user_question"
          : trigger === "spawn failure" || trigger === "review rejection"
            ? "spawn_subagent"
            : "second";
      const read = fixtureTool("read", async () => textResult("Read."));
      const second = fixtureTool(name, async () => {
        if (trigger === "error") throw new Error("Tool failed.");
        if (trigger === "spawn failure") return textResult("子智能体执行失败");
        if (trigger === "review rejection") return textResult("P0，退回 02");
        if (trigger === "steering") {
          steering.steer({
            ...target,
            steerId: "steer_1",
            message: "Change the plan."
          });
        }
        return textResult("Done.");
      });

      for await (const event of run(
        [read, second],
        [
          toolResponse("read"),
          toolResponse(name),
          fauxAssistantMessage("Ready.")
        ]
      )) {
        expect(event.type).not.toBe("agent.error");
      }
      expect(reasoning).toEqual(["high", "minimal", "high"]);
      const cached = cache.agents.get("conversation");
      expect(cached?.state.thinkingLevel).toBe("high");
      expect(cached?.prepareRequest).toBeUndefined();
    }
  );

  it.each<{ approval: AgentWriteApprovalResult; expected: string }>([
    { approval: { title: "Outline", status: "saved" }, expected: "minimal" },
    { approval: { title: "Outline", status: "rejected" }, expected: "high" },
    {
      approval: {
        title: "Outline",
        status: "saved",
        edited: true,
        editedText: "User version"
      },
      expected: "high"
    }
  ])(
    "uses $expected after write settlement $approval",
    async ({ approval, expected }) => {
      const { run, reasoning, broker, cache } = fixture();
      const write = fixtureTool("write", async () => ({
        content: [{ type: "text", text: "Proposal submitted." }],
        details: {
          kind: "workspace-editor-mutation",
          workspaceId: "book",
          stageId: "character_design",
          text: "Proposed version",
          baseRevision: "revision",
          summary: "Update outline"
        }
      }));
      for await (const event of run(
        [write],
        [toolResponse("write"), fauxAssistantMessage("Settled.")],
        { pausesForWriteApproval: true }
      )) {
        expect(event.type).not.toBe("agent.error");
        if (event.type === "agent.user_input_requested") {
          broker.resolve({
            sessionId: target.sessionId,
            runId: target.runId,
            requestId: event.payload.requestId,
            answers: [{ id: WRITE_APPROVAL_QUESTION_ID, text: "settled" }],
            writeApproval: { items: [approval] }
          });
        }
      }
      expect(reasoning).toEqual(["high", expected]);
      expect(cache.agents.get("conversation")?.state.thinkingLevel).toBe(
        "high"
      );
    }
  );
});
