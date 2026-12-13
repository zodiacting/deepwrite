import { expect, it, vi } from "vitest";
import { Type } from "typebox";
import {
  createAssistantMessageEventStream,
  fauxAssistantMessage,
  fauxToolCall,
  type AssistantMessage
} from "@earendil-works/pi-ai";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { buildAskUserQuestionTool } from "../ask-user-question-tool";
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
  const broker = new AgentUserInputBroker();
  const kernel = new AgentRunKernel({
    agents,
    userInputBroker: broker,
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
  return { agents, broker, controller, kernel, plan };
}

const questions = [{ id: "choice", question: "Choose the fixture direction." }];

it("keeps the deadline paused across queued questions from concurrent callers", async () => {
  vi.useFakeTimers();
  const { broker, kernel, plan } = fixture(50);
  plan.build = ({ requestUserInput }) => ({
    systemPrompt: "Run concurrent fixture questions.",
    tools: [
      {
        name: "questions",
        label: "Questions",
        description: "Two concurrent questions.",
        parameters: Type.Object({}),
        async execute(toolCallId, _params, signal) {
          await Promise.all(
            [1, 2].map(() =>
              requestUserInput(
                { toolCallId, source: "ask_user_question", questions },
                signal
              )
            )
          );
          return {
            content: [{ type: "text", text: "Both answered." }],
            details: {}
          };
        }
      }
    ]
  });
  plan.fauxResponses = () => [
    fauxAssistantMessage(fauxToolCall("questions", {}), {
      stopReason: "toolUse"
    }),
    fauxAssistantMessage("Completed.")
  ];
  const events: AgentRuntimeEvent[] = [];
  const pending = (async () => {
    for await (const event of kernel.run(plan)) events.push(event);
  })();
  try {
    for (let questionIndex = 0; questionIndex < 2; questionIndex++) {
      await vi.advanceTimersByTimeAsync(1_000);
      expect(events.some((event) => event.type === "agent.error")).toBe(false);
      const requests = events.filter(
        (event) => event.type === "agent.user_input_requested"
      );
      expect(requests).toHaveLength(questionIndex + 1);
      broker.resolve({
        sessionId: "session",
        runId: "run",
        requestId: requests[questionIndex]!.payload.requestId,
        answers: [{ id: "choice", text: "Fixture answer" }]
      });
    }
    await vi.advanceTimersByTimeAsync(0);
    await pending;
    expect(events.at(-1)?.type).toBe("agent.completed");
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it.each([30, 90])(
  "excludes human wait from the deadline and resumes the remaining budget (%s ms of work)",
  async (workMs) => {
    vi.useFakeTimers();
    const { broker, kernel, plan } = fixture(200);
    plan.build = ({ requestUserInput }) => {
      const ask = buildAskUserQuestionTool(requestUserInput);
      const execute = ask.execute;
      ask.execute = async (...args) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        const result = await execute(...args);
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, workMs);
          args[2]?.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
        return result;
      };
      return { systemPrompt: "Run the fixture.", tools: [ask] };
    };
    plan.fauxResponses = () => [
      {
        ...fauxAssistantMessage(""),
        content: [fauxToolCall("ask_user_question", { questions })],
        stopReason: "toolUse"
      },
      fauxAssistantMessage("Completed after the answer.")
    ];
    const events: AgentRuntimeEvent[] = [];
    const pending = (async () => {
      for await (const event of kernel.run(plan)) events.push(event);
    })();
    try {
      await vi.advanceTimersByTimeAsync(20);
      const question = events.find(
        (event) => event.type === "agent.user_input_requested"
      );
      expect(question?.type).toBe("agent.user_input_requested");
      if (question?.type !== "agent.user_input_requested")
        throw new Error("Missing question");
      await vi.advanceTimersByTimeAsync(1_000);
      expect(events.some((event) => event.type === "agent.error")).toBe(false);
      broker.resolve({
        sessionId: "session",
        runId: "run",
        requestId: question.payload.requestId,
        answers: [{ id: "choice", text: "Fixture answer" }]
      });
      await vi.advanceTimersByTimeAsync(79);
      expect(events.some((event) => event.type === "agent.error")).toBe(false);
      await vi.advanceTimersByTimeAsync(11);
      await pending;
      expect(events.at(-1)).toMatchObject(
        workMs === 30
          ? { type: "agent.completed" }
          : { type: "agent.error", payload: { code: "pi_agent.run_timeout" } }
      );
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  }
);

it("still stops manually while a question is waiting", async () => {
  vi.useFakeTimers();
  const { broker, controller, kernel, plan } = fixture();
  plan.build = ({ requestUserInput }) => ({
    systemPrompt: "Ask.",
    tools: [buildAskUserQuestionTool(requestUserInput)]
  });
  plan.fauxResponses = () => [
    {
      ...fauxAssistantMessage(""),
      content: [fauxToolCall("ask_user_question", { questions })],
      stopReason: "toolUse"
    }
  ];
  const events: AgentRuntimeEvent[] = [];
  const pending = (async () => {
    for await (const event of kernel.run(plan)) events.push(event);
  })();
  try {
    await vi.advanceTimersByTimeAsync(0);
    const question = events.find(
      (event) => event.type === "agent.user_input_requested"
    );
    expect(question?.type).toBe("agent.user_input_requested");
    controller.abort();
    await vi.advanceTimersByTimeAsync(1_000);
    await pending;
    expect(
      events.filter((event) => event.type === "agent.error")
    ).toMatchObject([{ payload: { code: "pi_agent.aborted" } }]);
    if (question?.type !== "agent.user_input_requested")
      throw new Error("Missing question");
    expect(() =>
      broker.resolve({
        sessionId: "session",
        runId: "run",
        requestId: question.payload.requestId,
        answers: [{ id: "choice", text: "Late answer" }]
      })
    ).toThrow();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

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
