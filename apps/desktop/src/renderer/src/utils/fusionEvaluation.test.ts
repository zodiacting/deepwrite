import { describe, expect, it } from "vitest";
import { emptyIdea } from "./fusionIncubator";
import {
  readingPrompt,
  readingStages,
  readingExcerpt,
  shuffleReading
} from "./fusionEvaluation";
const draft = {
  ...emptyIdea,
  title: "白盐案",
  synopsis: "《白盐案》里，谁写了那本假账？",
  opening: "一页旧账",
  arc: "路引变成官凭",
  hook: "笔迹和他一样。",
  conflict: "清白还是生计"
};
const version = {
  id: "not-a-source",
  parentId: null,
  savedAt: 10,
  draft,
  decisions: [
    { topic: "主角", status: "confirmed" as const, text: "账房先生" },
    { topic: "主角", status: "alternative" as const, text: "县官" }
  ]
};
describe("private reading", () => {
  it("sends independent questions, not the archive, alternatives or an unrelated report", () => {
    const prompts = readingStages.map((s) =>
      readingPrompt(version, s, "要改的地方", false)
    );
    for (const [i, p] of prompts.entries()) {
      expect(p).not.toContain("县官");
      expect(p).not.toContain("not-a-source");
      if (readingStages[i] === "blind") expect(p).not.toContain("账房先生");
      else expect(p).toContain("账房先生");
      expect(p.includes("要改的地方")).toBe(readingStages[i] === "revise");
      expect(p).toContain("不打分");
    }
    expect(prompts[0]).toContain("书名和短简介");
    expect(prompts[1]).toContain("300～500");
    expect(prompts[1]).not.toContain("不写正文");
    expect(prompts[2]).toContain("爽点兑现");
    expect(prompts[3]).toContain("100 万");
    expect(prompts[5]).toContain("新版简介");
    expect(
      new Set(readingStages.map((s) => readingPrompt(version, s, "", true)))
        .size
    ).toBe(6);
  });
  it("withholds all intended answers from an independent first impression", () => {
    const sample = {
      ...draft,
      genre: "历史权谋",
      elements: "秘密提示",
      questions: "旧材料"
    };
    for (const en of [false, true]) {
      const message = readingPrompt(
        { ...version, draft: sample },
        "blind",
        "不想改的地方",
        en
      );
      const { excerpt } = JSON.parse(message.split("\n").at(-1)!);
      expect(excerpt).toContain(sample.opening);
      expect(excerpt).toContain(sample.hook);
      for (const s of [
        sample.title,
        sample.genre,
        sample.elements,
        sample.questions,
        sample.arc,
        sample.conflict,
        "账房先生",
        "不想改的地方"
      ])
        expect(message).not.toContain(s);
      expect(
        readingPrompt({ ...version, draft: emptyIdea }, "blind", "", en)
      ).toBe("");
    }
  });
  it("conceals source labels and only shows the selected material", () => {
    expect(readingExcerpt(draft, "click")).not.toContain(draft.title);
    expect(readingExcerpt(draft, "stay")).toBe(draft.opening);
    expect(readingExcerpt(draft, "series")).toBe(
      draft.arc + "\n\n" + draft.conflict
    );
    expect(readingExcerpt(emptyIdea, "click")).toBe("");
  });
  it("can read either choice first without changing its source", () => {
    expect(shuffleReading("v1", "v2", () => 0)).toEqual(["v1", "v2"]);
    expect(shuffleReading("v1", "v2", () => 0.99)).toEqual(["v2", "v1"]);
  });
});
