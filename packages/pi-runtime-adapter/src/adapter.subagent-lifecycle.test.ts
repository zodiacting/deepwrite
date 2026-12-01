import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import {
  createAssistantMessageEventStream,
  normalizeContext,
  type AssistantMessage,
  type Model
} from "@earendil-works/pi-ai";
import * as provider from "./provider-runtime";
import { PiAgentRuntimeAdapter } from "./adapter";
import type { AgentRuntimeEvent } from "./runtime-types";
import { shortProfile, shortWorkspace } from "./short-agent-tools.test-support";

const model: Model<"openai-completions"> = {
  id: "test-model",
  name: "Test",
  provider: "custom",
  api: "openai-completions",
  baseUrl: "https://provider.example.test/v1",
  reasoning: false,
  input: ["text"],
  contextWindow: 16000,
  maxTokens: 2000,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
};
const config: AgentProviderRuntimeConfig = {
  id: "test-config",
  label: "Test",
  provider: "custom",
  modelId: model.id,
  api: model.api,
  baseUrl: model.baseUrl,
  reasoning: false,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["off"],
  temperatureOptions: [0, 0.5, 1],
  apiKey: "invalid-test-key"
};
function message(content: AssistantMessage["content"]): AssistantMessage {
  return {
    role: "assistant",
    content,
    api: model.api,
    provider: model.provider,
    model: model.id,
    timestamp: Date.now(),
    stopReason: content.some((part) => part.type === "toolCall")
      ? "toolUse"
      : "stop",
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 }
    }
  };
}
function finish(
  stream: ReturnType<typeof createAssistantMessageEventStream>,
  text: string
) {
  stream.push({
    type: "done",
    reason: "stop",
    message: message([{ type: "text", text }])
  });
}
function pushHeartbeat(
  stream: ReturnType<typeof createAssistantMessageEventStream>,
  text: string,
  started = false
) {
  const partial = message([{ type: "text", text }]);
  if (started) {
    stream.push({ type: "start", partial });
    stream.push({ type: "text_start", contentIndex: 0, partial });
  }
  stream.push({
    type: "text_delta",
    contentIndex: 0,
    delta: text,
    partial
  });
}
async function harness(
  hangParent = false,
  retryPolicy: { delaysMs: number[]; sleep?: () => Promise<void> } = {
    delaysMs: []
  }
) {
  vi.useFakeTimers();
  const childStreams: Array<
    ReturnType<typeof createAssistantMessageEventStream>
  > = [];
  let parentCalls = 0;
  const parentStream: StreamFn = (_model, _context, options) => {
    parentCalls += 1;
    const stream = createAssistantMessageEventStream();
    if (parentCalls === 1) {
      stream.push({
        type: "done",
        reason: "toolUse",
        message: message([
          {
            type: "toolCall",
            id: "spawn-1",
            name: "spawn_subagent",
            arguments: { subagent_id: "writer", task: "写测试小节" }
          }
        ])
      });
    } else if (!hangParent) finish(stream, "主任务完成");
    else
      options?.signal?.addEventListener(
        "abort",
        () => {
          stream.push({
            type: "error",
            reason: "aborted",
            error: {
              ...message([]),
              stopReason: "aborted",
              errorMessage: "Fixture transport aborted"
            }
          });
        },
        { once: true }
      );
    return stream;
  };
  vi.spyOn(provider, "buildWorkspaceProviderRuntimes").mockReturnValue({
    model,
    streamFn: (requestModel, context, options) =>
      parentStream(requestModel, normalizeContext(context), options),
    spawnStreamFn: (_model, _context, options) => {
      const stream = createAssistantMessageEventStream();
      childStreams.push(stream);
      options?.signal?.addEventListener(
        "abort",
        () => {
          stream.push({
            type: "error",
            reason: "aborted",
            error: {
              ...message([]),
              stopReason: "aborted",
              errorMessage: "Fixture child transport aborted"
            }
          });
        },
        { once: true }
      );
      return stream;
    }
  });
  const controller = new AbortController();
  const runtime = new PiAgentRuntimeAdapter({ retryPolicy });
  const events: AgentRuntimeEvent[] = [];
  const done = (async () => {
    for await (const event of runtime.start({
      runId: "run-test",
      sessionId: "session-test",
      prompt: "委派测试",
      runtimeConfig: config,
      signal: controller.signal,
      agentProfile: shortProfile(),
      workspaceContext: { shortWorkspace: shortWorkspace() },
      subagentDefinitions: [
        {
          id: "writer",
          name: "写手",
          description: "写作",
          systemPrompt: "完成写作",
          enabled: true,
          agentMode: "standard",
          modelMode: "inherit"
        }
      ]
    }))
      events.push(event);
  })();
  await vi.advanceTimersByTimeAsync(0);
  expect(events.some((event) => event.type === "subagent.started")).toBe(true);
  return {
    get childStream() {
      return childStreams.at(-1)!;
    },
    childStreams,
    controller,
    events,
    done
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("parent waiting for a subagent", () => {
  it("waits beyond the parent's five-minute idle window while the child stays active", async () => {
    const run = await harness();
    for (let step = 0; step < 3; step += 1) {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      pushHeartbeat(run.childStream, "生成中", step === 0);
    }
    expect(run.events.some((event) => event.type === "agent.error")).toBe(
      false
    );
    finish(run.childStream, "子任务完成");
    await run.done;
    const terminals = run.events.filter((event) =>
      ["subagent.completed", "agent.completed", "agent.error"].includes(
        event.type
      )
    );
    expect(terminals.map((event) => event.type)).toEqual([
      "subagent.completed",
      "agent.completed"
    ]);
    expect(terminals[0]).toMatchObject({
      payload: {
        status: "completed",
        summary: expect.stringContaining("子任务完成"),
        result: expect.objectContaining({ complete: true })
      }
    });
  });

  it("retries a silent child once after three minutes idle and fails on the second idle timeout", async () => {
    const run = await harness(false, {
      delaysMs: [0, 0, 0, 0, 0],
      sleep: async () => {}
    });
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(run.childStreams).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    await vi.advanceTimersByTimeAsync(0);
    await run.done;
    expect(run.childStreams).toHaveLength(2);
    expect(
      run.events.filter((event) => event.type === "subagent.completed")
    ).toEqual([
      expect.objectContaining({
        payload: expect.objectContaining({
          status: "error",
          errorMessage: "子智能体单次模型请求超过 180 秒无响应，运行已终止。"
        })
      })
    ]);
  });

  it("still enforces the child's ten-minute hard deadline even while streaming", async () => {
    const run = await harness();
    for (let step = 0; step < 5; step += 1) {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      if (step < 4) pushHeartbeat(run.childStream, "持续输出", step === 0);
    }
    await run.done;
    expect(
      run.events.filter((event) => event.type === "subagent.completed")
    ).toEqual([
      expect.objectContaining({
        payload: expect.objectContaining({
          status: "error",
          errorMessage: "子智能体超过 600 秒硬截止时间，运行已终止。"
        })
      })
    ]);
  });

  it("allows manual cancellation while the child is silent", async () => {
    const run = await harness();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    run.controller.abort();
    await run.done;
    expect(
      run.events.filter((event) => event.type === "subagent.completed")
    ).toHaveLength(1);
    expect(
      run.events.find((event) => event.type === "subagent.completed")
    ).toMatchObject({
      payload: { status: "aborted", errorMessage: "智能体运行已中止。" }
    });
    expect(run.events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: { code: "pi_agent.aborted" }
    });
  });

  it("restores the parent's idle timeout after the child finishes", async () => {
    const run = await harness(true);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    finish(run.childStream, "子任务完成");
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    await run.done;
    expect(run.events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: { code: "pi_agent.idle_timeout" }
    });
    expect(
      run.events.filter((event) => event.type === "subagent.completed")
    ).toHaveLength(1);
  });
});
