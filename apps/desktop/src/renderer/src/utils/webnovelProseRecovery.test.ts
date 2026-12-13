import { getCreateBookWebnovelPresetText } from "./createBookWebnovelPresetText";
import { describe, expect, it } from "vitest";
import {
  webnovelDailyWorkflowPrompts,
  webnovelOnboardingPrompt,
  webnovelTrackPresetBody
} from "./webnovelOnboardingPrompts";
import { webnovelStarterGuide } from "./webnovelStarterPrompts";
import { buildWebnovelPolishPrompt } from "./webnovelPolishPrompts";

describe("prose recovery across entry points", () => {
  it.each(["zh-CN", "en-US"] as const)(
    "removes rewriting and geometry quotas from %s draft shortcuts",
    (locale) => {
      const daily = webnovelDailyWorkflowPrompts(locale).filter(
        (p) => p.id === "slow_draft"
      );
      const text = [
        ...daily.map((p) => p.prompt),
        webnovelOnboardingPrompt(locale, "starterTwo")
      ].join("\n");
      expect(text).not.toMatch(
        /10[–-]35|≥50|>=50|S9|65%|targeted polish pass/u
      );
      expect(text).toContain(
        locale === "zh-CN"
          ? "不自动追加去AI味重写"
          : "without an automatic anti-AI rewrite"
      );
    }
  );
  it("makes all newly saved track presets suggestions without reaction quotas", () => {
    for (const id of [
      "fanqie_fast",
      "craft_farming",
      "brainhole_light",
      "qidian_serial",
      "female_emotion",
      "short_twist"
    ] as const) {
      for (const locale of ["zh-CN", "en-US"] as const) {
        const text = webnovelTrackPresetBody(locale, id);
        expect(text).not.toMatch(/主力段落|段均|≥65%|>=65%|≤35%|<=35%/u);
      }
    }
  });
  it("chapter one delivers prose without a second style rewrite", () => {
    const last = webnovelStarterGuide("测试作品", "玄幻").steps[4]!;
    expect(last.prompt).toContain("不自动追加去AI味重写");
    expect(last.prompt).not.toMatch(/10[–-]35|完成一轮定向润色|修复 P0 后/u);
  });
  it("manual polish remains local and preserves psychological narration", () => {
    const prompt = buildWebnovelPolishPrompt("de_ai_voice", {
      selectedText: "他想了一会儿，决定先等消息。"
    });
    expect(prompt).toContain("心理、因果");
    expect(prompt).toContain("不按字数拆段");
    expect(prompt).toContain("未经作者审批保存");
    expect(prompt).not.toContain("S9 上限");
  });
});

it("keeps the creation summary consistent with on-request revision", () => {
  const summary = getCreateBookWebnovelPresetText().autoSummary("玄幻", true);
  expect(summary).toContain("可选方向");
  expect(summary).not.toContain("自动追读审稿润色");
});
