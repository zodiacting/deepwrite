import {
  Agent,
  type AgentTool,
  type StreamFn
} from "@earendil-works/pi-agent-core";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { Type } from "typebox";
import { describe, expect, it, vi } from "vitest";
import { runAgentWithTurnRetries } from "./agent-turn-retry";
import { buildProviderRuntime } from "./provider-runtime";

const config: AgentProviderRuntimeConfig = {
  id: "hajimi-cloud-fixture",
  label: "Hajimi fixture",
  provider: "maomao",
  modelId: "openai-compatible:hajimi::gemini-4-carbon",
  requestModelId: "gemini-4-carbon",
  api: "openai-completions",
  baseUrl: "https://cloud.example.test",
  reasoning: true,
  defaultThinkingLevel: "high",
  thinkingLevelOptions: ["off", "high"],
  temperatureOptions: [0.2, 0.7, 1],
  apiKey: "invalid-fixture-key"
};

function response(delta: object, finish = "stop", reasoningTokens = 0) {
  return new Response(
    [
      { choices: [{ index: 0, delta, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: finish }] },
      {
        choices: [],
        usage: {
          prompt_tokens: 100,
          completion_tokens: reasoningTokens,
          total_tokens: 100 + reasoningTokens,
          completion_tokens_details: { reasoning_tokens: reasoningTokens }
        }
      }
    ]
      .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
      .join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } }
  );
}

async function run(responses: Array<() => Response>, tools: AgentTool[] = []) {
  const requests: Array<Record<string, unknown>> = [];
  const runtime = buildProviderRuntime(config);
  const streamFn: StreamFn = (model, context, options) =>
    runtime.streamFn(model, context, {
      ...options,
      fetch: async (_input, init) => {
        const envelope = JSON.parse(String(init?.body));
        requests.push(envelope.requestBody);
        const next = responses.shift();
        if (!next) throw new Error("Unexpected provider request");
        return next();
      }
    });
  const previousTransform = vi.fn(async (messages) => messages);
  const agent = new Agent({
    initialState: {
      model: runtime.model,
      systemPrompt: "Write safely.",
      tools
    },
    streamFn,
    transformContext: previousTransform
  });
  const scheduled = vi.fn();
  await runAgentWithTurnRetries({
    agent,
    runId: "fixture-run",
    initialPrompt: {
      role: "user",
      content: "Continue the task.",
      timestamp: 1
    },
    rejectEmptyResponse: () => true,
    retryPolicy: { delaysMs: [0, 0, 0], sleep: async () => {} },
    onRetryScheduled: scheduled
  });
  expect(agent.transformContext).toBe(previousTransform);
  return { agent, requests, scheduled };
}

describe("Hajimi empty-response recovery through the cloud transport", () => {
  it("changes one retry request, keeps completed tools, and leaves no recovery message in history", async () => {
    const execute = vi.fn(async () => ({
      content: [{ type: "text" as const, text: "Saved." }],
      details: {}
    }));
    const tool: AgentTool = {
      name: "save_once",
      label: "Save",
      description: "Save once.",
      parameters: Type.Object({}),
      execute
    };
    const { agent, requests, scheduled } = await run(
      [
        () =>
          response(
            {
              tool_calls: [
                {
                  index: 0,
                  id: "saved",
                  type: "function",
                  function: { name: "save_once", arguments: "{}" }
                }
              ]
            },
            "tool_calls"
          ),
        () => response({ content: "" }),
        () => response({ content: "Completed." }),
        () => response({ content: "Next completed." })
      ],
      [tool]
    );
    expect(execute).toHaveBeenCalledTimes(1);
    expect(scheduled).toHaveBeenCalledTimes(1);
    expect(scheduled.mock.calls[0]![0]).toMatchObject({ maxAttempts: 2 });
    expect(JSON.stringify(requests[1])).not.toContain("【空回复恢复】");
    expect(JSON.stringify(requests[2])).toContain("【空回复恢复】");
    expect(requests[2]!.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: "tool", content: "Saved." })
      ])
    );
    expect(JSON.stringify(agent.state.messages)).not.toContain(
      "【空回复恢复】"
    );
    expect(agent.state.messages.at(-1)).toMatchObject({ stopReason: "stop" });
    await agent.prompt("Next task.");
    expect(agent.state.messages.at(-1)).toMatchObject({ stopReason: "stop" });
    expect(JSON.stringify(requests.at(-1))).not.toContain("【空回复恢复】");
  });

  it("stops after one recovery when the upstream keeps returning an empty stop", async () => {
    const { agent, requests, scheduled } = await run([
      () => response({ content: "" }),
      () => response({ content: "" })
    ]);
    expect(requests).toHaveLength(2);
    expect(scheduled).toHaveBeenCalledTimes(1);
    expect(agent.state.messages.at(-1)).toMatchObject({
      stopReason: "error",
      errorMessage: expect.stringContaining("空回复")
    });
  });

  it("recovers an empty tool_calls ending instead of completing without a result", async () => {
    const { agent, requests, scheduled } = await run([
      () => response({}, "tool_calls"),
      () => response({ content: "Recovered." })
    ]);
    expect(requests).toHaveLength(2);
    expect(scheduled).toHaveBeenCalledTimes(1);
    expect(agent.state.messages.at(-1)).toMatchObject({ stopReason: "stop" });
  });

  it("detects hidden reasoning from usage even when no reasoning delta is exposed", async () => {
    const { scheduled } = await run([
      () => response({ content: "" }, "stop", 500),
      () => response({ content: "Recovered." })
    ]);
    expect(scheduled.mock.calls[0]![0].reason).toContain("只返回了思考内容");
  });

  it("reports an empty length limit without repeating the same over-budget request", async () => {
    const { agent, requests, scheduled } = await run([
      () => response({ reasoning_content: "Thinking." }, "length", 500)
    ]);
    expect(requests).toHaveLength(1);
    expect(scheduled).not.toHaveBeenCalled();
    expect(agent.state.messages.at(-1)).toMatchObject({
      stopReason: "error",
      errorMessage: expect.stringContaining("单次输出上限")
    });
  });

  it("does not recover content-filter rejections", async () => {
    const { agent, requests, scheduled } = await run([
      () => response({}, "content_filter")
    ]);
    expect(requests).toHaveLength(1);
    expect(scheduled).not.toHaveBeenCalled();
    expect(agent.state.messages.at(-1)).toMatchObject({
      stopReason: "error",
      rawStopReason: "content_filter"
    });
  });
});
