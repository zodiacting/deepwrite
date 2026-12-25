// Pure chapter-continuity prior shared by the private publisher and desktop Core.
// No book text, indices, credentials or publishing code live in this module.
export const pairs = (text) =>
  Array.from(text.matchAll(/(?=([\p{Script=Han}]{2}))/gu), (m) => m[1]);
export function heading(title) {
  return title
    .replace(
      /^第[零一二三四五六七八九十百千万两〇\d]+[章节回卷]\s*[：:、.．-]?\s*/u,
      ""
    )
    .replace(
      /[（(][^）)]*(?:求票|加更|求订|更完|万字|更新|\d+字)[^）)]*[）)]/gu,
      ""
    )
    .trim();
}
function profiles(chapters, characterNames) {
  const namePairs = new Set();
  for (const name of characterNames)
    for (const term of pairs(name)) namePairs.add(term);
  const frequency = new Map();
  const rows = chapters.map(({ text, title }) => {
    const counts = new Map();
    const name = heading(title);
    for (const key of pairs(text)) counts.set(key, (counts.get(key) ?? 0) + 1);
    for (const key of pairs(name)) counts.set(key, (counts.get(key) ?? 0) + 4);
    for (const key of counts.keys())
      frequency.set(key, (frequency.get(key) ?? 0) + 1);
    return { counts, name };
  });
  for (const row of rows) {
    const terms = [];
    for (const [key, n] of row.counts) {
      const df = frequency.get(key);
      if (df < 2 || n === 1 || namePairs.has(key)) continue;
      terms.push([key, Math.log1p(n) * Math.log(1 + chapters.length / df)]);
    }
    terms.sort((a, b) => b[1] - a[1]);
    row.counts = new Map(terms.slice(0, 100));
    row.norm = Math.hypot(...row.counts.values()) || 1;
  }
  return rows;
}
function similarity(left, right) {
  let sum = 0;
  for (const [key, value] of left.counts)
    sum += value * (right.counts.get(key) ?? 0);
  return sum / (left.norm * right.norm);
}
// Prefer local troughs in lexical continuity across two adjacent windows.
// A jump in time/volume is additional evidence; a repeated subheading or a
// continuous reviewed arc is evidence against a break. Optimize the whole
// partition so a short remainder is not abandoned at the end of a book.
export function eventSpans(
  chapters,
  book,
  { requireContinuity = false, characterNames = [] } = {}
) {
  const rows = profiles(chapters, characterNames);
  const n = rows.length;
  const runs = new Set(book.runs.map(([, end]) => end));
  const protectedCuts = new Set();
  for (const story of [
    book.episodes,
    ...(book.traces ?? []),
    ...(book.episodes?.extra ?? []),
    ...(book.episodes?.curated ?? [])
  ]) {
    const ns = story?.steps?.map((s) => s.n) ?? [];
    if (ns.length > 1 && ns.every((v, i) => !i || v === ns[i - 1] + 1))
      for (const v of ns.slice(0, -1)) protectedCuts.add(v);
  }
  const links = rows.map((row, i) => {
    if (!i) return 0;
    const local = similarity(rows[i - 1], row);
    return (
      (2 * local +
        (i > 1 ? similarity(rows[i - 2], row) : local) +
        (i + 1 < n ? similarity(rows[i - 1], rows[i + 1]) : local)) /
      4
    );
  });
  // Desktop hints should never be based on the publisher's length prior
  // alone (e.g. unrelated vignettes with no shared vocabulary).
  if (requireContinuity && !links.some((link) => link > 0)) return [];
  const cut = rows.map(({ name }, i) => {
    if (!i) return 0;
    const context = links.slice(Math.max(1, i - 4), i + 5);
    const baseline = context.reduce((a, b) => a + b, 0) / context.length;
    const depth = (baseline - links[i]) / Math.max(0.02, baseline);
    const next = chapters[i];
    const shift =
      /^(?:翌日|次日|几天后|数日后|第二天|与此同时|另一边|转眼|[一二三四五六七八九十数几半两\d]+个?(?:年|月|天)后)/u.test(
        next.text.trimStart().slice(0, 30)
      );
    const continuation =
      /(?:[（(][中下二三四五六七八九十2-9][）)]|[·之][二三四五六七八九十])$/u.test(
        name
      ) ||
      (name && name === rows[i - 1].name);
    return (
      depth * 2 +
      (runs.has(i) ? 0.15 : 0) +
      (shift ? 0.6 : 0) +
      (next.volume !== chapters[i - 1].volume ? 2 : 0) -
      (continuation ? 3 : 0) -
      (protectedCuts.has(i) ? 1.8 : 0)
    );
  });
  const score = [0],
    prev = [];
  for (let end = 1; end <= n; end++) {
    score[end] = -Infinity;
    for (let start = Math.max(0, end - 12); start < end; start++) {
      const len = end - start;
      if (len === 1 && n > 1) continue;
      const cost = 0.075 * (len - 5) ** 2 + (len === 2 ? 0.9 : 0);
      const value = score[start] + cut[start] - cost;
      if (value > score[end]) {
        score[end] = value;
        prev[end] = start;
      }
    }
  }
  const spans = [];
  for (let end = n; end > 0; end = prev[end]) spans.push([prev[end] + 1, end]);
  spans.reverse();
  // A strong pair elsewhere in the same segment cannot justify suggesting
  // that an unrelated group of chapters should also be a single event.
  return requireContinuity
    ? spans.filter(
        ([a, b]) => a < b && links.slice(a, b).every((score) => score > 0)
      )
    : spans;
}
