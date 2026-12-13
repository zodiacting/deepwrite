import { ANTI_AI_MODE, antiAiModeLabel, type AntiAiMode } from "./anti-ai-mode";
import { collectProseShapeSignals } from "./prose-ai-shape-signals";
import { filterProseAiSignalHits } from "./prose-ai-receipt";
import {
  ADVERBIAL,
  ATMOSPHERIC_THREE,
  FILLER,
  HARD_SIGNALS,
  METAPHOR,
  NARRATION_PATTERNS,
  NARRATION_SUMMARY,
  ONOMATOPOEIA,
  OPENING_CLICHE,
  SENSORY,
  SENTENCE_PATTERNS,
  SOUND_ONLY,
  STATEFUL_METAPHOR,
  SYMBOL,
  TIMESTAMP,
  TRAILING_SUMMARY
} from "./prose-ai-patterns";
import type { ProseGenreTier } from "./prose-genre-tier";
import {
  nonWhitespaceLength,
  scanProseBodyDialogue,
  splitProseBody
} from "./prose-paragraphs";

export interface ProseAiSignalEvidence {
  standard: `S${number}`;
  label: string;
  paragraph: number;
  snippet: string;
  mandatory: boolean;
  needsEdit: boolean;
  position: "any" | "opening" | "ending";
  scope: "local" | "chapter-ratio" | "scene-exception";
}

export interface ProseAiSignalHit {
  label: string;
  count: number;
  paragraphs: number[];
}

export interface ProseAiSignalsReport {
  hardHits: ProseAiSignalHit[];
  hits: ProseAiSignalEvidence[];
  readings: {
    sentenceMedian: number;
    pureDialogueRatio: number;
    bracketCount: number;
  };
}

export { filterProseAiSignalHits } from "./prose-ai-receipt";

interface SignalOptions {
  quota?: number;
  group?: string;
  displayOnly?: boolean;
  position?: ProseAiSignalEvidence["position"];
  scope?: ProseAiSignalEvidence["scope"];
}

export type RecordProseSignal = (
  standard: number,
  label: string,
  row: number,
  offset?: number,
  options?: SignalOptions
) => void;

function snippetAt(text: string, offset: number): string {
  let start = Math.max(0, offset - 3);
  if (/[\uDC00-\uDFFF]/u.test(text[start] ?? "")) start -= 1;
  return Array.from(text.slice(start, start + 24))
    .slice(0, 12)
    .join("");
}

function overlaps(
  offset: number,
  length: number,
  spans: readonly [number, number][]
): boolean {
  return spans.some(([start, end]) => offset < end && offset + length > start);
}

let commonHan: Set<string> | undefined;
function commonHanCharacters(): Set<string> {
  if (commonHan) return commonHan;
  const bytes = new Uint8Array(3755 * 2);
  for (let index = 0; index < 3755; index += 1) {
    bytes[index * 2] = 0xb0 + Math.floor(index / 94);
    bytes[index * 2 + 1] = 0xa1 + (index % 94);
  }
  return (commonHan = new Set(new TextDecoder("gbk").decode(bytes)));
}

