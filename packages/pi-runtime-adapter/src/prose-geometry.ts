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

const SENTENCE_END = new Set(["。", "！", "？", "!", "?", ".", "…"]);
const SENTENCE_CLOSERS = new Set(["”", "」", "』", '"', "'"]);
const NON_WHITESPACE = /\s/gu;

function nonWhitespaceLength(value: string): number {
  return Array.from(value.replace(NON_WHITESPACE, "")).length;
}

function splitProseSentences(text: string): string[] {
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

/** Deterministic vertical-screen geometry audit for drafted novel chapters. */
export function measureProseGeometry(text: string): ProseGeometryStats | null {
  const normalized = text.replace(/\r\n?/gu, "\n").trim();
  if (!normalized) return null;
  const rawLines = normalized.split("\n");
  const bodyLines = rawLines.filter((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (
      idx === 0 &&
      /^(?:#+\s*)?(?:第\s*[0-9零一二三四五六七八九十百千万]+\s*[章节回]|\d{1,3}[.、\s])\S*/u.test(
        trimmed
      ) &&
      nonWhitespaceLength(trimmed) <= 30
    ) {
      return false;
    }
    return true;
  });
  const lengths = bodyLines
    .map((line) => nonWhitespaceLength(line))
    .filter((len) => len > 0);
  const charCount = lengths.reduce((sum, len) => sum + len, 0);
  if (charCount < 300 || lengths.length === 0) return null;

  const blankGaps = (normalized.match(/\n\s*\n/gu) ?? []).length;
  const blankLineSeparated =
    lengths.length <= 1 || blankGaps >= Math.floor((lengths.length - 1) * 0.7);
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
      (dialogueCharacterCount(bodyLines.join("\n")) / charCount) * 100
    ),
    tailParagraphLength: lengths.at(-1) ?? 0
  };
}

export interface ProseFastGateVerdict {
  status: "PASS" | "ALERT";
  alerts: string[];
  aiClicheHits: string[];
}

const HIGH_SIGNAL_AI_CLICHES = [
  "嘴角勾起一抹",
  "眼神微眯",
  "空气仿佛凝固",
  "心中涌起一股",
  "垂下眼睑",
  "心头微凛",
  "呼吸微顿",
  "纤毫毕现",
  "暗金冷泽",
  "阻滞感骤然",
  "赫然撞入眼底",
  "这不仅是一次"
] as const;

/** Millisecond deterministic red-line audit for drafted prose (shared by team & single-player). */
export function auditProseFastGate(
  text: string,
  precomputed?: ProseGeometryStats | null
): ProseFastGateVerdict | null {
  const stats =
    precomputed === undefined ? measureProseGeometry(text) : precomputed;
  if (!stats) return null;
  const alerts: string[] = [];
  if (!stats.blankLineSeparated) alerts.push("段间未空行");
  if (stats.maxConsecutiveGe50Paragraphs >= 3)
    alerts.push(`连续${stats.maxConsecutiveGe50Paragraphs}段≥50字文字墙`);
  if (stats.ge100ParagraphCount > 0)
    alerts.push(`含${stats.ge100ParagraphCount}段≥100字大段`);
  const aiClicheHits: string[] = [];
  let totalHits = 0;
  for (const phrase of HIGH_SIGNAL_AI_CLICHES) {
    let index = text.indexOf(phrase);
    let count = 0;
    while (index !== -1) {
      count += 1;
      index = text.indexOf(phrase, index + phrase.length);
    }
    if (count > 0) {
      totalHits += count;
      aiClicheHits.push(count > 1 ? `${phrase}×${count}` : phrase);
    }
  }
  if (totalHits >= 3) {
    alerts.push(`高频AI套词(${aiClicheHits.slice(0, 4).join("/")})`);
  }
  return {
    status: alerts.length === 0 ? "PASS" : "ALERT",
    alerts,
    aiClicheHits
  };
}

export function formatProseGeometryReceipt(
  text: string,
  english = false
): string | null {
  const stats = measureProseGeometry(text);
  if (!stats) return null;
  const gate = auditProseFastGate(text, stats);
  if (english) {
    const gateLabel =
      gate?.status === "ALERT"
        ? ` | fast-gate: ALERT (${gate.alerts.join("; ")})`
        : " | fast-gate: PASS";
    return `[Measured Prose Geometry] chars ${stats.charCount} | ${stats.paragraphCount} paras (blank-line spaced: ${stats.blankLineSeparated ? "yes" : "NO"}) | avg para ${stats.avgParagraphLength} | 1-sent paras ${stats.singleSentenceParagraphRatio}% | <=40 chars ${stats.le40ParagraphRatio}% | >=80 chars ${stats.ge80ParagraphRatio}% (>=100 chars: ${stats.ge100ParagraphCount}) | max para ${stats.maxParagraphLength} | max >=50-char streak ${stats.maxConsecutiveGe50Paragraphs} | dialogue ${stats.dialogueRatio}% | tail para ${stats.tailParagraphLength}${gateLabel}`;
  }
  const gateLabel =
    gate?.status === "ALERT"
      ? `｜硬指标机检：ALERT（${gate.alerts.join("；")}）`
      : "｜硬指标机检：PASS（零文字墙/空行合规/低AI套话）";
  return `【程序实测排版几何】非空字数 ${stats.charCount}｜${stats.paragraphCount} 段（段间空行：${stats.blankLineSeparated ? "是" : "否"}）｜段均 ${stats.avgParagraphLength} 字｜单句段 ${stats.singleSentenceParagraphRatio}%｜≤20字 ${stats.le20ParagraphRatio}%｜≤40字 ${stats.le40ParagraphRatio}%｜≥80字 ${stats.ge80ParagraphRatio}%（≥100字 ${stats.ge100ParagraphCount} 段）｜最长段 ${stats.maxParagraphLength} 字｜连续≥50字连击 ${stats.maxConsecutiveGe50Paragraphs} 段｜对白 ${stats.dialogueRatio}%｜尾段 ${stats.tailParagraphLength} 字${gateLabel}`;
}
