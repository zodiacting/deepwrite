// @vitest-environment deepwrite-renderer
import { describe, expect, it } from "vitest";
import { i18n } from "../i18n";
import { webnovelStarterGuide } from "./webnovelStarterSteps";

describe("webnovelStarterGuide", () => {
  it("builds title- and genre-specific Chinese steps with the mandatory gate", () => {
    i18n.global.locale.value = "zh-CN";
    const guide = webnovelStarterGuide("雨夜来信", "悬疑");
    expect(guide.steps.map((step) => step.title)).toEqual([
      "定卖点与黄金三章大纲",
      "拆第 1 章五拍章纲",
      "写第 1 章正文（自动审修润色）"
    ]);
    expect(guide.steps[0].prompt).toContain("雨夜来信");
    expect(guide.steps[0].prompt).toContain("悬疑");
    expect(guide.steps[0].prompt).toContain("3 个差异化卖点方向");
    expect(guide.steps[1].prompt).toContain("至少 40%");
    expect(guide.steps[1].prompt).toContain("1 个核心冲突");
    expect(guide.steps[2].prompt).toContain("自动调用 04");
    expect(guide.steps[2].prompt).toContain("03 定向润色一轮");
    expect(guide.steps[2].prompt).toContain("单主创模式");
  });

  it("provides an equivalent English guide", () => {
    i18n.global.locale.value = "en-US";
    const guide = webnovelStarterGuide("Rain Letter", "Suspense");
    expect(guide.subtitle).toContain("Automatic reader review");
    expect(guide.steps[0].prompt).toContain("Rain Letter");
    expect(guide.steps[0].prompt).toContain("Suspense");
    expect(guide.steps[1].prompt).toContain("at least 40%");
    expect(guide.steps[2].prompt).toContain("automatically invoke 04");
    expect(guide.steps[2].prompt).toContain("one targeted polish round");
    expect(guide.steps[2].prompt).toContain("single-agent mode");
  });
});
