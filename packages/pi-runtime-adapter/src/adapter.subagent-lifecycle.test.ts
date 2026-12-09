import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import {
  createAssistantMessageEventStream,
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
async function harness() {
  vi.useFakeTimers();
  const stream = createAssistantMessageEventStream();
  let signal: AbortSignal | undefined;
  const spawnStreamFn = vi.fn(() => {
    throw new Error("Workspace runs cannot start child requests.");
  });
  vi.spyOn(provider, "buildWorkspaceProviderRuntimes").mockReturnValue({
    model,
    streamFn: (_model, _context, options) => {
      signal = options?.signal;
      return stream;
    },
    spawnStreamFn
  });
  const controller = new AbortController();
  const runtime = new PiAgentRuntimeAdapter({ retryPolicy: { delaysMs: [] } });
  const events: AgentRuntimeEvent[] = [];
  let completed = false;
  const done = (async () => {
    for await (const event of runtime.start({
      runId: "run-test",
      sessionId: "session-test",
      prompt: "继续写当前小节",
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
      ],
      teamDispatchOnly: true
    }))
      events.push(event);
    completed = true;
  })();
  await vi.advanceTimersByTimeAsync(0);
  expect(events.some((event) => event.type === "agent.turn_started")).toBe(
    true
  );
  return {
    stream,
    spawnStreamFn,
    get signal() {
      return signal;
    },
    get completed() {
      return completed;
    },
    controller,
    events,
    done
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("workspace model lifecycle", () => {
  it("allows an active request beyond the idle window within the absolute deadline", async () => {
    const run = await harness();
    for (let step = 0; step < 3; step++) {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      pushHeartbeat(run.stream, "生成中", step === 0);
    }
    finish(run.stream, "主任务完成");
    await run.done;
    expect(run.events.at(-1)?.type).toBe("agent.completed");
    expect(run.spawnStreamFn).not.toHaveBeenCalled();
  });

  it("enforces the ten-minute absolute deadline during ongoing model output", async () => {
    const run = await harness();
    for (let step = 0; step < 5; step++) {
      await vi.advanceTimersByTimeAsync(2 * 60_000);
      if (step < 4) pushHeartbeat(run.stream, "生成中", step === 0);
    }
    expect(run.signal?.aborted).toBe(true);
    expect(run.completed).toBe(false);
    expect(run.events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: { code: "pi_agent.run_timeout" }
    });
    await vi.advanceTimersByTimeAsync(5_000);
    await run.done;
    finish(run.stream, "迟到输出");
    expect(run.events.filter(({ type }) => type === "agent.completed")).toEqual(
      []
    );
    expect(run.spawnStreamFn).not.toHaveBeenCalled();
  });

  it.each([
    ["manual stop", "pi_agent.aborted"],
    ["idle expiry", "pi_agent.idle_timeout"]
  ])("releases a silent workspace request after %s", async (trigger, code) => {
    const run = await harness();
    if (trigger === "manual stop") run.controller.abort();
    else await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(run.signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(5_000);
    await run.done;
    expect(run.events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: { code }
    });
    expect(run.spawnStreamFn).not.toHaveBeenCalled();
    finish(run.stream, "迟到输出");
  });
});
