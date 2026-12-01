import {
  STYLE_ANCHOR_MAX_CHARACTERS,
  type StyleComparisonResult
} from "@maomaoxiezuo/contracts/renderer";

export interface TextRhythmStats {
  charCount: number;
  sentenceCount: number;
  avgSentenceLength: number;
  shortSentenceRatio: number;
  paragraphCount: number;
  avgParagraphLength: number;
  shortParagraphRatio: number;
  dialogueRatio: number;
  punctuationPerThousand: number;
}

const ACTIONABLE_SECTION_NAMES = [
  "可复用文风指纹",
  "可直接调用的文风指令",
  "语言指纹",
  "情绪",
  "黄金三章",
  "防毒点"
];
const SENTENCE_END = new Set(["。", "！", "？", "!", "?", ".", "…"]);
const SENTENCE_CLOSERS = new Set(["”", "」", "』", '"', "'"]);
const NON_WHITESPACE = /\s/gu;

function nonWhitespaceLength(value: string): number {
  return Array.from(value.replace(NON_WHITESPACE, "")).length;
}

function roundedAverage(total: number, count: number): number {
  return count ? Math.round((total / count) * 10) / 10 : 0;
}

function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (!SENTENCE_END.has(char)) {
      index += 1;
      continue;
    }
    if (
      char === "." &&
      /\d/u.test(text[index - 1] ?? "") &&
      /\d/u.test(text[index + 1] ?? "")
    ) {
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < text.length && SENTENCE_END.has(text[end]!)) end += 1;
    while (end < text.length && SENTENCE_CLOSERS.has(text[end]!)) end += 1;
    const sentence = text.slice(start, end).trim();
    if (sentence) sentences.push(sentence);
    start = end;
    index = end;
  }
  const remainder = text.slice(start).trim();
  if (remainder) sentences.push(remainder);
  return sentences;
}

function dialogueCharacterCount(text: string): number {
  const quotePattern = /“([^”]*)”|「([^」]*)」|『([^』]*)』|"([^"]*)"/gu;
  let count = 0;
  for (const match of text.matchAll(quotePattern)) {
    count += nonWhitespaceLength(
      match[1] ?? match[2] ?? match[3] ?? match[4] ?? ""
    );
  }
  return count;
}

/** Measure supplied chapter samples without retaining or returning their prose. */
export function measureTextRhythmStats(
  texts: readonly string[]
): TextRhythmStats | null {
  const sample = texts.filter((text) => text.trim()).join("\n\n");
  const charCount = nonWhitespaceLength(sample);
  if (charCount < 120) return null;

  const sentences = splitSentences(sample);
  const sentenceLengths = sentences.map(nonWhitespaceLength);
  const paragraphs = sample
    .split(/\n+/u)
    .map((paragraph) => nonWhitespaceLength(paragraph))
    .filter((length) => length > 0);
  const punctuationCount = (sample.match(/[！？!?]/gu) ?? []).length;

  return {
    charCount,
    sentenceCount: sentences.length,
    avgSentenceLength: roundedAverage(
      sentenceLengths.reduce((sum, length) => sum + length, 0),
      sentenceLengths.length
    ),
    shortSentenceRatio: sentenceLengths.length
      ? Math.round(
          (sentenceLengths.filter((length) => length <= 15).length /
            sentenceLengths.length) *
            100
        )
      : 0,
    paragraphCount: paragraphs.length,
    avgParagraphLength: roundedAverage(
      paragraphs.reduce((sum, length) => sum + length, 0),
      paragraphs.length
    ),
    shortParagraphRatio: paragraphs.length
      ? Math.round(
          (paragraphs.filter((length) => length <= 80).length /
            paragraphs.length) *
            100
        )
      : 0,
    dialogueRatio: Math.round(
      (dialogueCharacterCount(sample) / charCount) * 100
    ),
    punctuationPerThousand:
      Math.round((punctuationCount / charCount) * 1000 * 10) / 10
  };
}

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function markdownSections(markdown: string) {
  const lines = markdown.replace(/\r\n?/gu, "\n").split("\n");
  const sections: Array<{ title: string; content: string[] }> = [];
  let current: { title: string; content: string[] } | null = null;
  let fenced = false;
  for (const line of lines) {
    if (/^\s*```/u.test(line)) fenced = !fenced;
    const markdownHeading = !fenced
      ? /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/u.exec(line)
      : null;
    const labelHeading =
      !fenced && line.length <= 40 && !/[。！？!?]/u.test(line)
        ? /^\s*(?:\*\*)?([^*]+?)(?:\*\*)?\s*[:：]?\s*$/u.exec(line)
        : null;
    const title = markdownHeading?.[1] ?? labelHeading?.[1];
    const isActionableLabel = Boolean(
      title && ACTIONABLE_SECTION_NAMES.some((name) => title.includes(name))
    );
    if (title && (markdownHeading || isActionableLabel)) {
      if (current) sections.push(current);
      current = { title: title.trim(), content: [line] };
    } else if (current) {
      current.content.push(line);
    }
  }
  if (current) sections.push(current);
  return sections;
}

function removeSourceExamples(text: string): string {
  return text
    .replace(/^\s*>.*$/gmu, "")
    .replace(/^\s*```[\s\S]*?^\s*```\s*$/gmu, "")
    .replace(
      /(?:“[^”\n]{25,}”|「[^」\n]{25,}」|『[^』\n]{25,}』)/gu,
      "〔原句省略〕"
    )
    .replace(/[ \t]+$/gmu, "")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function closeMarkdownBoundary(text: string): string {
  let output = text.trimEnd();
  const fenceCount = (output.match(/```/gu) ?? []).length;
  if (fenceCount % 2) output += "\n```";
  for (const marker of ["**", "__", "`", "*", "_"]) {
    const escaped = marker.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    const count = (output.match(new RegExp(escaped, "gu")) ?? []).length;
    if (count % 2) output += marker;
  }
  return output;
}

