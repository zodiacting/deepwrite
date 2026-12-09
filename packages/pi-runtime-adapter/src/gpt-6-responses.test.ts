import type { Api, Context, Model } from "@earendil-works/pi-ai";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { describe, expect, it } from "vitest";
import {
  documentExecutor,
  fixtureWorldbuildingIndex,
  longTools
} from "./long-agent-tools.test-support";
import { resolveOpenAIResponsesCompat } from "./provider-completions-compat";
import { buildProviderRuntime } from "./provider-runtime";
import { buildShortWorkspaceTools } from "./short-agent-tools";
import {
  resultText,
  shortProfile,
  shortWorkspace,
  toolByName
} from "./short-agent-tools.test-support";

function modelConfig(
  provider = "openai",
  modelId = "gpt-6-astra"
): AgentProviderRuntimeConfig {
  return {
    id: "gpt-6-test",
    label: "GPT-6 test",
    provider,
    modelId,
    api: "openai-responses",
    baseUrl: "https://models.example.test/v1",
    apiKey: "invalid-test-key",
    reasoning: true,
    defaultThinkingLevel: "high",
    thinkingLevelOptions: ["low", "medium", "high", "xhigh", "max"],
    temperatureOptions: [0.2, 0.7, 1.2]
  };
}

function worldbuildingDeleteTool() {
  const index = fixtureWorldbuildingIndex();
  return toolByName(
    longTools({ index, executor: documentExecutor(index) }),
    "delete"
  );
}

async function captureResponsesPayload(
  { model, streamFn }: ReturnType<typeof buildProviderRuntime>,
  context: Context
): Promise<unknown> {
  let payload: unknown;
  const stream = await streamFn(model, context, {
    reasoning: "high",
    onPayload(value) {
      payload = value;
      throw new Error("Test captured payload before network request.");
    }
  });
  await stream.result();
  return payload;
}

describe("resolveOpenAIResponsesCompat", () => {
  const responsesBuiltin: Model<"openai-responses"> = {
    id: "test-model",
    name: "Test model",
    api: "openai-responses",
    provider: "openai",
    baseUrl: "https://models.example.test/v1",
    reasoning: true,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 8192,
    maxTokens: 1024
  };
  const completionsBuiltin: Model<"openai-completions"> = {
    ...responsesBuiltin,
    api: "openai-completions",
    provider: "xai",
    compat: { supportsStrictMode: false, supportsStore: false }
  };

  it.each<
    [
      string,
      string,
      Model<Api> | undefined,
      Model<"openai-responses">["compat"]
    ]
  >([
    [
      "preserves an explicit false",
      "maomao",
      { ...responsesBuiltin, compat: { supportsStrictMode: false } },
      { supportsStrictMode: false }
    ],
    [
      "infers support for OpenAI",
      "openai",
      responsesBuiltin,
      { supportsStrictMode: true }
    ],
    [
      "infers support for Maomao",
      "maomao",
      undefined,
      { supportsStrictMode: true }
    ],
    [
      "infers support for custom routes",
      "custom",
      undefined,
      { supportsStrictMode: true }
    ],
    [
      "ignores a Completions builtin",
      "custom",
      completionsBuiltin,
      { supportsStrictMode: true }
    ],
    [
      "infers support for uppercase Maomao",
      "MAOMAO",
      undefined,
      { supportsStrictMode: true }
    ],
    ["omits support for uppercase xAI", "XAI", undefined, undefined],
    ["omits support for Meta", "meta", undefined, undefined],
    [
      "omits support for GitHub Copilot",
      "github-copilot",
      undefined,
      undefined
    ],
    ["omits support for OpenCode", "opencode", undefined, undefined],
    ["omits support for OpenCode Go", "opencode-go", undefined, undefined],
    [
      "preserves xAI compatibility on a custom route",
      "custom",
      {
        ...responsesBuiltin,
        provider: "xai",
        compat: { supportsLongCacheRetention: false }
      },
      { supportsLongCacheRetention: false }
    ],
    [
      "omits support on Maomao when its Responses builtin is xAI",
      "maomao",
      { ...responsesBuiltin, provider: "xai" },
      undefined
    ]
  ])("%s", (_scenario, provider, builtin, expected) => {
    expect(
      resolveOpenAIResponsesCompat(modelConfig(provider), builtin)
    ).toEqual(expected);
  });
});