/** Evidence uses 1-based splitProseBody rows; rules never alter the manuscript. */
export function auditProseAiSignals(
  text: string,
  tier?: ProseGenreTier
): ProseAiSignalsReport {
  const { paragraphs, paragraphLineIndices } = splitProseBody(text);
  const scans = scanProseBodyDialogue(paragraphs, paragraphLineIndices, true);
  // Quoted emphasis remains a symbol readout, never prose-pattern evidence.
  const narrations = scanProseBodyDialogue(paragraphs, paragraphLineIndices);
  const hits: ProseAiSignalEvidence[] = [];
  const weakByRow = new Map<number, { offset: number; label: string }[]>();
  const hardHits = new Map<string, ProseAiSignalHit>();
  const quotas = new Map<string, number>();
  const record: RecordProseSignal = (
    standard,
    label,
    row,
    offset = 0,
    options = {}
  ) => {
    const {
      quota = 0,
      group = label,
      position = "any",
      scope = "local",
      displayOnly = false
    } = options;
    const count = (quotas.get(group) ?? 0) + 1;
    quotas.set(group, count);
    const advisory =
      ([1, 3, 5, 8, 9].includes(standard) &&
        !HARD_SIGNALS.some(([name]) => name === label)) ||
      label === "尾段过长";
    if (
      advisory &&
      !displayOnly &&
      scope === "local" &&
      [1, 3, 5].includes(standard) &&
      narrations[row]!.narration[offset] !== "\n"
    ) {
      const weak = weakByRow.get(row) ?? [];
      weak.push({ offset, label });
      weakByRow.set(row, weak);
    }
    hits.push({
      standard: `S${standard}`,
      label,
      paragraph: row + 1,
      snippet: snippetAt(paragraphs[row]!, offset),
      mandatory: !displayOnly && !advisory && quota === 0,
      needsEdit: !displayOnly && !advisory && count > quota,
      position,
      scope
    });
  };
  const length = paragraphs.reduce(
    (sum, paragraph) => sum + nonWhitespaceLength(paragraph),
    0
  );
  const adverbQuota = Math.floor((length * 3) / 1000);
  const chapterRatio = { scope: "chapter-ratio" } as const;
  const opening = { position: "opening" } as const;
  const ending = { position: "ending" } as const;
  const metaphors: { row: number; offset: number }[] = [];
  const timestamps: { row: number; offset: number }[] = [];
  const narrationHan = new Map<string, { row: number; offset: number }>();
  const hanCounts = new Map<string, number>();
  let narrationLength = 0;
  let priorLength = 0;

  paragraphs.forEach((paragraph, row) => {
    const { narration } = narrations[row]!;
    const { emphasisOffsets } = scans[row]!;
    const ignored: [number, number][] = [];
    const match = (
      pattern: RegExp,
      callback: (found: RegExpMatchArray) => void
    ) => {
      for (const found of narration.matchAll(pattern)) callback(found);
    };
    for (const [label, pattern] of HARD_SIGNALS)
      match(pattern, (found) => {
        const existing = hardHits.get(label) ?? {
          label,
          count: 0,
          paragraphs: []
        };
        existing.count += 1;
        if (existing.paragraphs.at(-1) !== row + 1)
          existing.paragraphs.push(row + 1);
        hardHits.set(label, existing);
        ignored.push([found.index!, found.index! + found[0].length]);
        record(3, label, row, found.index);
      });
    ignored.sort(([left], [right]) => left - right);
    let ignoredIndex = 0;
    match(FILLER, (found) => {
      while (ignored[ignoredIndex] && ignored[ignoredIndex]![1] <= found.index!)
        ignoredIndex += 1;
      if (
        !overlaps(
          found.index!,
          found[0].length,
          ignored.slice(ignoredIndex, ignoredIndex + 1)
        )
      )
        record(3, found[0], row, found.index);
    });
    for (const [standard, label, pattern, quota] of NARRATION_PATTERNS)
      match(pattern, (found) =>
        record(standard, label, row, found.index, { quota })
      );
    const sentenceMatches = SENTENCE_PATTERNS.flatMap(([label, pattern]) =>
      // Keep the existing contrast around quoted terms (不是“甲”，是乙),
      // but never start a prose match inside quoted material itself.
      Array.from(
        (label === "否定对举" ? scans[row]!.narration : narration).matchAll(
          pattern
        )
      )
        .filter((found) => narration[found.index!] !== "\n")
        .map((found) => ({ label, offset: found.index! }))
    );
    sentenceMatches.sort((left, right) => left.offset - right.offset);
    for (const { label, offset } of sentenceMatches)
      record(3, label, row, offset, { quota: 2, group: "三类句式" });

    for (const offset of emphasisOffsets) record(1, "强调引号", row, offset);
    for (const found of paragraph.matchAll(SYMBOL)) {
      const offset = found.index!;
      const symbol = found[0];
      if (/[‘’'「」『』“”"]/u.test(symbol) && narration[offset] === "\n")
        continue;
      record(1, "符号与括号", row, offset);
    }
    const onlySound = SOUND_ONLY.test(
      paragraph.trim().replace(/^[“"]|[”"]$/gu, "")
    );
    if (onlySound) {
      record(2, "拟声独段", row, 0, { quota: 1 });
      record(2, "拟声", row, 0, { quota: 3 });
    } else
      match(ONOMATOPOEIA, (found) =>
        record(2, "拟声", row, found.index, { quota: 3 })
      );
    if (row === 0) {
      const soundOffset = onlySound ? 0 : narration.search(ONOMATOPOEIA);
      if (soundOffset >= 0) record(2, "首段拟声", row, soundOffset, opening);
      if (OPENING_CLICHE.test(narration))
        record(16, "开章套话", row, 0, opening);
    }
    match(SENSORY, (found) => {
      if (
        found[0] === "冰冷" &&
        priorLength < 300 &&
        priorLength +
          nonWhitespaceLength(paragraph.slice(0, Math.min(found.index!, 600))) <
          300
      )
        record(3, "开篇冷感", row, found.index, opening);
      record(3, "感官套路", row, found.index, { quota: 1 });
    });
    priorLength += nonWhitespaceLength(paragraph);
    match(STATEFUL_METAPHOR, (found) =>
      record(3, "带状态喻体", row, found.index)
    );
    const localMetaphors = Array.from(narration.matchAll(METAPHOR));
    if (localMetaphors.filter((found) => found[0].startsWith("像")).length >= 2)
      for (const found of localMetaphors.filter((item) =>
        item[0].startsWith("像")
      ))
        record(3, "单段多个像", row, found.index);
    for (const found of localMetaphors)
      metaphors.push({ row, offset: found.index! });
    narrationLength += nonWhitespaceLength(narration);
    match(ATMOSPHERIC_THREE, (found) =>
      record(3, "氛围三扎堆", row, found.index, { quota: 3 })
    );
    const quoted = Array.from(paragraph.matchAll(ATMOSPHERIC_THREE)).filter(
      (found) => narration[found.index!] === "\n"
    );
    for (const found of quoted)
      record(3, "氛围三扎堆（对白）", row, found.index, { quota: 3 });
    match(ADVERBIAL, (found) =>
      record(7, "地字状语", row, found.index, {
        ...chapterRatio,
        quota: adverbQuota
      })
    );
    if (row >= paragraphs.length - 2)
      match(TRAILING_SUMMARY, (found) =>
        record(17, "总结式收尾", row, found.index, ending)
      );
    match(NARRATION_SUMMARY, (found) =>
      record(17, "旁白复述点题", row, found.index, {
        position: row >= paragraphs.length - 2 ? "ending" : "any"
      })
    );
    if (row === paragraphs.length - 1 && nonWhitespaceLength(paragraph) > 45)
      record(17, "尾段过长", row, 0, ending);
    if (TIMESTAMP.test(narration)) timestamps.push({ row, offset: 0 });
    for (const found of paragraph.matchAll(/\p{Script=Han}/gu)) {
      const char = found[0];
      hanCounts.set(char, (hanCounts.get(char) ?? 0) + 1);
      if (
        narration[found.index!] !== "\n" &&
        !commonHanCharacters().has(char) &&
        !narrationHan.has(char)
      )
        narrationHan.set(char, { row, offset: found.index! });
    }
  });
  if (metaphors.length * 1000 > Math.max(narrationLength, 500) * 2)
    for (const { row, offset } of metaphors)
      record(3, "比喻偏密", row, offset, chapterRatio);
  if (timestamps.length >= 2)
    for (const { row, offset } of timestamps)
      record(22, "时间戳流水", row, offset);
  for (const [char, { row, offset }] of narrationHan)
    if (hanCounts.get(char)! <= 2)
      record(10, `生僻字·${char}`, row, offset, { displayOnly: true });
  const readings = collectProseShapeSignals(
    paragraphs,
    narrations,
    tier,
    record
  );
  for (const [row, weak] of weakByRow) {
    // A phrase detected by two rules is still only one location.
    if (
      new Set(weak.map(({ offset }) => offset)).size < 3 ||
      new Set(weak.map(({ label }) => label)).size < 2
    )
      continue;
    hits.push({
      standard: "S3",
      label: "同段AI味扎堆",
      paragraph: row + 1,
      snippet: snippetAt(paragraphs[row]!, weak[0]!.offset),
      mandatory: false,
      needsEdit: true,
      position: row >= paragraphs.length - 2 ? "ending" : "any",
      scope: "local"
    });
  }
  hits.sort(
    (left, right) =>
      Number(left.standard.slice(1)) - Number(right.standard.slice(1)) ||
      left.paragraph - right.paragraph
  );
  return {
    hardHits: HARD_SIGNALS.flatMap(([label]) => hardHits.get(label) ?? []),
    hits,
    readings
  };
}

export function formatProseAiSignalsLine(
  report: ProseAiSignalsReport,
  english = false,
  mode: AntiAiMode = ANTI_AI_MODE
): string {
  // Ordinary delivery is not a request to audit or rewrite the author's voice.
  if (mode === "display") return "";
  const edits = filterProseAiSignalHits(report, { needsEditOnly: true }).filter(
    (hit) =>
      hit.scope === "local" && hit.standard !== "S8" && hit.standard !== "S9"
  );
  const standards = new Set(edits.map(({ standard }) => standard)).size;
  const label = antiAiModeLabel(mode, english);
  const header = english
    ? `[AI Prose Signal Warnings] Review clues (${label}): ${edits.length ? `${standards} kinds / ${edits.length} locations; verify in context` : "No targeted clues"}`
    : `【AI句式告警】核读线索（${label}）：${edits.length ? `${standards} 类 / ${edits.length} 处，请结合上下文核对` : "无定向线索"}`;
  const groups = new Map<string, ProseAiSignalEvidence[]>();
  for (const hit of edits) {
    const key = `${hit.standard} ${hit.label}`;
    const group = groups.get(key);
    if (group) group.push(hit);
    else groups.set(key, [hit]);
  }
  let line = header;
  let evidence = 0;
  let remaining = edits.length;
  const suffix = (count: number) =>
    count ? (english ? ` | ${count} more` : `｜另有 ${count} 处`) : "";
  for (const [key, group] of groups) {
    const allMandatory = group[0]!.mandatory;
    let kept = 0;
    let notes = "";
    for (const hit of group) {
      if (allMandatory && evidence + kept >= 10) break;
      const note = `P${hit.paragraph}${allMandatory ? `「${hit.snippet}」` : ""}`;
      const next = `${notes}${kept ? "/" : ""}${note}`;
      if (
        line.length +
          key.length +
          next.length +
          suffix(remaining - kept - 1).length +
          32 >
        600
      )
        break;
      notes = next;
      kept += 1;
    }
    if (!kept) break;
    line += `｜${key}×${group.length}（${notes}）`;
    if (allMandatory) evidence += kept;
    remaining -= kept;
    if (kept < group.length) break;
  }
  return line + suffix(remaining);
}
