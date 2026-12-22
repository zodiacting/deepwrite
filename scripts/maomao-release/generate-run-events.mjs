// Build on the private publisher host, never in the renderer. The shelf runs
// are reading intervals, not plot boundaries. Keep them as weak priors only.
const pairs = (text) =>
  Array.from(text.matchAll(/(?=([\p{Script=Han}]{2}))/gu), (m) => m[1]);
function heading(title) {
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
function profiles(chapters) {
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
      if (df < 2 || n === 1) continue;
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
export function eventSpans(chapters, book) {
  const rows = profiles(chapters);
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
  return spans.reverse();
}

// Extract evidence, not invented causal transitions. Prefer a narrated action
// involving this passage's recurring names and objects over a dialogue fragment.
function beat(chapter, weights, phase) {
  const candidates = chapter.text
    .split(/[\r\n]+|(?<=[。！？])/u)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 12 &&
        s.length <= 70 &&
        /[。！？]$/u.test(s) &&
        !/[“”【】「」]|求月票|求订阅|求推荐|作者有话|本章完|下一章|本章说|读者群/u.test(
          s
        )
    );
  let best = "",
    top = -Infinity;
  for (const [i, s] of candidates.entries()) {
    const hits = [...new Set(pairs(s))].reduce(
      (sum, w) => sum + (weights.get(w) ?? 0),
      0
    );
    const score =
      hits / Math.sqrt(s.length) -
      Math.abs(i / Math.max(1, candidates.length - 1) - phase) * 2.8 +
      (/决定|答应|终于|发现|准备|完成|拒绝|带着|拿出|交给|赶到|得到|离开|买下|收下|找到|打算|成功|不得不|立刻|冲向|救下|击杀|获得|回来|交出|说服|看见/u.test(
        s
      )
        ? 1
        : 0) -
      (/^(?:这|他|她|而|但|也|只|那|此|所以|不过|如果|因为)/u.test(s) ? 1 : 0);
    if (score > top) {
      top = score;
      best = s;
    }
  }
  return best || heading(chapter.title);
}
export function describeSpan(chapters) {
  const names = chapters.map((c) => heading(c.title));
  const weights = new Map();
  for (const c of chapters)
    for (const w of new Set(pairs(c.text)))
      weights.set(w, (weights.get(w) ?? 0) + 1);
  for (const [key, count] of weights) if (count < 2) weights.delete(key);
  for (const name of names)
    for (const w of pairs(name)) weights.set(w, (weights.get(w) ?? 0) + 3);
  const scores = names.map(
    (name) =>
      pairs(name).reduce((sum, w) => sum + (weights.get(w) ?? 0) - 3, 0) /
      Math.sqrt(name.length || 1)
  );
  const pick = (a, b) =>
    a + scores.slice(a, b).indexOf(Math.max(...scores.slice(a, b)));
  const half = Math.ceil(names.length / 2);
  const titles = [
    names[pick(0, half)],
    names.length > 1 ? names[pick(half, names.length)] : null
  ];
  const label =
    [...new Set(titles.filter(Boolean))].join(" → ") ||
    names.filter(Boolean).join(" · ");
  const focus =
    chapters.length > 2
      ? [0, pick(1, chapters.length - 1), chapters.length - 1]
      : chapters.map((_, i) => i);
  const summary = focus
    .map((i, j) =>
      beat(chapters[i], weights, j / Math.max(1, focus.length - 1))
    )
    .filter(Boolean)
    .join("\n");
  return { label, summary };
}

// The public shelf stores only positions and labels, not extracted sentences.
// A later editorial pass can replace the segmentation for one edition. Never
// overwrite an edited timeline while rebuilding other books.
export function validateTimeline(rows, count) {
  let next = 1;
  const names = new Set();
  for (const { from, to, label } of rows) {
    if (
      from !== next ||
      !Number.isInteger(to) ||
      to < from ||
      to > count ||
      !label?.trim() ||
      names.has(label)
    )
      throw new Error(
        `事件区间、名称或顺序无效: ${from}–${to} ${label}，预期第${next}章`
      );
    names.add(label);
    next = to + 1;
  }
  if (next !== count + 1) throw new Error(`事件未覆盖第${next}章至结尾`);
}
