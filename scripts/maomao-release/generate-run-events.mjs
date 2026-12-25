import { heading, pairs } from "../../packages/shared/src/event-spans.mjs";
export { eventSpans } from "../../packages/shared/src/event-spans.mjs";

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
