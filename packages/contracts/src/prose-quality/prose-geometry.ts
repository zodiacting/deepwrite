import {
  auditProseAiSignals,
  formatProseAiSignalsLine,
  type ProseAiSignalsReport
} from "./prose-ai-signals";
import type { AntiAiMode } from "./anti-ai-mode";
import type { ProseGenreTier } from "./prose-genre-tier";
import {
  nonWhitespaceLength,
  scanProseBodyDialogue,
  splitProseBody,
  splitProseSentences
} from "./prose-paragraphs";

export interface ProseGeometryStats {
  charCount: number;
  paragraphCount: number;
  blankLineSeparated: boolean;
  avgParagraphLength: number;
  singleSentenceParagraphRatio: number;
  le20ParagraphRatio: number;
  le40ParagraphRatio: number;
  ge80ParagraphRatio: number;
  ge100ParagraphCount: number;
  maxParagraphLength: number;
  maxConsecutiveGe50Paragraphs: number;
  dialogueRatio: number;
  tailParagraphLength: number;
}

/** Deterministic vertical-screen geometry audit for drafted novel chapters. */
export function measureProseGeometry(text: string): ProseGeometryStats | null {
  const {
    normalized,
    paragraphs: bodyLines,
    paragraphLineIndices
  } = splitProseBody(text);
  if (!normalized) return null;
  const lengths = bodyLines
    .map((line) => nonWhitespaceLength(line))
    .filter((len) => len > 0);
  const charCount = lengths.reduce((sum, len) => sum + len, 0);
  if (charCount < 300 || lengths.length === 0) return null;

  const blankGaps = paragraphLineIndices
    .slice(1)
    .reduce(
      (count, lineIndex, index) =>
        count + (lineIndex - paragraphLineIndices[index]! > 1 ? 1 : 0),
      0
    );
  const blankLineSeparated =
    lengths.length <= 1 || blankGaps >= Math.floor((lengths.length - 1) * 0.7);
  const dialogueScans = scanProseBodyDialogue(bodyLines, paragraphLineIndices);
  const singleSentenceCount = bodyLines.filter(
    (line) => splitProseSentences(line).length <= 1
  ).length;
  let streak = 0;
  let maxConsecutiveGe50Paragraphs = 0;
  for (const len of lengths) {
    if (len >= 50) {
      streak += 1;
      if (streak > maxConsecutiveGe50Paragraphs) {
        maxConsecutiveGe50Paragraphs = streak;
      }
    } else {
      streak = 0;
    }
  }
  const pct = (count: number) => Math.round((count / lengths.length) * 100);
  const pct1 = (count: number) =>
    Math.round((count / lengths.length) * 1000) / 10;

  return {
    charCount,
    paragraphCount: lengths.length,
    blankLineSeparated,
    avgParagraphLength: Math.round((charCount / lengths.length) * 10) / 10,
    singleSentenceParagraphRatio: pct(singleSentenceCount),
    le20ParagraphRatio: pct(lengths.filter((len) => len <= 20).length),
    le40ParagraphRatio: pct(lengths.filter((len) => len <= 40).length),
    ge80ParagraphRatio: pct1(lengths.filter((len) => len >= 80).length),
    ge100ParagraphCount: lengths.filter((len) => len >= 100).length,
    maxParagraphLength: Math.max(...lengths),
    maxConsecutiveGe50Paragraphs,
    dialogueRatio: Math.round(
      (dialogueScans.reduce(
        (count, scan) => count + scan.dialogueCharacterCount,
        0
      ) /
        charCount) *
        100
    ),
    tailParagraphLength: lengths.at(-1) ?? 0
  };
}

export interface ProseFastGateVerdict {
  status: "PASS" | "ALERT";
  alerts: string[];
  aiClicheHits: string[];
  aiSignals?: ProseAiSignalsReport;
}

