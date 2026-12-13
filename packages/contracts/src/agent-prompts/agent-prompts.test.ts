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

  it("preserves natural narration without forcing sentence or action quotas", () => {
    for (const key of ["long", "short"] as const) {
      const zh = builtinAgentSystemPrompt(key, "zh-CN");
      const en = builtinAgentSystemPrompt(key, "en-US");
      expect(zh).toContain("允许自然叙述、必要的因果说明");
      expect(zh).toContain("不给每句对白配动作");
      expect(zh).toContain("作者明确要求的格式和篇幅仍须遵守");
      expect(zh).toContain("直接写作与续写不追加去AI味重写流程");
      expect(zh).not.toMatch(
        /情绪写成一个动作|主力段落在|≥65%|默认短剧改编向/u
      );
      expect(en).toContain(
        "Limited viewpoint constrains unknown facts, not thinking"
      );
      expect(en).toContain(
        "Drafting and continuation do not trigger an additional anti-AI rewrite"
      );
      expect(en).not.toMatch(/>=65%|defaulting to short-drama adaptation/u);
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

it("keeps factual continuity, viewpoint and genre-specific choices", () => {
  for (const key of ["long", "short"] as const) {
    const zh = builtinAgentSystemPrompt(key, "zh-CN");
    expect(zh).toContain("维护人物知识、能力、时间、空间与物品连续性");
    expect(zh).toContain("不擅自改为短剧");
    expect(zh).toContain("触发、效果、任务、结算和限制");
    expect(zh).toContain("禁止提前剧透底牌");
  }
});
