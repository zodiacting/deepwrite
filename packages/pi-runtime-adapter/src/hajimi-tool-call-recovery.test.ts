import { Agent, type StreamFn } from "@earendil-works/pi-agent-core";
import {
  AgentToolCompletedPayloadSchema,
  AgentToolRequestedPayloadSchema,
  type AgentProviderRuntimeConfig,
  type AgentRuntimeRef
} from "@maomaoxiezuo/contracts";
import { describe, expect, it, vi } from "vitest";
import { buildAskUserQuestionTool } from "./ask-user-question-tool";
import { toRuntimeEvents } from "./event-mapping";
import { buildProviderRuntime } from "./provider-runtime";
import type { AgentUserInputRequester } from "./runtime-types";

const hajimiConfig: AgentProviderRuntimeConfig = {
  id: "hajimi-gemini-test",
  label: "Hajimi Gemini test",
  provider: "openai-compatible:hajimi",
  modelId: "gemini-4-carbon",
  api: "openai-completions",
  baseUrl: "https://hajimi.example.test/v1",
  reasoning: true,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["off", "low"],
  temperatureOptions: [0.2, 0.7, 1],
  apiKey: "invalid-hajimi-test-key"
};

function chatStream(
  delta: Record<string, unknown>,
  finishReason: "tool_calls" | "stop"
): Response {
  const model = hajimiConfig.modelId;
  return new Response(
    [
      {
        id: "hajimi-tool-call-test",
        object: "chat.completion.chunk",
        created: 0,
        model,
        choices: [{ index: 0, delta, finish_reason: null }]
      },
      {
        id: "hajimi-tool-call-test",
        object: "chat.completion.chunk",
        created: 0,
        model,
        choices: [{ index: 0, delta: {}, finish_reason: finishReason }]
      }
    ]
      .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
      .join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } }
  );
}

