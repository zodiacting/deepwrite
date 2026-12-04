// @vitest-environment deepwrite-renderer
import { describe, expect, it } from "vitest";
import { i18n } from "../i18n";
import {
  webnovelDailyWorkflowPrompts,
  webnovelOnboardingPrompt
} from "./webnovelOnboardingPrompts";
import { webnovelStarterGuide } from "./webnovelStarterPrompts";

describe("webnovelStarterGuide", () => {
  it.each(["zh-CN", "en-US"] as const)(
    "keeps the %s starter, onboarding, and daily messages free of competing genre examples",
    (language) => {
      const locale = i18n.global.locale;
      const previous = locale.value;
      locale.value = language;
      try {
        const guide = webnovelStarterGuide("Alpha", "Fiction");
        const onboarding = (
          ["starterOne", "starterTwo", "starterThree"] as const
        ).map((key) => webnovelOnboardingPrompt(language, key));
        const daily = webnovelDailyWorkflowPrompts(language);
        for (const prompt of [
          ...guide.steps.map(({ prompt }) => prompt),
          ...onboarding,
          ...daily.map(({ prompt }) => prompt)
        ]) {
          expect(prompt).toContain("AGENTS.md");
          expect(prompt).toMatch(/题材套件|genre suite/u);
          expect(prompt).toMatch(/受众频道|readership/u);
          expect(prompt).toMatch(/赛道预设|pacing preset/u);
          expect(prompt).toMatch(/文风锚点|style anchor/u);
          expect(prompt).not.toMatch(
            /修仙种田|古代种田|女频玄幻|都市玄学|快穿|星际|无限流|民俗|追妻|historical homesteading|cultivation farming|eastern fantasy|quick transmigration|interstellar|infinite flow/iu
          );
        }
      } finally {
        locale.value = previous;
      }
    }
  );

  it("builds title- and genre-specific Chinese steps with the mandatory gate", () => {
    i18n.global.locale.value = "zh-CN";
    const guide = webnovelStarterGuide("雨夜来信", "悬疑");
    expect(guide.steps.map((step) => step.title)).toEqual([
      "定故事框架",
      "定核心人设",
      "定黄金三章并落盘",
      "拆第 1 章章卡",
      "写第 1 章正文"
    ]);
    expect(guide.steps[0].prompt).toContain("雨夜来信");
    expect(guide.steps[0].prompt).toContain("悬疑");
    expect(guide.steps[0].prompt).toContain("只定故事框架");
    expect(guide.steps[0].prompt).toContain("ask_user_question");
    expect(guide.steps[0].prompt).toContain("3 个精炼的差异化故事框架方向");
    expect(guide.steps[0].description).toBe(
      "选项对齐频道与开篇引擎，先定卖点与金手指"
    );
    expect(guide.steps[0].prompt).toContain(
      "第一轮先不要生成完整卖点方案、人设卡、黄金三章大纲或正文"
    );
    expect(guide.steps[0].prompt).toContain("“全权交给团队”/“直接抽卡”");
    expect(guide.steps[0].prompt).toContain("本步严禁展开完整人设");
    expect(guide.steps[0].prompt).toContain(
      "1 个明确触发条件 + 1 个直观效果 + 1 个简单限制/边界"
    );
    expect(guide.steps[1].prompt).toContain("只定核心人设");
    expect(guide.steps[1].prompt).toContain("3–5 名核心人物");
    expect(guide.steps[1].prompt).toContain("暂不落盘文件");
    expect(guide.steps[1].prompt).toContain("ask_user_question");
    expect(guide.steps[2].prompt).toContain("定黄金三章骨架并统一落盘");
    expect(guide.steps[2].prompt).toContain("先不要调用写入工具落盘");
    expect(guide.steps[2].prompt).toContain("ask_user_question");
    expect(guide.steps[2].prompt).toContain('output_kind: "landing"');
    expect(guide.steps[3].prompt).toContain("约 40%–50%");
    expect(guide.steps[3].prompt).toContain("1 个核心冲突");
    expect(guide.steps[3].prompt).toContain("单章信息预算");
    expect(guide.steps[3].prompt).toContain("2–3 人（至多 4 人）");
    expect(guide.steps[3].prompt).toContain("弹性节奏参考");
    expect(guide.steps[3].prompt).toContain("先剧透底牌");
    expect(guide.steps[3].prompt).toContain("最后约 200 字突然跨场景跳场");
    expect(guide.steps[3].prompt).toContain("ask_user_question");
    expect(guide.steps[4].prompt).toContain("自动调用 04");
    expect(guide.steps[4].prompt).toContain("03 定向润色一轮");
    expect(guide.steps[4].prompt).toContain("番茄大白话与去AI味");
    expect(guide.steps[4].prompt).toContain("单主创模式");
    expect(guide.steps[4].prompt).toContain("不跳入他人内心");
  });

  it("provides an equivalent English guide", () => {
    i18n.global.locale.value = "en-US";
    const guide = webnovelStarterGuide("Rain Letter", "Suspense");
    expect(guide.subtitle).toContain("5-step setup");
    expect(guide.steps.map((step) => step.title)).toEqual([
      "Story frame",
      "Core cast",
      "3-ch outline & save",
      "Ch.1 beat card",
      "Write chapter 1"
    ]);
    expect(guide.steps[0].prompt).toContain("Rain Letter");
    expect(guide.steps[0].prompt).toContain("Suspense");
    expect(guide.steps[0].description).toBe(
      "Pick hook, premise & engine via choices"
    );
    expect(guide.steps[0].prompt).toContain("Story frame only");
    expect(guide.steps[0].prompt).toContain("ask_user_question");
    expect(guide.steps[0].prompt).toContain(
      "do NOT generate full pitch options, character sheets, an outline, or prose"
    );
    expect(guide.steps[0].prompt).toContain("leave it all to the team");
    expect(guide.steps[0].prompt).toContain(
      "3 concise, distinct story-frame directions"
    );
    expect(guide.steps[0].prompt).toContain(
      "1 clear trigger + 1 intuitive effect + 1 simple limit/boundary"
    );
    expect(guide.steps[1].prompt).toContain("Core cast only");
    expect(guide.steps[1].prompt).toContain("3–5 core characters");
    expect(guide.steps[1].prompt).toContain("do NOT save files yet");
    expect(guide.steps[1].prompt).toContain("ask_user_question");
    expect(guide.steps[2].prompt).toContain(
      "Golden-three outline & batch save"
    );
    expect(guide.steps[2].prompt).toContain(
      "do NOT save files before I approve"
    );
    expect(guide.steps[2].prompt).toContain("ask_user_question");
    expect(guide.steps[2].prompt).toContain('output_kind: "landing"');
    expect(guide.steps[3].prompt).toContain("~40%–50%");
    expect(guide.steps[3].prompt).toContain("tight information budget");
    expect(guide.steps[3].prompt).toContain("2–3 named cast (max 4)");
    expect(guide.steps[3].prompt).toContain("flexible pacing reference");
    expect(guide.steps[3].prompt).toContain("pre-spoiling the trump card");
    expect(guide.steps[3].prompt).toContain(
      "last-200-char scene teleportation"
    );
    expect(guide.steps[3].prompt).toContain("ask_user_question");
    expect(guide.steps[4].prompt).toContain("automatically invoke 04");
    expect(guide.steps[4].prompt).toContain("one targeted polish round");
    expect(guide.steps[4].prompt).toContain("single-agent mode");
    expect(guide.steps[4].prompt).toContain("no mid-scene head-hopping");
  });
});
