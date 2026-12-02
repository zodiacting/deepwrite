// @vitest-environment deepwrite-renderer
import { describe, expect, it } from "vitest";
import { i18n } from "../i18n";
import { webnovelStarterGuide } from "./webnovelStarterPrompts";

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
    expect(guide.steps[0].description).toBe(
      "先聊你的设定或直接抽卡，再锁定题材开篇引擎与前三章骨架"
    );
    expect(guide.steps[0].prompt).toContain("第一轮请先与我简短交流确认需求");
    expect(guide.steps[0].prompt).toContain(
      "先不要直接展开完整卖点方案、大纲或写正文"
    );
    expect(guide.steps[0].prompt).toContain("先询问我是否已有自己想写的设定");
    expect(guide.steps[0].prompt).toContain("如果暂时没有想法或想完全抽卡");
    expect(guide.steps[0].prompt).toContain(
      "只需回复“全权交给团队”或“直接抽卡”"
    );
    expect(guide.steps[0].prompt).toContain(
      "等我补充设定或确认“全权交给团队/抽卡”后"
    );
    expect(guide.steps[0].prompt).toContain(
      "待我确认方向后，再按本书书名与题材定制黄金三章大纲"
    );
    expect(guide.steps[0].prompt).toContain("3–5 人");
    expect(guide.steps[0].prompt).toContain(
      "1 个明确触发条件 + 1 个直观效果 + 1 个简单限制/边界"
    );
    expect(guide.steps[1].prompt).toContain("约 40%–50%");
    expect(guide.steps[1].prompt).toContain("1 个核心冲突");
    expect(guide.steps[1].prompt).toContain("单章信息预算");
    expect(guide.steps[1].prompt).toContain("2–3 人（至多 4 人）");
    expect(guide.steps[1].prompt).toContain("弹性节奏参考");
    expect(guide.steps[1].prompt).toContain("先剧透底牌");
    expect(guide.steps[1].prompt).toContain("最后约 200 字突然跨场景跳场");
    expect(guide.steps[2].prompt).toContain("自动调用 04");
    expect(guide.steps[2].prompt).toContain("03 定向润色一轮");
    expect(guide.steps[2].prompt).toContain("单主创模式");
    expect(guide.steps[2].prompt).toContain("不跳入他人内心");
  });

  it("provides an equivalent English guide", () => {
    i18n.global.locale.value = "en-US";
    const guide = webnovelStarterGuide("Rain Letter", "Suspense");
    expect(guide.subtitle).toContain("Automatic reader review");
    expect(guide.steps[0].prompt).toContain("Rain Letter");
    expect(guide.steps[0].prompt).toContain("Suspense");
    expect(guide.steps[0].title).toBe("Set the hook and golden-three outline");
    expect(guide.steps[0].description).toBe(
      "Chat through your ideas or let the team pitch, then lock the opening arc"
    );
    expect(guide.steps[0].prompt).toContain(
      "In your first reply, only ask concise questions to align with me"
    );
    expect(guide.steps[0].prompt).toContain(
      "do not generate full pitch options, an outline, or prose yet"
    );
    expect(guide.steps[0].prompt).toContain(
      "Ask whether I already have specific ideas I want to include"
    );
    expect(guide.steps[0].prompt).toContain(
      'if I want a full blind roll, I can simply reply "leave it all to the team"'
    );
    expect(guide.steps[0].prompt).toContain(
      "Once I share my settings—or confirm to leave it all to the team—propose 3 distinct hook directions"
    );
    expect(guide.steps[0].prompt).toContain(
      "after I pick a direction, build a golden-three-chapters outline"
    );
    expect(guide.steps[0].prompt).toContain("3–5 core cast");
    expect(guide.steps[0].prompt).toContain(
      "1 clear trigger + 1 intuitive effect + 1 simple limit/boundary"
    );
    expect(guide.steps[1].prompt).toContain("~40%–50%");
    expect(guide.steps[1].prompt).toContain("tight information budget");
    expect(guide.steps[1].prompt).toContain("2–3 named cast (max 4)");
    expect(guide.steps[1].prompt).toContain("flexible pacing reference");
    expect(guide.steps[1].prompt).toContain("pre-spoiling the trump card");
    expect(guide.steps[1].prompt).toContain(
      "last-200-char scene teleportation"
    );
    expect(guide.steps[2].prompt).toContain("automatically invoke 04");
    expect(guide.steps[2].prompt).toContain("one targeted polish round");
    expect(guide.steps[2].prompt).toContain("single-agent mode");
    expect(guide.steps[2].prompt).toContain("no mid-scene head-hopping");
  });
});
