import { getBuiltinModels } from "@earendil-works/pi-ai/providers/all";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";

// Use the pinned catalog for native-host checks. All requests use captureFetch.
export function nativeIdentity(
  provider: "openai" | "anthropic",
  modelId: string
) {
  const model = getBuiltinModels(provider).find((item) => item.id === modelId);
  if (!model)
    throw new Error(`Missing catalog fixture: ${provider}/${modelId}`);
  return { provider, modelId, baseUrl: model.baseUrl };
}

export function providerFixture(
  api: AgentProviderRuntimeConfig["api"],
  gemini = false,
  identity: Partial<
    Pick<AgentProviderRuntimeConfig, "provider" | "modelId" | "baseUrl">
  > = {}
): AgentProviderRuntimeConfig {
  return {
    id: "fixture",
    label: "fixture",
    api,
    modelId: identity.modelId ?? (gemini ? "gemini-2.5-test" : "test-model"),
    provider: identity.provider ?? "test",
    baseUrl: identity.baseUrl ?? "https://provider.example.test",
    apiKey: "sk-invalid-test-key",
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["low"],
    temperatureOptions: [0.1, 0.7, 1]
  };
}
export function captureFetch(
  record: (raw: string) => void
): typeof globalThis.fetch {
  return async (_, init) => {
    record(String(init?.body));
    return new Response('{"error":{"message":"test stop"}}', {
      status: 400,
      headers: { "content-type": "application/json" }
    });
  };
}
