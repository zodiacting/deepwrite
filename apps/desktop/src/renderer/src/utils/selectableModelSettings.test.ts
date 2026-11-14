import { describe, expect, it } from "vitest";
import type { ModelConfig, ModelSettings } from "@maomaoxiezuo/contracts";
import { selectableModelSettings } from "./selectableModelSettings";

function model(
  id: string,
  enabled?: boolean,
  managedBy: ModelConfig["managedBy"] | null = "maomao-writing"
): ModelConfig {
  return {
    id,
    label: id,
    provider: "example",
    modelId: id,
    api: "openai-completions",
    baseUrl: "https://models.example.test/v1",
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["low"],
    temperatureOptions: [0.1, 0.7, 1],
    hasApiKey: true,
    ...(managedBy ? { managedBy } : {}),
    ...(enabled === undefined ? {} : { enabled })
  };
}

describe("selectableModelSettings", () => {
  it("keeps only enabled cloud models and repairs their default", () => {
    const disabled = model("cloud-disabled", false);
    const custom = model("local-custom", true, null);
    const settings: ModelSettings = {
      models: [disabled, custom],
      defaultModelId: disabled.id
    };

    expect(selectableModelSettings(settings)).toEqual({
      ...settings,
      models: [],
      defaultModelId: ""
    });
  });

  it("preserves the original snapshot when nothing is filtered", () => {
    const settings: ModelSettings = {
      models: [model("cloud")],
      defaultModelId: "cloud"
    };
    expect(selectableModelSettings(settings)).toBe(settings);
  });
});
