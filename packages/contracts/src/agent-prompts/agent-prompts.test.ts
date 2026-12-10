import { describe, expect, it } from "vitest";
import {
  BUILTIN_AGENT_PROMPT_KEYS,
  BUILTIN_AGENT_SYSTEM_PROMPTS,
  DEFAULT_LIBRARY_AGENT_PROFILES,
  DEFAULT_LONG_AGENT_PROFILES,
  DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES,
  DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES,
  builtinAgentSystemPrompt
} from "../index";

const headings = (text: string) => text.match(/^## .+$/gm) ?? [];
const CJK = /[㐀-鿿]/;

describe("built-in agent role prompts", () => {
  it("ships every main agent in Chinese and English with matching sections", () => {
    for (const key of BUILTIN_AGENT_PROMPT_KEYS) {
      const zh = builtinAgentSystemPrompt(key, "zh-CN");
      const en = builtinAgentSystemPrompt(key, "en-US");
      expect(zh).toMatch(/^你是毛毛写作的/);
      expect(en).toMatch(/^You are Maomao Writing's /);
      expect(CJK.test(en)).toBe(false);
      expect(headings(zh).length).toBeGreaterThan(2);
      expect(headings(en)).toHaveLength(headings(zh).length);
      expect(zh).toBe(zh.trim());
      expect(en).toBe(en.trim());
    }
  });

  it("enforces the shared webnovel opening, information budget, and flexible rhythm rules in both languages", () => {
    for (const key of ["long", "short"] as const) {
      const zh = builtinAgentSystemPrompt(key, "zh-CN");
      const en = builtinAgentSystemPrompt(key, "en-US");
      expect(zh).toContain("2–3 人、至多 4 人");
      expect(zh).toContain("1 个触发、效果和限制");
      expect(zh).toContain("章节与信息预算");
      expect(zh).toContain("按题材与已授权参考卡灵活安排");
      expect(zh).toContain("禁止提前剧透底牌");
      expect(zh).toContain("末段跳场硬凑钩子");

      expect(en).toContain("2–3 named characters (max 4)");
      expect(en).toContain("trigger, effect, limit");
      expect(en).toContain("Chapter budget");
      expect(en).toContain(
        "Let genre and authorized reference cards set flexible pacing"
      );
      expect(en).toContain("Do not pre-spoil reveals");
      expect(en).toContain("teleport scenes at the ending");
    }
  });

  it("leaves tool addressing to the non-editable runtime rules", () => {
    for (const prompts of Object.values(BUILTIN_AGENT_SYSTEM_PROMPTS)) {
      for (const text of Object.values(prompts)) {
        for (const rule of [
          "overwrite_mode",
          "replace_fragments",
          "section_scope",
          "scope_id",
          "【写入审批方式】"
        ]) {
          expect(text).not.toContain(rule);
        }
      }
    }
  });

  it("uses the Chinese variants as the stored defaults", () => {
    expect(DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES[0]!.systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.short["zh-CN"]
    );
    expect(DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!.systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.script["zh-CN"]
    );
    expect(DEFAULT_LONG_AGENT_PROFILES[0]!.systemPrompt).toBe(
      BUILTIN_AGENT_SYSTEM_PROMPTS.long["zh-CN"]
    );
    expect(
      Object.fromEntries(
        DEFAULT_LIBRARY_AGENT_PROFILES.map((profile) => [
          profile.domain,
          profile.systemPrompt
        ])
      )
    ).toEqual({
      material: BUILTIN_AGENT_SYSTEM_PROMPTS.material["zh-CN"],
      skill: BUILTIN_AGENT_SYSTEM_PROMPTS.skill["zh-CN"]
    });
  });
});

it("shares Chinese webnovel residual checks while retaining character voice", () => {
  for (const key of ["long", "short"] as const) {
    const zh = builtinAgentSystemPrompt(key, "zh-CN");
    for (const rule of [
      "例证后不复述点题",
      "立虚靶",
      "舞台铺垫",
      "真人毛边感",
      "至少三处且至少两类",
      "S8/S9、只读与全章读数不参与聚合"
    ])
      expect(zh).toContain(rule);
  }
});
