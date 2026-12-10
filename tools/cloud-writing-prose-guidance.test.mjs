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
          "2026-12-03 SCR-01 chapter_04 03ad5ca4 0.04\n规划阶段；正文写作阶段；审稿与自检阶段"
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
    expect(() => validateProseGuidance(item, entries)).not.toThrow();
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
