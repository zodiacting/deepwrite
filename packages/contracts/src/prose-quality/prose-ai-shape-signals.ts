import type {
  RecordProseSignal,
  ProseAiSignalsReport
} from "./prose-ai-signals";
import type { ProseGenreTier } from "./prose-genre-tier";
import {
  nonWhitespaceLength,
  splitProseSentences,
  type ProseDialogueScan
} from "./prose-paragraphs";

const CLAUSE_BREAK = /[，,。！？!?；;：:、…—.\n]+/gu;
const ACTION_BREAK = /[，,；;]/gu;
const BRACKET_DELIMITER = /[【】]/gu;
const width = (value: string) =>
  nonWhitespaceLength(value.replace(/[\p{P}\p{S}]/gu, ""));

function fragments(text: string, separator: RegExp) {
  let start = 0;
  const parts: { text: string; offset: number }[] = [];
  for (const match of text.matchAll(separator)) {
    if (match.index! > start)
      parts.push({ text: text.slice(start, match.index!), offset: start });
    start = match.index! + match[0].length;
  }
  if (start < text.length)
    parts.push({ text: text.slice(start), offset: start });
  return parts;
}

export function collectProseShapeSignals(
  paragraphs: readonly string[],
  scans: readonly ProseDialogueScan[],
  tier: ProseGenreTier | undefined,
  record: RecordProseSignal
): ProseAiSignalsReport["readings"] {
  const lengths: number[] = [];
  const window: number[] = [];
  const seenSentences = new Set<string>();
  const chapterRatio = { scope: "chapter-ratio" } as const;
  const tierOptions = { displayOnly: !tier };
  let dialogueRows = 0;
  let pureRows = 0;
  let pureStreak = 0;
  let chorus = 0;
  let panel = 0;
  let shortStreak = 0;
  let lastBeat = -2;
  let lastLong = -2;
  let bracketCount = 0;
  let firstDialogue = 0;
  let uniformWindow = false;
  paragraphs.forEach((paragraph, row) => {
    const { narration, dialogueCharacterCount } = scans[row]!;
    const proseLength = width(narration);
    const pure = dialogueCharacterCount > 0 && !proseLength;
    if (dialogueCharacterCount && dialogueRows++ === 0) firstDialogue = row;
    if (pure) pureRows += 1;
    pureStreak = pure ? pureStreak + 1 : 0;
    chorus = pure && /[！!]/u.test(paragraph) ? chorus + 1 : 0;
    if (pureStreak === 4) record(6, "纯台词连击", row);
    if (chorus === 3) record(6, "群演合唱", row);

    let boxStart = -1;
    const boxes: string[] = [];
    for (const delimiter of paragraph.matchAll(BRACKET_DELIMITER)) {
      if (delimiter[0] === "【") boxStart = delimiter.index!;
      else if (boxStart >= 0) {
        const box = paragraph.slice(boxStart, delimiter.index! + 1);
        boxes.push(box);
        if (nonWhitespaceLength(box.slice(1, -1)) > 60)
          record(14, "方括号", row, boxStart);
        boxStart = -1;
      }
    }
    bracketCount += boxes.length;
    panel = boxes.length === 1 && boxes[0] === paragraph.trim() ? panel + 1 : 0;
    if (panel === 5) record(14, "方括号", row);

    const isPureBox = boxes.length === 1 && boxes[0] === paragraph.trim();
    const isNarration =
      dialogueCharacterCount === 0 && proseLength > 0 && boxes.length === 0;
    const paragraphLength = nonWhitespaceLength(paragraph);
    shortStreak = isNarration && paragraphLength <= 10 ? shortStreak + 1 : 0;
    if (shortStreak === 4) record(8, "电报连击", row, 0, tierOptions);
    if (isNarration && proseLength <= 6) {
      record(8, "独段节拍器", row, 0, { ...tierOptions, quota: 5 });
      if (lastBeat === row - 1) record(8, "独段相邻", row, 0, tierOptions);
      lastBeat = row;
    }
    if (!isPureBox && paragraphLength > (tier === "C" ? 80 : 50)) {
      record(9, "超长段", row, 0, { ...tierOptions, quota: 2 });
      if (lastLong === row - 1) record(9, "超长段相邻", row, 0, tierOptions);
      lastLong = row;
    }
    let sentenceCursor = 0;
    for (const sentence of splitProseSentences(paragraph)) {
      const offset = paragraph.indexOf(sentence, sentenceCursor);
      sentenceCursor = offset + sentence.length;
      const size = nonWhitespaceLength(sentence);
      if (size && !isPureBox) lengths.push(size);
      if (!isPureBox && size > (tier === "C" ? 40 : 30))
        record(9, "超长句", row, offset, { ...tierOptions, quota: 3 });
      if (narration.slice(offset, sentenceCursor) !== sentence) {
        window.length = 0;
        uniformWindow = false;
        continue;
      }
      if (size >= 8) {
        if (seenSentences.has(sentence)) record(18, "复读句", row, offset);
        else seenSentences.add(sentence);
      }
      if (size) window.push(size);
      if (window.length > 8) window.shift();
      if (window.length === 8) {
        const mean = window.reduce((sum, value) => sum + value, 0) / 8;
        const uniform =
          Math.sqrt(
            window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / 8
          ) /
            mean <
          0.2;
        if (uniform && !uniformWindow)
          record(5, "句长过匀", row, offset, { displayOnly: true });
        uniformWindow = uniform;
      }
    }
    let narrationCursor = 0;
    for (const sentence of splitProseSentences(narration)) {
      const offset = narration.indexOf(sentence, narrationCursor);
      narrationCursor = offset + sentence.length;
      if ((sentence.match(/、/gu)?.length ?? 0) >= 2)
        record(1, "顿号枚举", row, offset, { quota: 2 });
      const actionParts = fragments(sentence, ACTION_BREAK).map((part) =>
        nonWhitespaceLength(part.text)
      );
      if (
        actionParts.length >= 5 &&
        actionParts.every((size) => size > 0 && size <= 8)
      )
        record(5, "动作连击", row, offset, { scope: "scene-exception" });
      let four = 0;
      let parallel = 0;
      let prefix = "";
      for (const part of fragments(sentence, CLAUSE_BREAK)) {
        const start = part.text.trim().slice(0, 2);
        const size = nonWhitespaceLength(part.text);
        four = size === 4 ? four + 1 : 0;
        parallel =
          start.length === 2 ? (start === prefix ? parallel + 1 : 1) : 0;
        prefix = start;
        if (four === 3) record(5, "四字堆叠", row, offset + part.offset);
        if (parallel === 3) record(5, "排比三连", row, offset + part.offset);
        if (!isPureBox && size > (tier === "C" ? 25 : 20))
          record(8, "长分句", row, offset + part.offset, {
            ...tierOptions,
            quota: 3
          });
        if (
          (part.text.match(/的(?!确)/gu)?.length ?? 0) -
            (part.text.match(/目的/gu)?.length ?? 0) >=
          3
        )
          record(7, "定语堆叠", row, offset + part.offset, { quota: 2 });
      }
    }
  });
  const ratio = dialogueRows ? pureRows / dialogueRows : 0;
  if (dialogueRows >= 8 && (ratio < 0.35 || ratio > 0.65))
    record(6, "纯台词比例", firstDialogue, 0, chapterRatio);
  lengths.sort((left, right) => left - right);
  const middle = Math.floor(lengths.length / 2);
  const sentenceMedian =
    lengths.length % 2
      ? lengths[middle]!
      : ((lengths[middle - 1] ?? 0) + (lengths[middle] ?? 0)) / 2;
  return {
    sentenceMedian,
    pureDialogueRatio: Math.round(ratio * 100),
    bracketCount
  };
}
