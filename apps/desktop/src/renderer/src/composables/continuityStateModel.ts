import type { ModelConfig } from "@maomaoxiezuo/contracts";

export function resolveContinuityStateModel(input: {
  configuredModelId: string;
  defaultModelId: string;
  models: readonly ModelConfig[];
}): ModelConfig | undefined {
  const available = input.models.filter((model) => model.enabled !== false);
  const explicitId = input.configuredModelId.trim();
  if (explicitId) {
    const explicit = available.find(({ id }) => id === explicitId);
    if (explicit) return explicit;
  }
  const deepSeek = available.find(
    ({ provider, modelId, label }) => /deepseek/i.test([provider,modelId,label].join(" "))
  );
  if (deepSeek) return deepSeek;
  return (
    available.find(({ id }) => id === input.defaultModelId) ?? available[0]
  );
}
