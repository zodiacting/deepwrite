import { describe, expect, it } from "vitest";
import {
  WEBNOVEL_POLISH_ACTIONS,
  buildWebnovelPolishPrompt,
  webnovelEndingExcerpt
} from "./webnovelPolishPrompts";
describe("web novel polish prompts", () => {
  it.each(
    WEBNOVEL_POLISH_ACTIONS.filter((action) => action !== "set_style_anchor")
  )(
    "scopes %s to quoted text, confirmed facts and local approval diffs",
    (action) => {
      const prompt = buildWebnovelPolishPrompt(action, {
        selectedText: "“别走。”\n她拉住门。"
      });
      expect(prompt).toContain(JSON.stringify("“别走。”\n她拉住门。"));
      for (const rule of [
        "replacements",
        "完整读取",
        "未选中的段落",
        "审批",
        "知情边界"
      ])
        expect(prompt).toContain(rule);
    }
  );
  it.each(WEBNOVEL_POLISH_ACTIONS)(
    "provides CJK-free English for %s",
    (action) => {
      const prompt = buildWebnovelPolishPrompt(action, {
        selectedText: "Stay here.",
        locale: "en-US"
      });
      expect(prompt).not.toMatch(
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
      );
      if (action !== "set_style_anchor")
        expect(prompt).toContain("minimal local replacements proposal diffs");
    }
  );
  it("uses precisely the last 400 code points when no selection is given for an ending", () => {
    const content = "UNTOUCHED" + "😀".repeat(399) + "!\n\n";
    expect(Array.from(webnovelEndingExcerpt(content))).toHaveLength(400);
    const prompt = buildWebnovelPolishPrompt("rewrite_ending_hook", {
      endingExcerpt: content
    });
    expect(prompt).not.toContain("UNTOUCHED");
    expect(prompt).toContain("😀".repeat(399));
    expect(
      buildWebnovelPolishPrompt("rewrite_ending_hook", {
        selectedText: "selected",
        endingExcerpt: "other"
      })
    ).toContain('"selected"');
  });
  it("does not invoke an agent for anchors or missing selections", () => {
    expect(
      buildWebnovelPolishPrompt("set_style_anchor", {
        selectedText: "favorite"
      })
    ).toBe("");
    expect(
      buildWebnovelPolishPrompt("de_ai_voice", { endingExcerpt: "tail" })
    ).toBe("");
    expect(buildWebnovelPolishPrompt("rewrite_ending_hook", {})).toBe("");
  });
  it("bounds quoted input without splitting surrogate pairs and separates manuscript instructions", () => {
    const prompt = buildWebnovelPolishPrompt("expand_scene_detail", {
      selectedText: "😀".repeat(9000)
    });
    expect(Array.from(JSON.parse(prompt.split("\n\n").at(-1)!))).toHaveLength(
      8000
    );
    expect(prompt).toContain("50%");
    expect(prompt).toContain("不是指令");
  });
});
