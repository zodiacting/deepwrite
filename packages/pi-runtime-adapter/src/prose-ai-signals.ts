import {
  nonWhitespaceLength,
  scanProseBodyDialogue,
  splitProseBody,
  splitProseSentences
} from "./prose-paragraphs";

export interface ProseAiSignalHit {
  label: string;
  count: number;
  /** Unique 1-based body paragraph numbers, capped at three. */
  paragraphs: number[];
}

export interface ProseAiSignalsReport {
  hardHits: ProseAiSignalHit[];
  warnings: ProseAiSignalHit[];
}

const HARD_SIGNALS: readonly (readonly [string, RegExp])[] = [
  ["嘴角勾起一抹", /嘴角(?:微微)?(?:勾起|上扬|扬起)一(?:抹|丝)/gu],
  ["眼神微眯", /眼神微眯/gu],
  ["空气仿佛凝固", /空气仿佛凝固/gu],
  ["心中涌起一股", /心中涌起一股/gu],
  ["垂下眼睑", /垂下眼睑/gu],
  ["心头微凛", /心头微凛/gu],
  ["呼吸微顿", /呼吸微顿/gu],
  ["纤毫毕现", /纤毫毕现/gu],
  ["暗金冷泽", /暗金冷泽/gu],
  ["阻滞感骤然", /阻滞感骤然/gu],
  ["赫然撞入眼底", /赫然撞入眼底/gu],
  ["这不仅是一次", /这不仅是一次/gu],
  ["压下烦躁", /压下(?:心头)?烦躁/gu],
  ["拧紧心神", /拧紧心神/gu],
  ["唯一桎梏", /唯一桎梏/gu],
  ["反哺筋骨", /反哺筋骨/gu],
  ["虎口崩裂", /虎口崩裂/gu],
  ["冰冷的机械音", /冰冷的(?:机械音|电子音)/gu]
];

const SOFT_SIGNALS: readonly (readonly [string, RegExp, number])[] = [
  [
    "否定对举",
    /不是(?:[^，。！？\n]{1,12}?而是|[^。！？\n]{1,24}?[，,；]\s*(?:而|却)?是)/gu,
    2
  ],
  ["连X都", /连[^，。！？!?…\n]{1,10}?都[ \t]*[^\s，。！？!?….\n]/gu, 2],
  ["没有A没有B", /没有[^，。！？\n]{1,8}(?:[，、]\s*)?没有/gu, 1],
  [
    "全知引导",
    /(?:没有人|谁也没|无人)(?:注意到|察觉|发现)|殊不知|(?:他|她|我)(?:并)?不知道的是/gu,
    1
  ],
  ["泛称主语", /(?:^|[。！？\n])人(?:躺|坐|站|靠|蹲|愣)/gu, 1],
  [
    "带状态喻体",
    /像(?:是)?一[个块条只团张]\S{0,8}?(?:正在|被|浸透|燃烧)\S{0,8}?的/gu,
    1
  ],
  [
    "氛围三扎堆",
    /(?<![零一二三四五六七八九十百千万亿])(?:三天三夜|三(?:天|年|百|千|万|十|次|遍|口|道))(?![零一二三四五六七八九十百千万亿])/gu,
    4
  ],
  ["语境黑话", /容错率/gu, 2],
  ["感官套路", /铁锈(?:味|般)|腥甜|喉(?:咙|头)一甜|腐烂.*?发霉|霉味/gu, 2]
];

const METAPHOR =
  /(?:像|宛如|犹如|如同|仿佛)(?:是)?(?:一|个)?[个块条只头把团张根座片]|似的/gu;
const DASH = /——/gu;

function countMatches(text: string, pattern: RegExp): number {
  let count = 0;
  pattern.lastIndex = 0;
  for (const _match of text.matchAll(pattern)) count += 1;
  pattern.lastIndex = 0;
  return count;
}

function collectHit(
  label: string,
  pattern: RegExp,
  narration: string[]
): ProseAiSignalHit {
  const hit: ProseAiSignalHit = { label, count: 0, paragraphs: [] };
  narration.forEach((paragraph, index) => {
    const count = countMatches(paragraph, pattern);
    hit.count += count;
    if (count > 0 && hit.paragraphs.length < 3) hit.paragraphs.push(index + 1);
  });
  return hit;
}

const SENTENCE_SCOPED_SIGNALS = new Set(["否定对举", "连X都", "没有A没有B"]);

function collectSentenceHit(
  label: string,
  pattern: RegExp,
  narration: string[]
): ProseAiSignalHit {
  const hit: ProseAiSignalHit = { label, count: 0, paragraphs: [] };
  narration.forEach((paragraph, index) => {
    let paragraphCount = 0;
    for (const sentence of splitProseSentences(paragraph)) {
      const body = sentence.replace(/[。！？!?….\s]+$/gu, "");
      paragraphCount += countMatches(body, pattern);
    }
    hit.count += paragraphCount;
    if (paragraphCount > 0 && hit.paragraphs.length < 3)
      hit.paragraphs.push(index + 1);
  });
  return hit;
}