describe("Hajimi tool-call recovery", () => {
  it("continues to a valid question tool after an unnamed provider call", async () => {
    const { model, streamFn } = buildProviderRuntime(hajimiConfig);
    const requestedCards: Parameters<AgentUserInputRequester>[0][] = [];
    const requestUserInput = vi.fn(
      async (request: Parameters<AgentUserInputRequester>[0]) => {
        requestedCards.push(request);
        return {
          sessionId: "session-hajimi-test",
          runId: "run-hajimi-test",
          requestId: "question-card-hajimi-test",
          answers: [{ id: "choice", selectedOptionIds: ["first"] }]
        };
      }
    );
    const questionTool = buildAskUserQuestionTool(requestUserInput);
    const requests: Record<string, unknown>[] = [];
    const fetcher: typeof fetch = async (_input, init) => {
      requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      if (requests.length === 1) {
        return chatStream(
          {
            tool_calls: [
              {
                index: 0,
                id: "unnamed-call",
                type: "function",
                function: { arguments: "{}" }
              },
              {
                index: 1,
                id: "question-call",
                type: "function",
                function: {
                  name: "ask_user_question",
                  arguments: JSON.stringify({
                    questions: [
                      {
                        id: "choice",
                        question: "Choose a direction.",
                        options: [
                          { id: "first", label: "First option" },
                          { id: "second", label: "Second option" }
                        ]
                      }
                    ]
                  })
                }
              }
            ]
          },
          "tool_calls"
        );
      }
      return chatStream({ content: "已继续。" }, "stop");
    };
    const questionToolExecution = vi.spyOn(questionTool, "execute");
    const streamWithTestTransport: StreamFn = (
      requestModel,
      context,
      options
    ) => streamFn(requestModel, context, { ...options, fetch: fetcher });
    const agent = new Agent({
      initialState: {
        model,
        systemPrompt: "Ask the user before continuing.",
        thinkingLevel: "off",
        tools: [questionTool]
      },
      streamFn: streamWithTestTransport,
      toolExecution: "sequential"
    });
    const run = { runId: "run-hajimi-test", sessionId: "session-hajimi-test" };
    const runtime: AgentRuntimeRef = {
      provider: hajimiConfig.provider,
      model: hajimiConfig.modelId,
      mode: "provider"
    };
    const requestedNames: string[] = [];
    const completedNames: string[] = [];
    const unsubscribe = agent.subscribe((event) => {
      if (
        event.type !== "tool_execution_start" &&
        event.type !== "tool_execution_end"
      ) {
        return;
      }
      const events = toRuntimeEvents(
        event,
        run,
        runtime,
        "assistant-hajimi-test"
      );
      for (const runtimeEvent of events) {
        if (runtimeEvent.type === "agent.tool_requested") {
          const payload = AgentToolRequestedPayloadSchema.parse({
            sessionId: runtimeEvent.sessionId,
            runId: runtimeEvent.runId,
            ...runtimeEvent.payload
          });
          requestedNames.push(payload.toolName);
        }
        if (runtimeEvent.type === "agent.tool_completed") {
          const payload = AgentToolCompletedPayloadSchema.parse({
            sessionId: runtimeEvent.sessionId,
            runId: runtimeEvent.runId,
            ...runtimeEvent.payload
          });
          completedNames.push(payload.toolName);
        }
      }
    });

    await agent.prompt("Ask the user a question.");
    unsubscribe();

    expect(questionToolExecution).toHaveBeenCalledOnce();
    expect(requestUserInput).toHaveBeenCalledOnce();
    expect(requestedCards[0]).toMatchObject({
      toolCallId: "question-call",
      source: "ask_user_question",
      questions: [
        {
          id: "choice",
          question: "Choose a direction.",
          options: [
            { id: "first", label: "First option" },
            { id: "second", label: "Second option" }
          ]
        }
      ]
    });
    expect(requests).toHaveLength(2);
    expect(requests[0]).toHaveProperty("parallel_tool_calls", false);
    expect(requestedNames).toEqual(["unknown_tool", "ask_user_question"]);
    expect(completedNames).toEqual(["unknown_tool", "ask_user_question"]);
    expect(agent.state.messages.at(-1)).toMatchObject({
      role: "assistant",
      content: [{ type: "text", text: "已继续。" }]
    });
  });

  it("keeps parallel tool-call defaults for other OpenAI-compatible providers", async () => {
    const config = {
      ...hajimiConfig,
      id: "tokenshop-gemini-test",
      label: "TokenShop Gemini test",
      provider: "openai-compatible:tokenshop",
      baseUrl: "https://tokenshop.example.test/v1"
    };
    const { model, streamFn } = buildProviderRuntime(config);
    let request: Record<string, unknown> | undefined;
    const fetcher: typeof globalThis.fetch = async (_input, init) => {
      request = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return chatStream({ content: "ok" }, "stop");
    };

    await (
      await streamFn(
        model,
        {
          systemPrompt: "Use the available tool.",
          messages: [{ role: "user", content: "Continue.", timestamp: 1 }],
          tools: [buildAskUserQuestionTool()]
        },
        { fetch: fetcher }
      )
    ).result();

    expect(request).toBeDefined();
    expect(request).not.toHaveProperty("parallel_tool_calls");
  });

  it("recognizes Hajimi cloud route ids behind the Maomao provider", async () => {
    const config: AgentProviderRuntimeConfig = {
      ...hajimiConfig,
      id: "hajimi-cloud-gemini-test",
      label: "Hajimi cloud Gemini test",
      provider: "maomao",
      modelId: "openai-compatible:hajimi::gemini-4-carbon",
      requestModelId: "gemini-4-carbon",
      baseUrl: "https://cloud.example.test"
    };
    const { model, streamFn } = buildProviderRuntime(config);
    let request: Record<string, unknown> | undefined;
    const fetcher: typeof fetch = async (_input, init) => {
      const envelope = JSON.parse(String(init?.body)) as {
        requestBody: Record<string, unknown>;
      };
      request = envelope.requestBody;
      return chatStream({ content: "ok" }, "stop");
    };

    await (
      await streamFn(
        model,
        {
          systemPrompt: "Use the available tool.",
          messages: [{ role: "user", content: "Continue.", timestamp: 1 }],
          tools: [buildAskUserQuestionTool()]
        },
        { fetch: fetcher }
      )
    ).result();

    expect(request).toHaveProperty("parallel_tool_calls", false);
  });
});
