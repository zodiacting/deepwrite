import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { Type } from "@earendil-works/pi-ai";
import { buildProviderRuntime } from "./provider-runtime";
import {
  createMaomaoWritingFetch,
  MAOMAO_WRITING_FALLBACK_TIMEOUT_MS
} from "./maomao-writing-fetch";
import { withMaomaoCredentialProvider } from "./maomao-auth-token";

const config: AgentProviderRuntimeConfig = {
  id: "maomao-writing-test",
  label: "Test writing model",
  provider: "maomao",
  modelId: "openai-compatible:test-line::writer",
  api: "openai-completions",
  baseUrl: "https://cloud.example.test",
  reasoning: false,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["low", "medium", "high"],
  temperatureOptions: [0.1, 0.7, 1],
  contextWindow: 8192,
  maxTokens: 1024,
  apiKey: "invalid-test-account-token",
  cloudAuthHeaders: {
    "x-organization-id": "test-org",
    "x-team-id": "test-team"
  }
};
afterEach(() => vi.unstubAllGlobals());

describe("Maomao writing transport through Pi", () => {
  it("uses each request's reasoning for both Pi and the cloud envelope", async () => {
    const payloads: {
      thinkingLevel: string;
      requestBody: Record<string, unknown>;
    }[] = [];
    const fetcher: typeof fetch = async (_input, init) => {
      payloads.push(JSON.parse(String(init?.body)));
      return new Response("data: [DONE]\n\n", {
        headers: { "content-type": "text/event-stream" }
      });
    };
    const runtime = buildProviderRuntime(
      { ...config, reasoning: true },
      0.7,
      "max"
    );
    const context = {
      messages: [
        { role: "user" as const, content: "Reply OK", timestamp: Date.now() }
      ]
    };
    for (const reasoning of ["xhigh", "low", undefined] as const) {
      const stream = await runtime.streamFn(runtime.model, context, {
        fetch: fetcher,
        temperature: 1,
        ...(reasoning === undefined ? {} : { reasoning })
      });
      await stream.result();
    }

    expect(payloads).toMatchObject([
      { thinkingLevel: "max", requestBody: { reasoning_effort: "max" } },
      { thinkingLevel: "low", requestBody: { reasoning_effort: "low" } },
      { thinkingLevel: "off", requestBody: { temperature: 0.7 } }
    ]);
    expect(payloads[0]?.requestBody).not.toHaveProperty("temperature");
    expect(payloads[1]?.requestBody).not.toHaveProperty("temperature");
  });

  it("adds the Gemini cache anchor to Maomao cloud requests", async () => {
    const payloads: Record<string, unknown>[] = [];
    const runtime = buildProviderRuntime({
      ...config,
      modelId: "openai-compatible:test-line::gemini-3.1-pro",
      requestModelId: "gemini-3.1-pro"
    });
    const stream = await runtime.streamFn(
      runtime.model,
      {
        messages: [
          { role: "user", content: "Reply OK", timestamp: Date.now() }
        ],
        tools: [
          {
            name: "read",
            description: "Read a test document.",
            parameters: Type.Object({ id: Type.String() })
          }
        ]
      },
      {
        fetch: async (_input, init) => {
          payloads.push(JSON.parse(String(init?.body)));
          return new Response("data: [DONE]\n\n", {
            headers: { "content-type": "text/event-stream" }
          });
        }
      }
    );
    await stream.result();

    const requestBody = payloads[0]?.requestBody as {
      messages?: Array<Record<string, unknown>>;
    };
    expect(JSON.stringify(requestBody.messages)).toContain(
      "call_maomao_context_anchor"
    );
  });

  it.each(["gemini-3.1-pro", "deepseek-v4-pro"])(
    "keeps cloud route metadata and completions controls for %s",
    (family) => {
      const cloudConfig = {
        ...config,
        modelId: `openai-compatible:test-line::${family}`,
        requestModelId: family,
        reasoning: true
      };
      const { model } = buildProviderRuntime(cloudConfig);
      expect(model).toMatchObject({
        id: family,
        provider: "maomao",
        api: config.api,
        baseUrl: config.baseUrl,
        contextWindow: config.contextWindow,
        maxTokens: config.maxTokens,
        compat: {
          supportsStore: false,
          maxTokensField: "max_tokens",
          supportsReasoningEffort: true
        }
      });
      expect(model.compat).not.toHaveProperty("requiresToolResultName");
      if (family.startsWith("deepseek")) {
        expect(model.compat).toMatchObject({
          requiresReasoningContentOnAssistantMessages: true,
          thinkingFormat: "deepseek"
        });
      }
    }
  );

  it.each(["openai-completions", "openai-responses"] as const)(
    "parses %s SSE through the per-request Main credential bridge",
    async (api) => {
      const fetcher = vi.fn<typeof fetch>(async (input, init) => {
        expect(String(input)).toBe(
          "https://cloud.example.test/api/desktop/writing/llm"
        );
        const headers = new Headers(init?.headers);
        expect(headers.get("authorization")).toBe(
          "Bearer invalid-test-account-token"
        );
        expect(headers.get("x-team-id")).toBe("test-team");
        const body = JSON.parse(String(init?.body));
        expect(body).toMatchObject({
          action: "writing_generate",
          requestKind: "agent",
          deadlineMode: "client-controlled",
          timeoutMs: MAOMAO_WRITING_FALLBACK_TIMEOUT_MS,
          thinkingLevel: "off",
          requestBody: { model: config.modelId, stream: true }
        });
        expect(body.requestBody.tools).toHaveLength(1);
        expect(body).not.toHaveProperty("apiKey");
        if (api === "openai-completions") {
          expect(body.requestBody.messages).toBeDefined();
          const chunks = [
            {
              id: "test",
              choices: [
                {
                  index: 0,
                  delta: { role: "assistant", content: "OK" },
                  finish_reason: null
                }
              ]
            },
            {
              id: "test",
              choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
              usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 }
            }
          ];
          return new Response(
            chunks
              .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
              .join("") + "data: [DONE]\n\n",
            { headers: { "content-type": "text/event-stream" } }
          );
        }
        expect(body.requestBody.input).toBeDefined();
        expect(body.requestBody.tools).toMatchObject([
          {
            name: "lookup",
            strict: false,
            parameters: {
              required: ["id"],
              properties: { query: { type: "string" } }
            }
          }
        ]);
        const item = {
          type: "message",
          id: "msg-test",
          role: "assistant",
          status: "completed",
          content: [{ type: "output_text", text: "OK", annotations: [] }]
        };
        const chunks = [
          {
            type: "response.created",
            response: { id: "resp-test", status: "in_progress" }
          },
          {
            type: "response.output_item.added",
            output_index: 0,
            item: { ...item, content: [] }
          },
          {
            type: "response.content_part.added",
            output_index: 0,
            content_index: 0,
            part: { type: "output_text", text: "", annotations: [] }
          },
          {
            type: "response.output_text.delta",
            item_id: "msg-test",
            output_index: 0,
            content_index: 0,
            delta: "OK"
          },
          { type: "response.output_item.done", output_index: 0, item },
          {
            type: "response.completed",
            response: {
              id: "resp-test",
              status: "completed",
              output: [item],
              usage: { input_tokens: 3, output_tokens: 1, total_tokens: 4 }
            }
          }
        ];
        return new Response(
          chunks
            .map(
              (chunk) =>
                `event: ${chunk.type}\ndata: ${JSON.stringify(chunk)}\n\n`
            )
            .join(""),
          { headers: { "content-type": "text/event-stream" } }
        );
      });
      vi.stubGlobal("fetch", fetcher);
      const runtime = buildProviderRuntime(
        {
          ...config,
          api,
          cloudAuthSessionId: "00000000-0000-4000-8000-000000000001"
        },
        undefined,
        "off"
      );
      const stream = await withMaomaoCredentialProvider(
        async () => ({
          baseUrl: config.baseUrl,
          accessToken: config.apiKey,
          headers: config.cloudAuthHeaders
        }),
        () =>
          runtime.streamFn(runtime.model, {
            messages: [
              {
                role: "system",
                content: "Test assistant",
                timestamp: Date.now(),
                toolsAdded: [
                  {
                    name: "lookup",
                    description: "Lookup",
                    parameters: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        query: { type: "string" }
                      },
                      required: ["id"]
                    }
                  }
                ]
              },
              { role: "user", content: "Reply OK", timestamp: Date.now() }
            ]
          })
      );
      const result = await stream.result();
      expect(result, result.errorMessage).toMatchObject({ stopReason: "stop" });
      expect(result.content).toHaveLength(1);
      expect(result.content).toMatchObject([{ type: "text", text: "OK" }]);
      expect(result.usage.totalTokens).toBe(4);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  );

  it("rejects absent credentials and unexpected destinations before sending", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const send = createMaomaoWritingFetch(config, "", fetcher);
    await expect(
      send("https://cloud.example.test/chat/completions", {
        method: "POST",
        body: "{}"
      })
    ).rejects.toThrow("登录");
    await expect(
      send("https://other.example.test/chat/completions", {
        method: "POST",
        body: "{}"
      })
    ).rejects.toThrow("端点");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("delegates cancellation to caller signal instead of imposing a 180s wall-clock kill", async () => {
    vi.useFakeTimers();
    try {
      const controller = new AbortController();
      let capturedSignal: AbortSignal | undefined;
      let capturedBody: Record<string, unknown> | undefined;
      const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
        capturedSignal = init?.signal ?? undefined;
        capturedBody = JSON.parse(String(init?.body)) as Record<
          string,
          unknown
        >;
        return new Response("ok");
      });
      await createMaomaoWritingFetch(
        config,
        config.apiKey,
        fetcher
      )("https://cloud.example.test/chat/completions", {
        method: "POST",
        body: "{}",
        signal: controller.signal
      });
      expect(capturedBody).toMatchObject({
        deadlineMode: "client-controlled",
        timeoutMs: MAOMAO_WRITING_FALLBACK_TIMEOUT_MS
      });
      await vi.advanceTimersByTimeAsync(200_000);
      expect(capturedSignal?.aborted).toBe(false);
      controller.abort();
      expect(capturedSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops an already cancelled request before calling the cloud", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      expect(init?.signal?.aborted).toBe(true);
      throw new DOMException("Aborted", "AbortError");
    });
    await expect(
      createMaomaoWritingFetch(
        config,
        config.apiKey,
        fetcher
      )("https://cloud.example.test/chat/completions", {
        method: "POST",
        body: "{}",
        signal: controller.signal
      })
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("forwards explicit thinkingLevel in the cloud writing envelope", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response("ok");
    });
    await createMaomaoWritingFetch(
      config,
      config.apiKey,
      fetcher,
      "off"
    )("https://cloud.example.test/chat/completions", {
      method: "POST",
      body: "{}"
    });
    expect(capturedBody).toMatchObject({
      deadlineMode: "client-controlled",
      thinkingLevel: "off"
    });
  });
});
