import { describe, expect, it } from "vitest";
import { resolveContinuityStateModel } from "./continuityStateModel";
import type { ModelConfig } from "@maomaoxiezuo/contracts";

function model(id: string, provider: string, enabled?: boolean): ModelConfig {
  return {
    id,
    label: id,
    provider,
    modelId: id,
    api: "openai-completions",
    baseUrl: "https://example.com/v1",
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["minimal"],
    temperatureOptions: [0.1, 0.7, 1],
    hasApiKey: true,
    ...(enabled === undefined ? {} : { enabled })
  };
}

describe("resolveContinuityStateModel", () => {
  it("honors a configured choice before the automatic strategy", () => {
    const selected = model("chosen", "custom");
    expect(
      resolveContinuityStateModel({
        configuredModelId: "chosen",
        defaultModelId: "writer",
        models: [model("deepseek", "DeepSeek"), selected]
      })
    ).toBe(selected);
  });

  it("prefers an enabled DeepSeek model, then falls back to writing model", () => {
    expect(
      resolveContinuityStateModel({
        configuredModelId: "",
        defaultModelId: "writer",
        models: [model("writer", "custom"), model("deepseek", "deepseek")]
      })?.id
    ).toBe("deepseek");
    expect(
      resolveContinuityStateModel({
        configuredModelId: "missing",
        defaultModelId: "writer",
        models: [model("writer", "custom"), model("disabled", "deepseek", false)]
      })?.id
    ).toBe("writer");
  });

  it("returns no model when none is configured", () => {
    expect(
      resolveContinuityStateModel({
        configuredModelId: "missing",
        defaultModelId: "missing",
        models: []
      })
    ).toBeUndefined();
  });
});
