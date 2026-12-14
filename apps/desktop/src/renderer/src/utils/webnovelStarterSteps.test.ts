// @vitest-environment deepwrite-renderer
import { describe, expect, it } from "vitest";
import { i18n } from "../i18n";
import { webnovelStarterGuide } from "./webnovelStarterPrompts";
import { webnovelStarterGuide as labels } from "./webnovelStarterSteps";
import { webnovelDailyWorkflowPrompts } from "./webnovelOnboardingPrompts";

describe("author-led opening", () => {
  it.each(["zh-CN", "en-US"] as const)(
    "keeps %s labels, instructions and native storage aligned",
    (locale) => {
      i18n.global.locale.value = locale;
      const guide = webnovelStarterGuide("Test", "Fiction", "long");
      expect(guide.steps.map((step) => step.title)).toEqual(
        labels().steps.map((step) => step.title)
      );
      expect(guide.subtitle).toContain(
        locale === "zh-CN"
          ? "可随时跳转或回看"
          : "Skip ahead or revisit anytime"
      );
      expect(guide.steps[0]?.prompt).toContain(
        locale === "zh-CN" ? "不知道" : "don't know"
      );
      expect(guide.steps[0]?.prompt).toContain("ask_user_question");
      const text = guide.steps.map((step) => step.prompt).join("\n");
      expect(text).not.toMatch(
        /1\s*触发\s*\+|1 trigger \+|25\/75|≤35%|>=65%|3–5 名核心人物|60 字贴脸/u
      );
      expect(text).toContain(
        locale === "zh-CN" ? "没有金手指" : "no special advantage"
      );
      expect(text).toContain(locale === "zh-CN" ? "无限制" : "unlimited");
      expect(text).toContain(
        locale === "zh-CN" ? "多种能力" : "multiple abilities"
      );
      const storage = guide.steps[2].prompt;
      for (const value of ["book_line", "AGENTS.md", "content"])
        expect(storage).toContain(value);
      expect(storage).toContain(
        locale === "zh-CN" ? "原生人物" : "native character"
      );
      expect(storage).toContain(locale === "zh-CN" ? "待审批" : "pending");
      expect(guide.steps[3].prompt).toContain(
        locale === "zh-CN" ? "不预写逐句台词" : "not exact lines"
      );
      expect(guide.steps[4].prompt).toContain(
        locale === "zh-CN" ? "有前章时才读" : "only if one exists"
      );
      expect(guide.steps[4].prompt).toContain(
        locale === "zh-CN"
          ? "不自动追加去AI味重写"
          : "without an automatic anti-AI rewrite"
      );
    }
  );
  it.each(["zh-CN", "en-US"] as const)(
    "uses reader experience only for long chapter cards in %s",
    (locale) => {
      const chapter = (type: "long" | "short") =>
        webnovelDailyWorkflowPrompts(locale, type).find(
          (item) => item.id === "chapter_card"
        )!.prompt;
      const label =
        locale === "zh-CN"
          ? "第七项「读者体验」"
          : "seventh field, Reader experience";
      expect(chapter("long")).toContain(label);
      expect(chapter("short")).not.toContain(label);
    }
  );
  it("keeps long-book storage and rolling guidance out of short-story creation", () => {
    i18n.global.locale.value = "zh-CN";
    const guide = webnovelStarterGuide("Test", "Fiction", "short");
    expect(guide.steps[2].prompt).toContain("本短篇已有的人物与剧情阶段");
    expect(guide.steps.map((step) => step.prompt).join("\n")).not.toContain(
      "book_line"
    );
    expect(webnovelDailyWorkflowPrompts("zh-CN", "short")).toHaveLength(4);
    const long = webnovelDailyWorkflowPrompts("zh-CN", "long");
    expect(long.map((item) => item.id)).toContain("book_plan");
    expect(long.map((item) => item.id)).toContain("rolling_plan");
    const rolling = long.find((item) => item.id === "rolling_plan")!.prompt;
    expect(rolling).toContain("强烈建议在黄金三章后规划后续十章剧情");
    expect(rolling).toContain("若作者明确暂缓规划并要求写正文，尊重决定继续");
    expect(rolling).not.toContain("保存十章规划后，才能继续写正文");
  });
});