/** Millisecond deterministic red-line audit for drafted prose (shared by team & single-player). */
export function auditProseFastGate(
  text: string,
  precomputed?: ProseGeometryStats | null,
  tier?: ProseGenreTier
): ProseFastGateVerdict | null {
  const stats =
    precomputed === undefined ? measureProseGeometry(text) : precomputed;
  if (!stats) return null;
  const alerts: string[] = [];
  if (!stats.blankLineSeparated) alerts.push("段间未空行");
  // Length and rhythm are readings, not reasons to rewrite natural prose.
  // Only an extreme unbroken block is a structural readability failure.
  if (stats.maxParagraphLength > 600) alerts.push("存在超过600字的未分段正文");
  const aiSignals = auditProseAiSignals(text, tier);
  const aiClicheHits = aiSignals.hardHits.map(({ label, count }) =>
    count > 1 ? `${label}×${count}` : label
  );
  const totalHits = aiSignals.hardHits.reduce((sum, hit) => sum + hit.count, 0);
  if (totalHits >= 3) {
    alerts.push(`高频AI套词(${aiClicheHits.slice(0, 4).join("/")})`);
  }
  return {
    status: alerts.length === 0 ? "PASS" : "ALERT",
    alerts,
    aiClicheHits,
    aiSignals
  };
}

export function formatProseGeometryReceipt(
  text: string,
  english = false,
  tier?: ProseGenreTier,
  mode?: AntiAiMode
): string | null {
  const stats = measureProseGeometry(text);
  if (!stats) return null;
  const gate = auditProseFastGate(text, stats, tier);
  const warningLine = gate?.aiSignals
    ? formatProseAiSignalsLine(gate.aiSignals, english, mode)
    : null;
  const warningSuffix = warningLine ? `\n${warningLine}` : "";
  const readings = gate?.aiSignals?.readings;
  const readingSuffix = !readings
    ? ""
    : english
      ? ` | median sentence ${readings.sentenceMedian} | pure dialogue paras ${readings.pureDialogueRatio}% | 【】 boxes ${readings.bracketCount}`
      : `｜单句中位 ${readings.sentenceMedian} 字｜纯台词段 ${readings.pureDialogueRatio}%｜【】框 ${readings.bracketCount} 个`;
  if (english) {
    const gateLabel =
      gate?.status === "ALERT"
        ? ` | fast-gate: ALERT (${gate.alerts.join("; ")})`
        : gate?.aiClicheHits.length
          ? ` | fast-gate: PASS (cliché hints: ${gate.aiClicheHits.join("/")})`
          : " | fast-gate: PASS";
    return `[Measured Prose Geometry] chars ${stats.charCount} | ${stats.paragraphCount} paras (blank-line spaced: ${stats.blankLineSeparated ? "yes" : "NO"}) | avg para ${stats.avgParagraphLength} | 1-sent paras ${stats.singleSentenceParagraphRatio}% | <=40 chars ${stats.le40ParagraphRatio}% | >=80 chars ${stats.ge80ParagraphRatio}% (>=100 chars: ${stats.ge100ParagraphCount}) | max para ${stats.maxParagraphLength} | max >=50-char streak ${stats.maxConsecutiveGe50Paragraphs} | dialogue ${stats.dialogueRatio}% | tail para ${stats.tailParagraphLength}${readingSuffix}${gateLabel}${warningSuffix}`;
  }
  const gateLabel =
    gate?.status === "ALERT"
      ? `｜硬指标机检：ALERT（${gate.alerts.join("；")}）`
      : gate?.aiClicheHits.length
        ? `｜硬指标机检：PASS（零文字墙/空行合规；套词提示：${gate.aiClicheHits.join("/")}）`
        : "｜硬指标机检：PASS（零文字墙/空行合规/零硬套词）";
  return `【程序实测排版几何】非空字数 ${stats.charCount}｜${stats.paragraphCount} 段（段间空行：${stats.blankLineSeparated ? "是" : "否"}）｜段均 ${stats.avgParagraphLength} 字｜单句段 ${stats.singleSentenceParagraphRatio}%｜≤20字 ${stats.le20ParagraphRatio}%｜≤40字 ${stats.le40ParagraphRatio}%｜≥80字 ${stats.ge80ParagraphRatio}%（≥100字 ${stats.ge100ParagraphCount} 段）｜最长段 ${stats.maxParagraphLength} 字｜连续≥50字连击 ${stats.maxConsecutiveGe50Paragraphs} 段｜对白 ${stats.dialogueRatio}%｜尾段 ${stats.tailParagraphLength} 字${readingSuffix}${gateLabel}${warningSuffix}`;
}
