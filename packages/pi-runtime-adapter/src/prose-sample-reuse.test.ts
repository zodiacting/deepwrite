import { describe, expect, it } from "vitest";
import { auditProseSampleReuse, formatProseSampleReuseLine } from "./prose-sample-reuse";

describe("prose sample reuse audit", () => {
  it("ignores original prose and a single feature", () => {
    expect(formatProseSampleReuseLine(auditProseSampleReuse("她推开门，雨水落在肩头。"))).toBeNull();
    expect(auditProseSampleReuse("沈清梨在雨里停下。")).toEqual([]);
  });

  it("requires two hits from one section and reports body paragraph indices", () => {
    const hits = auditProseSampleReuse("第1章 雨夜\n\n她先等了一会儿。\n\n沈清梨坐在树荫下看着凉快。\n\n许肆没有回答。");
    expect(hits[0]).toMatchObject({ section: "都市、系统与高武 · genre-urban-system.md", matches: expect.arrayContaining([{ label: "沈清梨", paragraph: 2 }, { label: "许肆", paragraph: 3 }]) });
    expect(formatProseSampleReuseLine(hits)).toContain("沈清梨(P2)、许肆(P3)、树荫下看着凉快(P2)");
    expect(auditProseSampleReuse("沈清梨出现。\n\n水煮蛋滚到地上。")).toEqual([]);
  });

  it("ignores generic suspense terms", () => {
    expect(
      auditProseSampleReuse(
        "异常体征与旧伤都需要复核。\n\n报告送到了档案室。\n\n值班员要求补签。"
      )
    ).toEqual([]);
  });
});
