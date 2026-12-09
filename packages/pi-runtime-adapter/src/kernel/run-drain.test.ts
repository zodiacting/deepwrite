import { expect, it, vi } from "vitest";
import { Type } from "typebox";
import {
  createAssistantMessageEventStream,
  fauxAssistantMessage,
  fauxToolCall,
  type AssistantMessage
} from "@earendil-works/pi-ai";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { AgentUserInputBroker } from "../user-input-broker";
import type { AgentRuntimeEvent } from "../runtime-types";
import { ConversationAgentCache } from "./run-agent";
import { AgentRunKernel } from "./run-kernel";
import type { AgentRunPlan } from "./run-plan";

const runtime = {
  mode: "local-faux" as const,
  provider: "example",
  model: "fixture"
};

function fixture(idleTimeoutMs = 0) {
  const agents = new ConversationAgentCache(new Map(), {});
  const kernel = new AgentRunKernel({
    agents,
    userInputBroker: new AgentUserInputBroker(),
    idleTimeoutMs,
    tokensPerSecond: 0,
    evaluationMode: false,
    retryPolicy: { delaysMs: [] },
    describe: () => runtime
  });
  const controller = new AbortController();
  const plan: AgentRunPlan = {
    target: { runId: "run", sessionId: "session", signal: controller.signal },
    eventSource: { runId: "run", sessionId: "session" },
    agentKey: "conversation",
    portableToolSchemaProfile: "default",
    absoluteTimeoutMs: 100,
    abortGraceMs: 10,
    build: () => ({ systemPrompt: "Run the fixture.", tools: [] }),
    userMessageContent: () => "Run the fixture.",
    fauxResponses: () => [fauxAssistantMessage("done")]
  };
  return { agents, controller, kernel, plan };
}

function abortedMessage(): AssistantMessage {
  return {
    ...fauxAssistantMessage(""),
    api: "deepwrite-faux",
    provider: runtime.provider,
    model: runtime.model,
    timestamp: Date.now(),
    stopReason: "aborted",
    errorMessage: "Fixture request aborted"
  };
}

async function collect(kernel: AgentRunKernel, plan: AgentRunPlan) {
  const events: AgentRuntimeEvent[] = [];
  for await (const event of kernel.run(plan)) events.push(event);
  return events;
}

it.each([
  ["absolute deadline", "pi_agent.run_timeout", 0],
  ["idle timeout", "pi_agent.idle_timeout", 20],
  ["manual stop", "pi_agent.aborted", 0]
] as const)(
  "drains a non-cooperative model on %s",
  async (reason, code, idleTimeoutMs) => {
    vi.useFakeTimers();
    const { agents, controller, kernel, plan } = fixture(idleTimeoutMs);
    const provider = createAssistantMessageEventStream();
    const prepare = agents.prepare.bind(agents);
    let signal: AbortSignal | undefined;
    vi.spyOn(agents, "prepare").mockImplementationOnce((...args) => {
      const agent = prepare(...args);
      agent.streamFunction = (_model, _context, options) => {
        signal = options?.signal;
        return provider;
      };
      return agent;
    });
    try {
      const pending = collect(kernel, plan);
      await vi.advanceTimersByTimeAsync(0);
      expect(signal?.aborted).toBe(false);
      expect(agents.agents.get("conversation")?.state.isStreaming).toBe(true);
      if (reason === "manual stop") controller.abort();
      await vi.advanceTimersByTimeAsync(110);
      expect(await pending).toEqual([
        expect.objectContaining({ type: "agent.turn_started" }),
        expect.objectContaining({
          type: "agent.error",
          payload: expect.objectContaining({ code })
        })
      ]);
      expect(signal?.aborted).toBe(true);
      expect(agents.agents.has("conversation")).toBe(false);
    } finally {
      provider.end(abortedMessage());
      vi.useRealTimers();
    }
  }
);

