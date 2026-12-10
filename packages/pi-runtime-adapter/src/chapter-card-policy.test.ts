import { expect, it } from "vitest";
import { validateChapterCard } from "./chapter-card-policy";
const good = `## 当前场景\n当铺内\n## 主角当下目标\n拿回借据\n## 主角主动动作\n把账簿递给掌柜\n## 具体阻滞\n掌柜不肯签字\n## 本章可见变化\n借据退回\n## 结尾动作或台词\n“还差多少钱？”`;
it("accepts concrete headings and optional emotional vocabulary backed by actions", () => {
  expect(validateChapterCard(good).ok).toBe(true);
  expect(
    validateChapterCard(
      good.replace("把账簿递给掌柜", "霸气震慑，把账簿递给掌柜")
    ).ok
  ).toBe(true);
});
it("blocks missing fields and unsupported abstract emotions", () => {
  expect(validateChapterCard("霸气震慑，情绪拉满").ok).toBe(false);
  expect(
    validateChapterCard(good.replace("把账簿递给掌柜", "霸气震慑")).ok
  ).toBe(false);
  expect(validateChapterCard(good.replace("借据退回", "待定")).ok).toBe(false);
});
it("allows empty structures without inventing planning prose", () =>
  expect(validateChapterCard("").ok).toBe(true));

it("does not borrow the next heading or a second abstract label as evidence", () => {
  expect(validateChapterCard(good.replace("当铺内\n", "")).ok).toBe(false);
  expect(
    validateChapterCard(good.replace("把账簿递给掌柜", "升华主题，气场全开")).ok
  ).toBe(false);
});

it("accepts numbered and bold Markdown field headings", () => {
  const formatted = good
    .replace("## 当前场景", "- **当前场景**：")
    .replace("## 主角当下目标", "### 1. 主角当下目标");
  expect(validateChapterCard(formatted).ok).toBe(true);
});

it.each(["注脚", "缩影", "灵魂碰撞", "命运的齿轮", "心灵震撼"])(
  "requires a concrete carrier alongside %s without banning planning vocabulary",
  (abstract) => {
    expect(
      validateChapterCard(good.replace("把账簿递给掌柜", abstract)).ok
    ).toBe(false);
    expect(
      validateChapterCard(
        good.replace("把账簿递给掌柜", `${abstract}，把账簿递给掌柜`)
      ).ok
    ).toBe(true);
  }
);

it("leaves ordinary chapter planning terms valid", () => {
  expect(
    validateChapterCard(good.replace("借据退回", "局势逆转，冲突升级")).ok
  ).toBe(true);
});
