import {
  auditProseAiSignals,
  formatProseAiSignalsLine,
  type ProseAiSignalsReport
} from "./prose-ai-signals";
import type { AntiAiMode } from "./anti-ai-mode";
import { ANTI_AI_MODE } from "./anti-ai-mode";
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
  const activeMode = mode ?? ANTI_AI_MODE;
  const receipt = english
    ? `[Measured Prose Geometry] chars ${stats.charCount} | paragraphs ${stats.paragraphCount}`
    : `【程序实测排版几何】非空字数 ${stats.charCount}｜段数 ${stats.paragraphCount}`;
  // Detailed geometry remains available in measureProseGeometry for diagnostics,
  // but never becomes a paragraph-length target in the model's tool results.
  if (activeMode === "display") return receipt;
  const warning = formatProseAiSignalsLine(
    auditProseAiSignals(text, tier),
    english,
    activeMode
  );
  return warning ? `${receipt}\n${warning}` : receipt;
}
