import type { ModelConfig, ModelSettings } from "@maomaoxiezuo/contracts";

export function selectableModels(
  models: readonly ModelConfig[]
): ModelConfig[] {
  return models.filter(
    (model) => model.managedBy === "maomao-writing" && model.enabled !== false
  );
}

export function selectableModelSettings(
  settings: ModelSettings
): ModelSettings {
  const models = selectableModels(settings.models);
  if (
    models.length === settings.models.length &&
    models.some((model) => model.id === settings.defaultModelId)
  ) {
    return settings;
  }
  return {
    ...settings,
    models,
    defaultModelId: models.some((model) => model.id === settings.defaultModelId)
      ? settings.defaultModelId
      : (models[0]?.id ?? "")
  };
}