it("clears the cancellation timer when a model drains within its grace period", async () => {
  vi.useFakeTimers();
  const { agents, controller, kernel, plan } = fixture();
  const provider = createAssistantMessageEventStream();
  const prepare = agents.prepare.bind(agents);
  vi.spyOn(agents, "prepare").mockImplementationOnce((...args) => {
    const agent = prepare(...args);
    agent.streamFunction = (_model, _context, options) => {
      options?.signal?.addEventListener(
        "abort",
        () => provider.end(abortedMessage()),
        { once: true }
      );
      return provider;
    };
    return agent;
  });
  try {
    const pending = collect(kernel, plan);
    await vi.advanceTimersByTimeAsync(0);
    const cachedAgent = agents.agents.get("conversation");
    controller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect((await pending).at(-1)?.type).toBe("agent.error");
    expect(cachedAgent?.state.isStreaming).toBe(false);
    const next = collect(kernel, {
      ...plan,
      target: { runId: "next", sessionId: "session" },
      eventSource: { runId: "next", sessionId: "session" }
    });
    await vi.advanceTimersByTimeAsync(50);
    expect((await next).at(-1)?.type).toBe("agent.completed");
    expect(agents.agents.get("conversation")).toBe(cachedAgent);
  } finally {
    provider.end(abortedMessage());
    vi.useRealTimers();
  }
});

it("applies the workspace deadline while private preparation is pending", async () => {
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
  const events: AgentRuntimeEvent[] = [];
  const startedAt = Date.now();
  for await (const event of kernel.run({
    target: { runId: "prepare_timeout", sessionId: "session" },
    eventSource: { runId: "prepare_timeout", sessionId: "session" },
    portableToolSchemaProfile: "default",
    absoluteTimeoutMs: 20,
    abortGraceMs: 5,
    build: () => ({
      systemPrompt: "Run the fixture.",
      tools: [],
      prepareInstructions: () => new Promise<string>(() => {})
    }),
    userMessageContent: () => "Prepare the fixture.",
    fauxResponses: () => [fauxAssistantMessage("unused")]
  }))
    events.push(event);

  expect(Date.now() - startedAt).toBeLessThan(1_000);
  expect(events).toMatchObject([
    {
      type: "agent.error",
      payload: { code: "pi_agent.run_timeout" }
    }
  ]);
});

it.each(["resolve", "reject"] as const)(
  "keeps aborted execution owned until a slow tool really %ss",
  async (result) => {
    let release!: () => void;
    let fail!: (error: Error) => void;
    let started!: () => void;
    const ready = new Promise<void>((resolve) => {
      started = resolve;
    });
    const slow = new Promise<void>((resolve, reject) => {
      release = resolve;
      fail = reject;
    });
    const tool: AgentTool = {
      name: "slow_tool",
      label: "Slow tool",
      description:
        "A fixture that ignores cancellation until its work finishes.",
      parameters: Type.Object({}),
      async execute() {
        started();
        await slow;
        return { content: [{ type: "text", text: "finished" }], details: {} };
      }
    };
    const agents = new ConversationAgentCache(new Map(), {});
    const runtime = {
      mode: "local-faux" as const,
      provider: "example",
      model: "fixture"
    };
    const kernel = new AgentRunKernel({
      agents,
      userInputBroker: new AgentUserInputBroker(),
      idleTimeoutMs: 0,
      tokensPerSecond: 0,
      evaluationMode: false,
      retryPolicy: { delaysMs: [] },
      describe: () => runtime
    });
    const controller = new AbortController();
    const events: AgentRuntimeEvent[] = [];
    let drained = false;
    const execution = (async () => {
      for await (const event of kernel.run({
        target: {
          runId: "run",
          sessionId: "session",
          signal: controller.signal
        },
        eventSource: { runId: "run", sessionId: "session" },
        agentKey: "conversation",
        abortGraceMs: 5,
        portableToolSchemaProfile: "default",
        build: () => ({ systemPrompt: "Run the fixture.", tools: [tool] }),
        userMessageContent: () => "Run the tool.",
        fauxResponses: () => [
          fauxAssistantMessage(fauxToolCall("slow_tool", {}), {
            stopReason: "toolUse"
          }),
          fauxAssistantMessage("done")
        ]
      }))
        events.push(event);
      drained = true;
    })();
    try {
      await ready;
      controller.abort();
      await new Promise<void>((resolve) => setTimeout(resolve, 20));
      expect(events.at(-1)).toMatchObject({
        type: "agent.error",
        payload: { code: "pi_agent.aborted" }
      });
      expect(drained).toBe(false);
      expect(agents.agents.get("conversation")?.state.isStreaming).toBe(true);
      if (result === "reject") fail(new Error("Fixture failed after abort."));
      else release();
      await execution;
      expect(drained).toBe(true);
      expect(agents.agents.has("conversation")).toBe(false);
      expect(
        events.filter((event) => event.type === "agent.error")
      ).toHaveLength(1);
    } finally {
      release();
      await execution;
    }
  }
);