describe("GPT-6 Responses compatibility", () => {
  it.each([
    ["maomao", "openai-responses:test-line::gpt-5.6-sol"],
    ["maomao", "openai-responses:test-line::gpt-5.6-sol-response"],
    ["maomao", "openai-responses:test-line::gpt-5.4"],
    ["custom", "gpt-5.6-sol"],
    ["custom", "gpt-5.6-terra"],
    ["custom", "gpt-5.6-luna"],
    ["custom", "gpt-5.4"],
    ["openai", "gpt-6.2-sol"]
  ])("keeps delete arguments optional for %s/%s", async (provider, modelId) => {
    const payload = await captureResponsesPayload(
      buildProviderRuntime(modelConfig(provider, modelId)),
      {
        messages: [{ role: "user", content: "Delete the item.", timestamp: 0 }],
        tools: [worldbuildingDeleteTool()]
      }
    );
    expect(payload).toMatchObject({
      model: modelId,
      tools: [
        {
          type: "function",
          name: "delete",
          strict: false,
          parameters: {
            required: ["id"],
            properties: {
              document: expect.any(Object),
              chapter_id: expect.any(Object),
              summary: expect.any(Object)
            }
          }
        }
      ]
    });
  });

  it("proposes deleting a worldbuilding item by ID and rejects document targeting", async () => {
    const remove = worldbuildingDeleteTool();
    await expect(
      remove.execute("invalid-delete", {
        id: "worlditem_memory",
        document: "card"
      })
    ).rejects.toThrow("世界观条目不接受 document 参数。");
    const result = await remove.execute("delete-item", {
      id: "worlditem_memory"
    });
    expect(result.details).toMatchObject({
      kind: "long-mutation-proposal",
      batch: {
        operations: [
          { type: "worldbuildingItem.delete", id: "worlditem_memory" }
        ]
      }
    });
  });

  it("uses the system role when developer role support is disabled", async () => {
    const runtime = buildProviderRuntime({
      ...modelConfig("maomao", "openai-responses:test-line::gpt-5.6-sol"),
      reasoning: true,
      supportsDeveloperRole: false
    });
    const payload = await captureResponsesPayload(runtime, {
      messages: [
        { role: "system", content: "Test assistant", timestamp: 0 },
        { role: "user", content: "Reply OK", timestamp: 0 }
      ]
    });
    expect(payload).toHaveProperty("input.0.role", "system");
  });

  it("preserves Grok Responses compatibility and omits strict", async () => {
    const runtime = buildProviderRuntime(modelConfig("xai", "grok-4.6"));
    expect(runtime.model.compat).toEqual({ supportsLongCacheRetention: false });
    const payload = await captureResponsesPayload(runtime, {
      messages: [{ role: "user", content: "Delete the item.", timestamp: 0 }],
      tools: [worldbuildingDeleteTool()]
    });
    expect(payload).toHaveProperty("tools.0.name", "delete");
    expect(payload).not.toHaveProperty("tools.0.strict");
  });

  it.each([
    ["openai", "gpt-6-astra"],
    ["openai", "gpt-6.1-sol"],
    ["openai", "gpt-6-sol"],
    ["openai", "gpt-6-luna"],
    ["custom", "gpt-6-astra"],
    ["custom", "gpt-6-astra-routed"],
    ["custom", "gateway-gpt-6-astra"],
    ["custom", "gpt-6.1-sol-routed"],
    ["custom", "gpt-6-sol-routed"],
    ["custom", "gateway-gpt-6-luna"]
  ])("keeps read arguments optional for %s/%s", async (provider, modelId) => {
    const read = toolByName(
      buildShortWorkspaceTools({
        workspace: shortWorkspace(),
        profile: shortProfile()
      }),
      "read"
    );
    const originalParameters = structuredClone(read.parameters);
    const { model, streamFn } = buildProviderRuntime(
      modelConfig(provider, modelId)
    );
    let payload: unknown;
    const stream = await streamFn(
      model,
      {
        messages: [
          {
            role: "user",
            content: "Read the character overview.",
            timestamp: 0
          }
        ],
        tools: [read]
      },
      {
        reasoning: "high",
        onPayload(value) {
          payload = value;
          throw new Error("Test captured payload before network request.");
        }
      }
    );
    await stream.result();

    expect(payload).toMatchObject({
      model: modelId,
      tools: [
        {
          name: "read",
          strict: false,
          parameters: {
            required: ["kind", "id"],
            properties: {
              section_scope: { type: "string", enum: ["directory"] }
            }
          }
        }
      ],
      reasoning: { effort: "high" }
    });
    expect(read.parameters).toEqual(originalParameters);
    expect(
      resultText(
        await read.execute("read-overview", {
          kind: "character_overview",
          id: "character_design"
        })
      )
    ).toContain("kind: character_overview");
    await expect(
      read.execute("legacy-whole-manuscript", {
        kind: "draft",
        id: "draft",
        section_scope: "all_sections"
      })
    ).rejects.toThrow("请按小节读取受影响正文");
  });

  it.each(["gpt-6-astra", "gpt-6-sol", "gpt-6-luna"])(
    "uses Astra-equivalent capacity and reasoning metadata for %s while preserving overrides",
    (modelId) => {
      const config = modelConfig("custom", modelId);
      expect(buildProviderRuntime(config).model).toMatchObject({
        contextWindow: 272_000,
        maxTokens: 128_000,
        input: ["text", "image"],
        compat: { supportsStrictMode: true },
        thinkingLevelMap: {
          off: null,
          minimal: null,
          low: "low",
          medium: "medium",
          high: "high",
          xhigh: "xhigh",
          max: "max"
        }
      });
      expect(
        buildProviderRuntime({
          ...config,
          contextWindow: 500_000,
          maxTokens: 64_000
        }).model
      ).toMatchObject({ contextWindow: 500_000, maxTokens: 64_000 });
    }
  );

  it.each([
    ["openai", "gpt-6.1-sol"],
    ["custom", "gpt-6.1-sol-routed"]
  ])(
    "uses GPT-6.1 Sol capacity and reasoning metadata for %s/%s",
    (provider, modelId) => {
      const config = modelConfig(provider, modelId);
      expect(buildProviderRuntime(config).model).toMatchObject({
        id: modelId,
        contextWindow: provider === "openai" ? 272_000 : 1_050_000,
        maxTokens: 128_000,
        input: ["text", "image"],
        compat: { supportsStrictMode: true },
        thinkingLevelMap: {
          off: null,
          minimal: null,
          low: "low",
          medium: "medium",
          high: "high",
          xhigh: "xhigh",
          max: "max"
        }
      });
      expect(
        buildProviderRuntime({
          ...config,
          contextWindow: 500_000,
          maxTokens: 64_000
        }).model
      ).toMatchObject({ contextWindow: 500_000, maxTokens: 64_000 });
    }
  );
});
