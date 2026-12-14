import { expect, it } from "vitest";
import { validateChapterCard } from "./chapter-card-policy";
const legacy = `## 当前场景\n当铺内\n## 主角当下目标\n拿回借据\n## 主角主动动作\n把账簿递给掌柜\n## 具体阻滞\n掌柜不肯签字\n## 本章可见变化\n借据退回\n## 结尾动作或台词\n“还差多少钱？”`;
const good = `${legacy}\n## 读者体验\n读者见借据退回才松口气，又担心掌柜还要追账。`;

it("requires experience for first writes, while keeping existing cards editable", () => {
  expect(validateChapterCard(legacy)).toMatchObject({
    ok: false,
    reason: expect.stringContaining("读者体验")
  });
  expect(validateChapterCard(legacy, "   ").ok).toBe(false);
  expect(validateChapterCard(legacy, legacy).ok).toBe(true);
  expect(validateChapterCard(legacy, good).ok).toBe(false);
  expect(
    validateChapterCard(
      `${legacy}\n## 读者体验\n待定\n## 写作叮嘱\n慢慢写`,
      legacy
    ).ok
  ).toBe(false);
  expect(
    validateChapterCard(
      `${legacy}\n**Reader experience**: The returned note lets the reader relax.`
    ).ok
  ).toBe(true);
  expect(
    validateChapterCard(
      `${legacy}\n7. 读者体验：两人安静地整理旧物，延续回家的踏实。`
    ).ok
  ).toBe(true);
});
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

it.each([
  "爽点",
  "钩子",
  "拉扯",
  "情绪价值",
  "期待感",
  "压迫感",
  "降维打击",
  "人物弧光",
  "铺垫",
  "升华",
  "奠定基调"
])("rejects jargon %s even alongside concrete action", (term) => {
  expect(
    validateChapterCard(`${good}\n## 写作叮嘱\n- ${term}：把账簿递给掌柜。`).ok
  ).toBe(false);
});
it.each([
  "这不是欠债，而是拿回借据。",
  "没有借据，没有账簿。",
  "答案不言而喻。"
])(
  "rejects summary pattern %s deterministically on repeated checks",
  (text) => {
    for (let i = 0; i < 3; i++)
      expect(validateChapterCard(`${good}\n${text}`).ok).toBe(false);
  }
);
it("accepts concrete writing reminders", () => {
  expect(
    validateChapterCard(
      `${good}\n## 写作叮嘱\n- 掌柜说短句。\n- 不要替林岚解释心事。\n- 写清借据在谁手里。`
    ).ok
  ).toBe(true);
});

it("accepts story-only planning without a line of dialogue or a forced opponent", () => {
  const text = good
    .replace("掌柜不肯签字", "无外部阻碍；主角决定先整理家中账簿")
    .replace("“还差多少钱？”", "家中旧账核对完成，次日去钱庄询问")
    .concat(
      "\n## 对白意图\n主角询问余额，对方暂时保留账目来源；具体措辞交给正文。"
    );
  expect(validateChapterCard(text)).toEqual({ ok: true });
});
