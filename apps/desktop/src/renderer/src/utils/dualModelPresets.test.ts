import { describe, expect, it } from "vitest";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import {
  defaultSlotForDualModel,
  detectDualModelPreset,
  dualModelPresetText,
  isLightweightDraftingModel,
  pickClosestTemperature,
  pickThinking,
  resolveDualModelPreset
} from "./dualModelPresets";

const model: ModelConfig = {
  id: "fiction-model",
  label: "写作模型",
  provider: "openai",
  modelId: "fiction-v1",
  api: "openai-completions",
  baseUrl: "https://example.test/v1",
  reasoning: true,
  defaultThinkingLevel: "medium",
  thinkingLevelOptions: ["low", "medium", "high"],
  temperatureOptions: [0.2, 0.7, 1],
  hasApiKey: true,
  managedBy: "maomao-writing"
};

describe("dualModelPresets", () => {
  it("chooses a closest supported temperature and avoids values above 1.05 for low targets", () => {
    expect(pickClosestTemperature([0.2, 0.7, 1], 0.9)).toBe(1);
    expect(pickClosestTemperature([0.8, 1.1], 1)).toBe(0.8);
    expect(pickClosestTemperature([0.2, 0.7], 0.9)).toBe(0.7);
    expect(pickClosestTemperature([], 0.9)).toBeUndefined();
  });

  it("picks preferred thinking levels, with off always available", () => {
    expect(pickThinking(["low", "high"], ["medium", "high"], "low")).toBe(
      "high"
    );
    expect(pickThinking(["high"], ["off", "low"], "high")).toBe("off");
  });

  it("resolves recommended defaults and drafting variants deterministically", () => {
    expect(defaultSlotForDualModel("planning", model)).toEqual({
      thinkingLevel: "high"
    });
    expect(defaultSlotForDualModel("drafting", model)).toEqual({
      thinkingLevel: "off",
      temperature: 1
    });
    expect(resolveDualModelPreset("drafting", "steady", model)).toEqual({
      thinkingLevel: "off",
      temperature: 0.7
    });
    expect(resolveDualModelPreset("drafting", "logic", model)).toEqual({
      thinkingLevel: "low"
    });
  });

  it("detects a preset only when the current values match it", () => {
    expect(
      detectDualModelPreset("planning", { thinkingLevel: "high" }, model)
    ).toBe("deep");
    expect(
      detectDualModelPreset(
        "drafting",
        { thinkingLevel: "off", temperature: 0.7 },
        model
      )
    ).toBe("steady");
    expect(
      detectDualModelPreset(
        "drafting",
        { thinkingLevel: "low", temperature: 0.7 },
        model
      )
    ).toBe("logic");
    expect(
      detectDualModelPreset(
        "drafting",
        { thinkingLevel: "off", temperature: 0.2 },
        model
      )
    ).toBe("custom");
  });

  it("localizes preset labels and lightweight model guidance", () => {
    const chinese = dualModelPresetText("zh-CN");
    expect(chinese.planning[0]?.label).toBe("深度推演（推荐）");
    expect(chinese.drafting[0]?.label).toBe("网文情绪拉满（推荐）");
    expect(chinese.presetLabel).toBe("参数预设");
    expect(chinese.lightweightDraftingWarning).toContain("检测到轻量快模型");
    expect(dualModelPresetText("en-US").presetLabel).toBe("Preset");
  });

  it("flags lightweight drafting models by token boundaries", () => {
    expect(
      isLightweightDraftingModel({ id: "gemini-2.5-flash", name: "Gemini" })
    ).toBe(true);
    expect(isLightweightDraftingModel({ id: "gpt-4o-mini", name: "GPT" })).toBe(
      true
    );
    expect(
      isLightweightDraftingModel({ id: "claude-sonnet", name: "Claude" })
    ).toBe(false);
    expect(isLightweightDraftingModel(null)).toBe(false);
  });
});