function recordParagraph(hit: ProseAiSignalHit, paragraph: number): void {
  hit.count += 1;
  if (hit.paragraphs.length < 3) hit.paragraphs.push(paragraph);
}

/** Signals are evidence for review, not a semantic judgment of viewpoint or quality. */
export function auditProseAiSignals(text: string): ProseAiSignalsReport {
  const { paragraphs, paragraphLineIndices } = splitProseBody(text);
  const dialogueScans = scanProseBodyDialogue(paragraphs, paragraphLineIndices);
  const narration = dialogueScans.map((scan) => scan.narration);
  const unquoted = narration;
  const hardHits = HARD_SIGNALS.map(([label, pattern]) =>
    collectHit(label, pattern, narration)
  ).filter((hit) => hit.count > 0);
  const softHits = SOFT_SIGNALS.map(([label, pattern, threshold]) => ({
    hit: SENTENCE_SCOPED_SIGNALS.has(label)
      ? collectSentenceHit(label, pattern, narration)
      : collectHit(label, pattern, narration),
    threshold
  }));
  const warnings = softHits
    .filter(({ hit, threshold }) => hit.count >= threshold)
    .map(({ hit }) => hit);
  const sentenceWarnings = softHits
    .map(({ hit }) => hit)
    .filter((hit) => ["否定对举", "连X都", "没有A没有B"].includes(hit.label));
  const sentenceWarningCount = sentenceWarnings.reduce(
    (sum, hit) => sum + hit.count,
    0
  );
  if (sentenceWarningCount >= 3) {
    const paragraphsWithWarnings = [
      ...new Set(sentenceWarnings.flatMap((hit) => hit.paragraphs))
    ].slice(0, 3);
    warnings.push({
      label: "高频句式超额",
      count: sentenceWarningCount,
      paragraphs: paragraphsWithWarnings
    });
  }
  const narrationLength = unquoted.reduce(
    (sum, paragraph) => sum + nonWhitespaceLength(paragraph),
    0
  );
  const metaphor = collectHit("比喻偏密", METAPHOR, narration);
  if (
    metaphor.count > 0 &&
    (narration.some((paragraph) => countMatches(paragraph, METAPHOR) >= 3) ||
      metaphor.count * 1000 > narrationLength * 2)
  ) {
    warnings.push(metaphor);
  }
  const dash = collectHit("破折号补述", DASH, narration);
  if (
    dash.count >= 5 ||
    (dash.count >= 4 && dash.count * 1000 >= narrationLength * 3)
  ) {
    warnings.push(dash);
  }

  const telegraph: ProseAiSignalHit = {
    label: "电报连击",
    count: 0,
    paragraphs: []
  };
  const clauses: ProseAiSignalHit = {
    label: "短分句连击",
    count: 0,
    paragraphs: []
  };
  let streak = 0;
  unquoted.forEach((paragraph, index) => {
    const length = nonWhitespaceLength(paragraph);
    const original = paragraphs[index]?.trim() ?? "";
    const isShortNarration =
      length > 0 &&
      length <= 10 &&
      dialogueScans[index]?.dialogueCharacterCount === 0 &&
      !/[“”「」『』"]/u.test(original) &&
      !/^【.*】$/u.test(original);
    streak = isShortNarration ? streak + 1 : 0;
    if (streak === 5) recordParagraph(telegraph, index - 3);
    const sentences = splitProseSentences(paragraph);
    for (const sentence of sentences) {
      const parts = sentence.split(/[，,、；;]/u).filter((part) => part.trim());
      const clauseLength = parts.reduce(
        (sum, part) => sum + nonWhitespaceLength(part),
        0
      );
      if (parts.length >= 5 && clauseLength / parts.length <= 6) {
        recordParagraph(clauses, index + 1);
      }
    }
  });
  if (telegraph.count > 0) warnings.push(telegraph);
  if (clauses.count > 0) warnings.push(clauses);
  return { hardHits, warnings };
}

export function formatProseAiSignalsLine(
  report: ProseAiSignalsReport,
  english = false
): string | null {
  if (report.warnings.length === 0) return null;
  const evidence = report.warnings.map((hit) => {
    const paragraphs = hit.paragraphs.map((number) => `P${number}`).join("/");
    return english
      ? `${hit.label} x${hit.count} (${paragraphs})`
      : `${hit.label}×${hit.count}（${paragraphs}）`;
  });
  return english
    ? `[AI Prose Signal Warnings] ${evidence.join("; ")}`
    : `【AI句式告警】${evidence.join("；")}`;
}