/** Stop at a readable boundary and never split a Unicode code point. */
function truncateAtBoundary(text: string, maxChars: number): string {
  const chars = Array.from(text.trim());
  if (chars.length <= maxChars) return chars.join("");
  if (maxChars <= 0) return "";
  const prefix = chars.slice(0, maxChars).join("");
  const lastLine = prefix.lastIndexOf("\n");
  if (lastLine >= Math.floor(maxChars * 0.6))
    return closeMarkdownBoundary(prefix.slice(0, lastLine));

  let sentenceBoundary = -1;
  for (const match of prefix.matchAll(/[。！？!?；;.!?](?:[”」』"']*)/gu))
    sentenceBoundary = (match.index ?? 0) + match[0].length;
  if (sentenceBoundary >= Math.floor(maxChars * 0.55))
    return closeMarkdownBoundary(prefix.slice(0, sentenceBoundary));

  const whitespaceBoundary = prefix.search(/\s+[^\s]*$/u);
  const trimmed =
    whitespaceBoundary > Math.floor(maxChars * 0.55)
      ? prefix.slice(0, whitespaceBoundary)
      : prefix;
  return closeMarkdownBoundary(`${trimmed.trimEnd()}…`);
}

function cleanSummaryLines(markdown: string): string {
  return markdown
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s{0,3}#{1,6}\s*/u, "")
        .replace(/^\s*[-*+]\s+/u, "")
        .replace(/^\s*>\s?/u, "")
        .replace(/[`*_]/gu, "")
        .trim()
    )
    .filter((line) => line && !/^\|?[-|: ]+\|?$/u.test(line))
    .slice(0, 8)
    .join("\n");
}

/** Extract actionable style guidance while dropping long quoted source examples. */
export function extractActionableStyleExcerpt(
  markdown: string,
  maxChars = 1400
): string {
  const safeMax = Math.max(0, Math.floor(maxChars));
  if (!safeMax) return "";
  const matched = markdownSections(markdown).filter(({ title }) =>
    ACTIONABLE_SECTION_NAMES.some((name) => title.includes(name))
  );
  const preferred = matched.length
    ? matched.map((section) => section.content.join("\n")).join("\n\n")
    : cleanSummaryLines(markdown);
  const clean = removeSourceExamples(preferred);
  return truncateAtBoundary(clean, safeMax);
}

function formatStats(
  stats: TextRhythmStats,
  sampleTexts: readonly string[]
): string {
  const sample = sampleTexts.filter((text) => text.trim()).join("\n\n");
  const rawParas = sample
    .split(/\n+/u)
    .map((line) => line.trim())
    .filter(Boolean);
  const paraLengths = rawParas.map(nonWhitespaceLength);
  const le40Ratio = paraLengths.length
    ? Math.round(
        (paraLengths.filter((len) => len <= 40).length / paraLengths.length) *
          100
      )
    : 0;
  const oneSentRatio = rawParas.length
    ? Math.round(
        (rawParas.filter((para) => splitSentences(para).length <= 1).length /
          rawParas.length) *
          100
      )
    : 0;
  const ge80Ratio = paraLengths.length
    ? Math.round(
        (paraLengths.filter((len) => len >= 80).length / paraLengths.length) *
          1000
      ) / 10
    : 0;
  let streak = 0;
  let maxWall50 = 0;
  for (const len of paraLengths) {
    if (len >= 50) {
      streak += 1;
      if (streak > maxWall50) maxWall50 = streak;
    } else {
      streak = 0;
    }
  }
  return [
    "【实测定量节奏指纹】",
    `样本量（非空白字符）：${stats.charCount}（共 ${stats.paragraphCount} 段，段间空行）`,
    `平均句长：${stats.avgSentenceLength}｜短句占比(≤15字)：${stats.shortSentenceRatio}%`,
    `平均段长：${stats.avgParagraphLength}｜单句段占比：${oneSentRatio}%｜主力短段(≤40字)：${le40Ratio}%`,
    `手机屏短段占比(≤80字)：${stats.shortParagraphRatio}%｜长闷段(≥80字)：${ge80Ratio}%｜连续≥50字上限：${maxWall50}段`,
    `对白占比：${stats.dialogueRatio}%`,
    `感叹/反问密度：${stats.punctuationPerThousand} / 1000字`
  ].join("\n");
}

function comparisonCalibration(result: StyleComparisonResult): string {
  const dimensions = result.dimensions
    .map((item) => `${item.name}：${item.reason}`)
    .join("；");
  const differences = result.differences.join("；");
  return [
    `目标对齐：${result.summary}`,
    `关键维度：${dimensions}`,
    `主要差异：${differences}`
  ].join("\n");
}

function safeSourceLabel(sourceLabel: string): string {
  return Array.from(sourceLabel.replace(/\s+/gu, " ").trim())
    .slice(0, 80)
    .join("");
}

/** Build a compact, source-aware instruction block for the existing book anchor. */
export function buildBookStyleFingerprintAnchor(input: {
  sourceLabel?: string;
  analysisMarkdown?: string;
  comparisonResult?: StyleComparisonResult;
  sampleTexts?: readonly string[];
}): string {
  const source = input.sourceLabel
    ? `来源：本地真实样章拆书 / 文风比对（${safeSourceLabel(input.sourceLabel)}）`
    : "来源：本地真实样章分析";
  const stats = measureTextRhythmStats(input.sampleTexts ?? []);
  const formattedStats = stats
    ? formatStats(stats, input.sampleTexts ?? [])
    : null;
  const analysis =
    input.analysisMarkdown === undefined
      ? null
      : extractActionableStyleExcerpt(input.analysisMarkdown, 1400);
  const comparison = input.comparisonResult
    ? comparisonCalibration(input.comparisonResult)
    : null;
  const fixed = [
    source,
    ...(formattedStats ? [formattedStats] : []),
    ...(analysis === null ? [] : ["【提炼文风与情绪指令】"]),
    ...(comparison === null ? [] : ["【文风比对校准要点】"]),
    "【使用边界】仅对齐以上定量节奏、对白密度、分段习惯与情绪起伏结构，严禁照抄参考样本的人物名、设定名或原文句子。"
  ];
  const fixedLength = codePointLength(fixed.join("\n\n"));
  const remaining = Math.max(
    0,
    Math.min(2200, STYLE_ANCHOR_MAX_CHARACTERS) - fixedLength - 8
  );
  const hasAnalysis = analysis !== null;
  const hasComparison = comparison !== null;
  const comparisonBudget = hasComparison
    ? Math.min(1200, hasAnalysis ? Math.floor(remaining * 0.48) : remaining)
    : 0;
  const analysisBudget = hasAnalysis
    ? Math.min(1400, remaining - comparisonBudget)
    : 0;
  const sections = [source];
  if (formattedStats) sections.push(formattedStats);
  if (analysis !== null) {
    const excerpt = truncateAtBoundary(analysis, analysisBudget);
    sections.push(
      ["【提炼文风与情绪指令】", excerpt].filter(Boolean).join("\n")
    );
  }
  if (comparison !== null) {
    sections.push(
      ["【文风比对校准要点】", truncateAtBoundary(comparison, comparisonBudget)]
        .filter(Boolean)
        .join("\n")
    );
  }
  sections.push(fixed.at(-1)!);
  return truncateAtBoundary(
    sections.join("\n\n"),
    Math.min(2200, STYLE_ANCHOR_MAX_CHARACTERS)
  );
}
