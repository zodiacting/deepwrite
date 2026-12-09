export function nonWhitespaceLength(value: string): number {
  return Array.from(value.replace(/\s/gu, "")).length;
}

const DIALOGUE_OPENERS: Readonly<Record<string, string>> = {
  "“": "”",
  "「": "」",
  "『": "』",
  '"': '"'
};

export interface ProseDialogueScan {
  /** Original paragraph with dialogue content replaced by hard boundaries. */
  narration: string;
  /** Dialogue content, excluding opening and closing delimiters. */
  dialogue: string;
  dialogueCharacterCount: number;
  emphasisOffsets: number[];
}

function scanProseDialogueBlock(
  paragraphs: readonly string[],
  distinguishEmphasis: boolean
): ProseDialogueScan[] {
  const text = paragraphs.join("\n");
  const dialogueMask = new Uint8Array(text.length);
  const delimiterMask = new Uint8Array(text.length);
  const emphasisMask = new Uint8Array(text.length);
  const quoteStack: { start: number; closer: string }[] = [];
  const pairs: { start: number; end: number }[] = [];
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (quoteStack.length > 0) {
      if (
        char === "\\" &&
        index + 1 < text.length &&
        /[“”「」『』"]/u.test(text[index + 1]!)
      ) {
        delimiterMask[index] = 1;
        dialogueMask[index + 1] = 1;
        index += 2;
        continue;
      }
      const activeQuote = quoteStack.at(-1)!;
      if (char === activeQuote.closer) {
        quoteStack.pop();
        pairs.push({ start: activeQuote.start, end: index });
        index += 1;
        continue;
      }
      const nestedCloser = DIALOGUE_OPENERS[char];
      if (nestedCloser) {
        quoteStack.push({ start: index, closer: nestedCloser });
        index += 1;
        continue;
      }
      index += 1;
      continue;
    }
    const closer = DIALOGUE_OPENERS[char];
    if (closer) {
      if (distinguishEmphasis && /[“"]/u.test(char)) {
        const previous = text.slice(Math.max(0, index - 1), index);
        const end = text
          .slice(index + 1, index + 14)
          .search(/[”"\n。！？!?…]/u);
        if (
          end >= 1 &&
          end <= 10 &&
          text[index + 1 + end] === closer &&
          /[^\s：:。！？!?…]/u.test(previous)
        ) {
          emphasisMask[index] = 1;
          index += end + 2;
          continue;
        }
      }
      quoteStack.push({ start: index, closer });
      index += 1;
      continue;
    }
    index += 1;
  }
  const spans = new Int32Array(text.length + 1);
  const markSpan = (start: number, end: number) => {
    spans[start] = spans[start]! + 1;
    spans[end] = spans[end]! - 1;
  };
  for (const pair of pairs) {
    delimiterMask[pair.start] = 1;
    delimiterMask[pair.end] = 1;
    markSpan(pair.start + 1, pair.end);
  }
  let lineEnd = -1;
  for (const unmatched of quoteStack) {
    delimiterMask[unmatched.start] = 1;
    if (lineEnd < unmatched.start) {
      lineEnd = text.indexOf("\n", unmatched.start);
      if (lineEnd < 0) lineEnd = text.length;
    }
    markSpan(unmatched.start + 1, lineEnd);
  }
  let depth = 0;
  for (let offset = 0; offset < text.length; offset += 1) {
    depth += spans[offset]!;
    if (depth) dialogueMask[offset] = 1;
  }

  const scans: ProseDialogueScan[] = [];
  let offset = 0;
  for (const paragraph of paragraphs) {
    const narration: string[] = [];
    const dialogue: string[] = [];
    const emphasisOffsets: number[] = [];
    for (let localIndex = 0; localIndex < paragraph.length; localIndex += 1) {
      const absoluteIndex = offset + localIndex;
      const char = paragraph[localIndex]!;
      if (emphasisMask[absoluteIndex]) emphasisOffsets.push(localIndex);
      if (dialogueMask[absoluteIndex] && !delimiterMask[absoluteIndex])
        dialogue.push(char);
      narration.push(
        delimiterMask[absoluteIndex] || dialogueMask[absoluteIndex]
          ? "\n"
          : char
      );
    }
    const dialogueText = dialogue.join("");
    scans.push({
      narration: narration.join(""),
      dialogue: dialogueText,
      dialogueCharacterCount: nonWhitespaceLength(dialogueText),
      emphasisOffsets
    });
    offset += paragraph.length + 1;
  }
  return scans;
}

/** Scans one line, keeping an unfinished quote local to that line. */
export function scanProseDialogue(paragraph: string): ProseDialogueScan {
  return scanProseDialogueBlock([paragraph], false)[0]!;
}

function isChapterTitle(line: string): boolean {
  if (/[。！？!?…]/u.test(line) || line.endsWith(".")) return false;
  return /^(?:#+\s*)?(?:第\s*[0-9零一二三四五六七八九十百千万]+\s*[章节回卷]|\d{1,3}(?:、\s*\S+|\.(?!\d)\s*\S+|\s+\S+))/u.test(
    line
  );
}

export function scanProseBodyDialogue(
  paragraphs: readonly string[],
  lineIndices: readonly number[] = paragraphs.map((_, index) => index),
  distinguishEmphasis = false
): ProseDialogueScan[] {
  const scans = new Array<ProseDialogueScan>(paragraphs.length);
  let blockStart = 0;
  while (blockStart < paragraphs.length) {
    let blockEnd = blockStart + 1;
    while (
      blockEnd < paragraphs.length &&
      (lineIndices[blockEnd] ?? blockEnd) ===
        (lineIndices[blockEnd - 1] ?? blockEnd - 1) + 1
    )
      blockEnd += 1;
    const blockScans = scanProseDialogueBlock(
      paragraphs.slice(blockStart, blockEnd),
      distinguishEmphasis
    );
    blockScans.forEach((scan, index) => (scans[blockStart + index] = scan));
    blockStart = blockEnd;
  }
  return scans;
}

const SENTENCE_END = new Set(["。", "！", "？", "!", "?", ".", "…"]);
const SENTENCE_CLOSERS = new Set(["”", "」", "』", '"', "'"]);

export function splitProseSentences(text: string): string[] {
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

/** Shared body slicing keeps geometry and signal evidence on the same P1-based rows. */
export function splitProseBody(text: string): {
  normalized: string;
  paragraphs: string[];
  paragraphLineIndices: number[];
} {
  const normalized = text.replace(/\r\n?/gu, "\n").trim();
  const paragraphLineIndices: number[] = [];
  const paragraphs: string[] = [];
  normalized.split("\n").forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (
      index === 0 &&
      isChapterTitle(trimmed) &&
      nonWhitespaceLength(trimmed) <= 30
    )
      return;
    paragraphs.push(line);
    paragraphLineIndices.push(index);
  });
  return { normalized, paragraphs, paragraphLineIndices };
}
