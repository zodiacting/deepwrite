import { expect, it } from "vitest";
import { join } from "node:path";
import { cloudWritingBundleEntries } from "./package-cloud-writing-skills.mjs";
import {
  validateProseGuidance,
  validateStageInstructions
} from "./cloud-writing-suite-validation.mjs";

it("rejects retired team instructions without treating chapter IDs, dates or hashes as roles", () => {
  for (const text of [
    "供 04 使用",
    "交回03",
    "第01章交回03",
    "第02章：01/02 使用 planning",
    "第03章由正文主笔负责",
    "退回02",
    "01/02 使用 planning",
    "正文主笔",
    "审稿编辑",
    "只标明问题，退回局部修改",
    "槽位派工",
    "审稿不自行改写",
    "团队运行与交接边界",
    "交给总编",
    "你运行在pure-read模式",
    "团队模式按当前缺口派工",
    "【团队运行与交接边界】"
  ])
    expect(() =>
      validateStageInstructions([{ name: "SKILL.md", data: Buffer.from(text) }])
    ).toThrow("Retired team instruction");
  expect(() =>
    validateStageInstructions([
      {
        name: "SKILL.md",
        data: Buffer.from(
          "第01章 第02章 第03章 第04章 2026-12-03 SCR-01 chapter_04 03ad5ca4 0.04\n规划阶段；正文写作阶段；审稿与自检阶段"
        )
      }
    ])
  ).not.toThrow();
});

it.each(["long", "short"])(
  "validates %s rule tiers, sample provenance and tamper detection",
  async (kind) => {
    const item = { skillId: `maomao-webnovel-${kind}-prose` };
    const entries = await cloudWritingBundleEntries(
      join("resources/cloud-writing", `webnovel-${kind}`, item.skillId)
    );
    expect(() => validateStageInstructions(entries)).not.toThrow();
    expect(() => validateProseGuidance(item, entries)).not.toThrow();
    const writing = entries.find(({ name }) => name.includes("anti-ai-slop"));
    const review = entries.find(({ name }) => name.includes("anti-ai-review"));
    expect(writing?.data.toString()).toContain("旁白、动作、心理、环境和转场");
    expect(writing?.data.toString()).toContain("保留准确时长");
    expect(review?.data.toString()).toContain("不带对白的段落");
    expect(review?.data.toString()).toContain("原文没说的结果");
    const modified = entries.map((entry) =>
      entry.name.includes("contrastive")
        ? {
            ...entry,
            data: Buffer.from(
              entry.data.toString().replace("凑合着吃吧", "吃一顿好的")
            )
          }
        : entry
    );
    expect(() => validateProseGuidance(item, modified)).toThrow(
      "differs from its verified source"
    );
    const obsolete = entries.map((entry) =>
      entry.name.includes("anti-ai-slop")
        ? {
            ...entry,
            data: Buffer.concat([
              entry.data,
              Buffer.from("\n分别不超 20、30、50")
            ])
          }
        : entry
    );
    expect(() => validateProseGuidance(item, obsolete)).toThrow(
      "Obsolete sentence quota"
    );
  }
);

it("keeps reader experience consistent across long-form craft cards", async () => {
  const cards = new Map();
  for (const kind of ["market", "pacing", "prose"]) {
    const entries = await cloudWritingBundleEntries(
      join(
        "resources/cloud-writing/webnovel-long",
        `maomao-webnovel-long-${kind}`
      )
    );
    for (const entry of entries) {
      if (entry.name.startsWith("references/"))
        cards.set(entry.name, entry.data.toString());
    }
  }
  const card = (name) => cards.get(`references/${name}.md`);
  expect(card("golden-three-chapters")).toContain("不按章分配固定情绪");
  expect(card("volume-arc-design")).toContain("按章把读者体验写在相应事件旁");
  expect(card("payoff-rhythm")).toContain("第七项「读者体验」");
  expect(card("anti-ai-slop")).toContain("人物未必知道");
  expect(card("anti-ai-review")).toContain("留给作者连读判断");
  expect(card("reader-poison-checklist")).not.toMatch(
    /情绪心电图是否成直线|当章或下章立刻/
  );
});

it("keeps story decisions, draft voice and same-version critique in their own packaged methods", async () => {
  async function card(id, filename = "SKILL.md") {
    const suite = id.startsWith("drama-")
      ? "shortdrama"
      : id.slice(0, id.lastIndexOf("-"));
    const entries = await cloudWritingBundleEntries(
      join("resources/cloud-writing", suite, `maomao-${id}`)
    );
    return entries.find(({ name }) => name === filename).data.toString();
  }
  for (const id of [
    "webnovel-long-pacing",
    "webnovel-short-structure",
    "drama-story-design"
  ]) {
    const plan = await card(id);
    expect(plan).toContain("剧情树");
    expect(plan).toContain("融梗");
    expect(plan).not.toMatch(
      /写作、续写直接交付正文|短篇没有慢热空间|只能轻删/u
    );
  }
  for (const kind of ["long", "short"]) {
    const draft = await card(`webnovel-${kind}-prose`);
    expect(draft).toContain("心理");
    expect(draft).toContain("原句");
    expect(draft).not.toMatch(
      /逐条对照|anti-ai-review|reader-poison-checklist|title-and-opening-templates/u
    );
  }
  const arc = await card(
    "webnovel-long-pacing",
    "references/volume-arc-design.md"
  );
  expect(arc).not.toMatch(/固定终局|至少三条候选/);
  expect(arc).toContain("没定终局");
  const adaptation = await card(
    "drama-story-design",
    "references/adaptation-craft.md"
  );
  expect(adaptation).toContain("自己瞒自己");
  expect(adaptation).not.toMatch(/默认：贴近原著|只轻删/);
  expect(await card("drama-screenplay")).toContain("不要重新挑路线");
  expect(await card("drama-quality-review")).toContain("只审不改");
});
