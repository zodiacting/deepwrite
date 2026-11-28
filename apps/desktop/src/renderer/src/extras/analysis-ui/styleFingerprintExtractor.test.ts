import { describe, expect, it } from "vitest";
import {
  buildBookStyleFingerprintAnchor,
  extractActionableStyleExcerpt,
  measureTextRhythmStats
} from "./styleFingerprintExtractor";

describe("measureTextRhythmStats", () => {
  it("returns null below the non-whitespace sample threshold", () => {
    expect(measureTextRhythmStats(["甲 ".repeat(119), "\n\t"])).toBeNull();
  });

  it("measures sentence, paragraph, punctuation, and mixed-text lengths", () => {
    const stats = measureTextRhythmStats([
      `${"甲".repeat(15)}。\n${"乙".repeat(80)}！\n${"word ".repeat(8)}word?`
    ]);

    expect(stats).toEqual({
      charCount: 134,
      sentenceCount: 3,
      avgSentenceLength: 44.7,
      shortSentenceRatio: 0,
      paragraphCount: 3,
      avgParagraphLength: 44.7,
      shortParagraphRatio: 67,
      dialogueRatio: 0,
      punctuationPerThousand: 14.9
    });
  });

  it("counts supported dialogue quote styles without counting quote marks", () => {
    const stats = measureTextRhythmStats([
      `${"旁白".repeat(56)} “甲乙”「丙丁」『戊己』"庚辛"`
    ]);
    expect(stats).toMatchObject({ charCount: 128, dialogueRatio: 6 });
  });

  it("combines non-empty samples and counts exactly 120 content characters", () => {
    const stats = measureTextRhythmStats(["", "  ", "甲".repeat(120)]);
    expect(stats).toMatchObject({
      charCount: 120,
      sentenceCount: 1,
      paragraphCount: 1,
      avgSentenceLength: 120,
      shortSentenceRatio: 0,
      shortParagraphRatio: 0
    });
  });
});

describe("extractActionableStyleExcerpt", () => {
  it("selects actionable report sections and drops long source quotations", () => {
    const excerpt = extractActionableStyleExcerpt(
      [
        "# 总览",
        "概述内容不应优先出现。",
        "## 可复用文风指纹",
        "短句负责推动动作，长句只用于收束情绪。",
        "> “这段很长的参考原文只用于示例展示，不应复制进写作指令。”",
        "## 人物分析",
        "人物结论不属于文风指令。",
        "## 防毒点",
        "避免旁白替人物解释已经表现出来的情绪。"
      ].join("\n")
    );

    expect(excerpt).toContain("可复用文风指纹");
    expect(excerpt).toContain("短句负责推动动作");
    expect(excerpt).toContain("防毒点");
    expect(excerpt).not.toContain("参考原文只用于示例展示");
    expect(excerpt).not.toContain("人物结论不属于");
  });

  it("falls back to clean summary lines and truncates at a readable boundary", () => {
    const summary = extractActionableStyleExcerpt(
      "# 摘要\n- **先写动作，再落情绪。**\n- `避免重复解释。`"
    );
    expect(summary).toContain("先写动作，再落情绪。");
    expect(summary).not.toContain("**");
    expect(summary).not.toContain("`");

    const long = extractActionableStyleExcerpt(
      `## 语言指纹\n${"每段先有动作，再用短句制造停顿。".repeat(80)}`,
      120
    );
    expect(Array.from(long).length).toBeLessThanOrEqual(120);
    expect(long.endsWith("。") || long.endsWith("…")).toBe(true);
  });
});

describe("buildBookStyleFingerprintAnchor", () => {
  const comparisonResult = {
    score: 72,
    summary: "目标文本在短句和快速转折方面较接近。",
    dimensions: [
      { name: "句式", score: 80, reason: "短句比例接近，动作句更集中。" },
      { name: "节奏", score: 70, reason: "对话段落的停顿较为相似。" },
      { name: "叙述", score: 65, reason: "目标文本的内心描写更少。" }
    ],
    similarities: ["短段落较多"],
    differences: ["情绪转折出现得更快。", "环境描写更简洁。"]
  };

  it("includes measured values, analysis guidance, comparison calibration, and the boundary", () => {
    const anchor = buildBookStyleFingerprintAnchor({
      sourceLabel: "卷一 · 第 2–4 章",
      sampleTexts: [`“甲乙”${"正文".repeat(70)}`],
      analysisMarkdown: "## 可直接调用的文风指令\n先给动作，再用短句收束情绪。",
      comparisonResult
    });

    expect(anchor).toContain("本地真实样章拆书 / 文风比对（卷一 · 第 2–4 章）");
    expect(anchor).toContain("【实测定量节奏指纹】");
    expect(anchor).toContain("样本量（非空白字符）：144");
    expect(anchor).toContain("平均句长：144");
    expect(anchor).toContain("对白占比：1%");
    expect(anchor).toContain("【提炼文风与情绪指令】");
    expect(anchor).toContain("【文风比对校准要点】");
    expect(anchor).toContain("关键维度：句式：短句比例接近");
    expect(anchor).toContain("主要差异：情绪转折出现得更快。");
    expect(anchor).toContain(
      "【使用边界】仅对齐以上定量节奏、对白密度、分段习惯与情绪起伏结构，严禁照抄参考样本的人物名、设定名或原文句子。"
    );
    expect(Array.from(anchor).length).toBeLessThanOrEqual(2200);
  });

  it("keeps the complete boundary within the existing style-anchor input limit", () => {
    const anchor = buildBookStyleFingerprintAnchor({
      analysisMarkdown: `## 可复用文风指纹\n${"优先呈现动作，再让短句承担节奏变化。".repeat(1000)}`,
      comparisonResult
    });
    expect(Array.from(anchor).length).toBeLessThanOrEqual(1500);
    expect(anchor.endsWith("原文句子。")).toBe(true);
  });

  it("can build a source-boundary-only anchor when no samples are long enough", () => {
    const anchor = buildBookStyleFingerprintAnchor({
      sampleTexts: ["不足百字"]
    });
    expect(anchor).toContain("来源：本地真实样章分析");
    expect(anchor).not.toContain("【实测定量节奏指纹】");
    expect(anchor).toContain("【使用边界】");
  });
});
