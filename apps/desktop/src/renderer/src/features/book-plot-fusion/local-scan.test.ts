import { describe, expect, it } from "vitest";
import { scanFusionText } from "./local-scan";

const reference = {
  sourceId: "ref-a",
  bookTitle: "参考书甲",
  chapterLabel: "第七章",
  text: "夜雨落在旧城的青石路上，沈知遥推开那扇半掩的木门，发现桌上留着一封没有署名的信。",
  characterNames: ["沈知遥", "陆闻川"]
};

describe("zero-token plot-fusion local scan", () => {
  it("finds a long exact Han-character overlap and preserves the draft UTF-16 range/source", () => {
    const phrase = "沈知遥推开那扇半掩的木门，发现桌上留着一封";
    const draft = `新场景：${phrase}，信纸已经被雨水打湿。`;
    const result = scanFusionText(draft, [reference]);
    expect(result.overlapMatches[0]).toMatchObject({
      start: draft.indexOf(phrase),
      end: draft.indexOf(phrase) + phrase.length,
      text: phrase,
      sourceId: "ref-a",
      bookTitle: "参考书甲",
      chapterLabel: "第七章",
      sources: [
        {
          sourceId: "ref-a",
          bookTitle: "参考书甲",
          chapterLabel: "第七章"
        }
      ]
    });
  });

  it("groups the same draft range while retaining every exact source location", () => {
    const phrase = "沈知遥推开那扇半掩的木门，发现桌上留着一封";
    const sources = [
      reference,
      { ...reference, sourceId: "ref-b", bookTitle: "参考书乙" }
    ];
    const result = scanFusionText(`新稿：${phrase}`, sources);
    const match = result.overlapMatches.find(({ text }) => text === phrase);
    expect(match?.sources).toEqual([
      {
        sourceId: "ref-a",
        bookTitle: "参考书甲",
        chapterLabel: "第七章"
      },
      {
        sourceId: "ref-b",
        bookTitle: "参考书乙",
        chapterLabel: "第七章"
      }
    ]);
  });

  it("does not flag a shorter shared phrase and ignores a one-character name", () => {
    const draft = "沈知遥只走过夜雨落在旧城的青石路上。";
    const result = scanFusionText(draft, [reference]);
    expect(result.overlapMatches).toEqual([]);
    expect(result.nameMatches.map((match) => match.text)).toEqual(["沈知遥"]);
  });

  it("bounds repeated source-window hits instead of expanding a cross-product", () => {
    const sentence = "风起云涌，山河万里故人归来仍在。";
    const repeatedSource = { ...reference, text: sentence.repeat(80) };
    const result = scanFusionText(sentence.repeat(12), [repeatedSource]);
    expect(result.overlapMatches.length).toBeLessThanOrEqual(12);
    expect(result.overlapMatches.length).toBeGreaterThan(0);
  });

  it("caps pathological repeated findings and marks the result as truncated", () => {
    const sentence = "风起云涌，山河万里故人归来仍在。";
    const repeated = { ...reference, text: sentence.repeat(700) };
    const result = scanFusionText(sentence.repeat(700), [repeated]);
    expect(result.overlapMatches.length).toBeLessThanOrEqual(500);
    expect(result.truncated).toBe(true);
  });

  it("requires an exact continuous fragment, including its punctuation", () => {
    const sourceText = "风起云涌，山河万里故人归来仍在";
    const source = { ...reference, text: sourceText };
    const draft = sourceText.replace("风起云涌，", "风起云涌；");
    expect(scanFusionText(draft, [source]).overlapMatches).toEqual([]);
  });

  it("reports exact source-name and manually supplied forbidden-name positions", () => {
    const draft = "沈知遥离开后，顾长生独自守在门口；沈知遥没有回头。";
    const result = scanFusionText(draft, [reference], ["顾长生"]);
    expect(result.nameMatches).toEqual([
      {
        start: 0,
        end: 3,
        text: "沈知遥",
        sourceNames: ["参考书甲"]
      },
      {
        start: draft.indexOf("顾长生"),
        end: draft.indexOf("顾长生") + 3,
        text: "顾长生",
        sourceNames: ["手动禁用词"]
      },
      {
        start: draft.lastIndexOf("沈知遥"),
        end: draft.lastIndexOf("沈知遥") + 3,
        text: "沈知遥",
        sourceNames: ["参考书甲"]
      }
    ]);
  });

  it("returns no findings for unrelated text", () => {
    expect(
      scanFusionText("雪停之后，旅人终于抵达山脚小镇。", [reference])
    ).toEqual({
      overlapMatches: [],
      nameMatches: [],
      truncated: false
    });
  });
});
