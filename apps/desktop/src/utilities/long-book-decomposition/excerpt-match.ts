/**
 * Models copy quotes with small drift: paragraph breaks dropped, "……"
 * written as "...", straight quotes for curly ones, half-width commas.
 * Matching folds that drift away, and the caller stores the exact source
 * span, so saved excerpts stay verbatim without costing a resubmission.
 */
const QUOTES: Record<string, string> = {
  "“": '"',
  "”": '"',
  "„": '"',
  "「": '"',
  "」": '"',
  "『": '"',
  "』": '"',
  "‘": "'",
  "’": "'"
};

interface Folded {
  text: string;
  /** Source span of each folded character. */
  spans: Array<[number, number]>;
}

function fold(text: string): Folded {
  const chars: string[] = [];
  const spans: Array<[number, number]> = [];
  let index = 0;
  for (const char of text) {
    const end = index + char.length;
    const normalized = char.normalize("NFKC");
    if (!/^\s*$/u.test(normalized))
      for (const part of normalized) {
        chars.push(QUOTES[part] ?? (part === "。" ? "." : part));
        spans.push([index, end]);
      }
    index = end;
  }
  // "…", "……", "..." and "。。。" all fold to one ellipsis mark.
  const folded: Folded = { text: "", spans: [] };
  for (let at = 0; at < chars.length;) {
    let run = at;
    while (chars[run] === ".") run++;
    if (run - at >= 2) {
      folded.text += "…";
      folded.spans.push([spans[at]![0], spans[run - 1]![1]]);
      at = run;
    } else {
      folded.text += chars[at];
      // indexOf and length address UTF-16 units, including both halves of emoji.
      for (let unit = 0; unit < chars[at]!.length; unit++)
        folded.spans.push(spans[at]!);
      at++;
    }
  }
  return folded;
}

/** Reuses the folded source when several quotes are matched in one chapter. */
export function decompositionExcerptMatcher(source: string) {
  let haystack: Folded | undefined;
  function* matches(
    excerpt: string,
    from = 0
  ): Generator<[number, number], void> {
    const needle = fold(excerpt).text;
    if (!needle) return;
    haystack ??= fold(source);
    // Find the first folded position whose original span starts at or after from.
    let low = 0;
    let high = haystack.spans.length;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (haystack.spans[mid]![0] < from) low = mid + 1;
      else high = mid;
    }
    let previous: [number, number] | undefined;
    for (
      let start = haystack.text.indexOf(needle, low);
      start >= 0;
      start = haystack.text.indexOf(needle, start + 1)
    ) {
      const span: [number, number] = [
        haystack.spans[start]![0],
        haystack.spans[start + needle.length - 1]![1]
      ];
      if (previous?.[0] !== span[0] || previous?.[1] !== span[1]) yield span;
      previous = span;
    }
  }
  return Object.assign(
    (excerpt: string, from = 0) =>
      matches(excerpt, from).next().value || undefined,
    { matches }
  );
}

/** The exact source span an excerpt was copied from, or null. */
export function locateDecompositionExcerpt(
  source: string,
  excerpt: string
): string | null {
  if (source.includes(excerpt)) return excerpt;
  const span = decompositionExcerptMatcher(source)(excerpt);
  return span ? source.slice(...span) : null;
}
