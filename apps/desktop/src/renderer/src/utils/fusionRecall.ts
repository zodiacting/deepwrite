import type { Chapter, ChapterBatch } from "./fusionChapters";
import { normalize } from "./fusionChain";
import { meaningful, notFiller } from "./fusionWords";

export type RecallChoice = "auto" | "off" | number;
export type PastAction = {
  arc: number;
  n: number;
  action: string;
  result: string;
};
export type Recalled = PastAction & {
  matches: string[];
  picked?: true;
  turn?: true;
};

// Do not treat the hook, an old ledger, or a plan as a witnessed event.
export function pastActions(batches: ChapterBatch[]): PastAction[] {
  return batches.flatMap(({ arc, chapters }) =>
    chapters.map(({ n, action, result }) => ({ arc, n, action, result }))
  );
}
export function findPast(rows: PastAction[], input: string) {
  const q = input.trim().toLowerCase();
  const number = q.match(/^(?:第\s*)?(\d+)\s*章?$/u)?.[1];
  return number
    ? rows.filter((c) => c.n === Number(number))
    : rows.filter(
        (c) =>
          !q ||
          c.action.toLowerCase().includes(q) ||
          c.result.toLowerCase().includes(q)
      );
}

// The existing Chinese tokenizer handles most words. Recover out-of-dictionary
// objects and names using short literal spans without crossing punctuation.
const filler = new Set(
  "手里 头上 也没 一趟 一分 叫了 走了 喊了 给了 得了 过了 掏出 点头 收了 说了 成了 做了 刚才 第二天 一半 愣住 大声 一眼 次日 出了 来了 吃饭 哪个 自家 等人 打开 里面 终于 还是 肯定 才能 不肯 不许 只能 已经 大家 当场 原来 知道 看到 发现 说完 只好 亲自 只剩 后来 其实 一声 这才 原本 当时 那天 这天 怎么 为什么 这件 没有 事情 人家 最后 结果 一句 大伙 这笔 这张 头一 这两 不是 等到 谁也 底下 伸手 拿出 坐下 赶来 门口 进屋 起来 等着 认出 剩下 看见 要点 没能 搁在 到底".split(
    " "
  )
);
const number = /^(?:第.|[一二三四五六七八九十百]+[个张回次件位天份只条块]?)$/u;
function cues(text: string) {
  const words = new Set(
    meaningful(text.toLowerCase()).filter(
      (t) => !filler.has(t) && !number.test(t) && !/[了的]$/u.test(t)
    )
  );
  const terms = new Set(words);
  for (const m of text.matchAll(/[\p{Script=Han}]+/gu)) {
    const chars = Array.from(m[0]);
    for (let i = 0; i < chars.length; i++)
      for (let k = 2; k <= 4 && k + i <= chars.length; k++) {
        const t = chars.slice(i, i + k).join("");
        if (
          /[他她它把给的了就我你着过才还也有是让这那却又到上下一将得去来在要和说用叫请被从向往问不出个只]/u.test(
            t
          ) ||
          !notFiller(t) ||
          number.test(t) ||
          filler.has(t) ||
          /^[一二三四五六七八九十]?[只件条张套块份声]/u.test(t) ||
          /[给找说看把帮问带替还去想拿让先领收]$/u.test(t)
        )
          continue;
        terms.add(t);
      }
  }
  return { words, terms };
}

// A turn may precede its arc's closing chapter. Reserve one of the three
// slots for the latest located choice in the first relevant completed arc.
// Return the actual chapter, not a model excerpt or the planned payoff.
function priorTurn(
  batches: ChapterBatch[],
  arcs: number[],
  skip: Set<number>
): Recalled | undefined {
  if (!arcs.length) return;
  const latest = new Map<number, PastAction>();
  const closed = new Set<number>();
  const wanted = new Set(arcs);
  for (const b of batches) {
    if (!wanted.has(b.arc)) continue;
    if (b.closes) closed.add(b.arc);
    if (!b.landings?.length) continue;
    for (const { n, action, result } of b.chapters) {
      if (skip.has(n)) continue;
      if (
        b.landings.some(
          (x) =>
            x.n === n && action.includes(x.action) && result.includes(x.result)
        )
      )
        latest.set(b.arc, { arc: b.arc, n, action, result });
    }
  }
  for (const arc of arcs) {
    const row = latest.get(arc);
    if (row && closed.has(arc)) return { ...row, turn: true, matches: [] };
  }
}

// Rank only passages in the active prefix. Suppress common names, prefer
// distinct clues, and keep a later change beside an older matched event.
export function recallPast(
  batches: ChapterBatch[],
  query: string,
  options: {
    choice?: RecallChoice;
    included?: number[];
    wish?: string;
    fromArcs?: number[];
  } = {}
): Recalled[] {
  const { choice = "auto", included = [], wish = "" } = options;
  if (!batches.length || choice === "off") return [];
  const rows = pastActions(batches);
  if (typeof choice === "number") {
    const selected = rows.find((c) => c.n === choice);
    return selected ? [{ ...selected, matches: [], picked: true }] : [];
  }
  const skip = new Set(included);
  const turn = priorTurn(batches, options.fromArcs ?? [], skip);
  const result: Recalled[] = turn ? [turn] : [];
  if (turn) skip.add(turn.n);
  const { terms: desired } = cues(wish);
  const { terms: source, words } = cues(query);
  const terms = [...new Set([...desired, ...source])].slice(0, 768);
  if (!terms.length) return result;
  const counts = new Map<string, number>();
  const present = new Set<string>();
  const candidates = rows.flatMap((c) => {
    const text = `${c.action}\n${c.result}`.toLowerCase();
    const matches = terms.filter((t) => text.includes(t));
    for (const t of matches) counts.set(t, (counts.get(t) ?? 0) + 1);
    if (skip.has(c.n)) for (const t of matches) present.add(t);
    return !skip.has(c.n) && matches.length ? [{ c, matches }] : [];
  });
  const sameRound = new Map<number, number>();
  for (const [index, b] of batches.entries())
    for (const c of b.chapters) sameRound.set(c.n, index);
  const covered = new Set<string>();
  const weights = new Map<string, number>();
  for (const word of counts.keys()) {
    const count = counts.get(word)!;
    if (!desired.has(word) && count > Math.max(2, rows.length / 4)) continue;
    const strength = word.length > 2 ? 1.65 : words.has(word) ? 1 : 0.75;
    weights.set(
      word,
      (desired.has(word) ? 3 : present.has(word) ? 0.55 : 1) *
        strength *
        Math.log(1 + rows.length / count)
    );
  }
  const weight = (word: string) => weights.get(word) ?? 0;
  const ranked = candidates
    .map(({ c, matches }) => {
      // Prefer the longest exact phrase at equal weight. Bound substring
      // comparisons even if the same long sentence occurs in many chapters.
      const words: string[] = [];
      for (const w of matches
        .filter((t) => weights.has(t))
        .sort((a, b) => weight(b) - weight(a) || b.length - a.length)) {
        if (!words.some((s) => s.includes(w))) words.push(w);
        if (words.length === 12) break;
      }
      return { c, words };
    })
    .filter((item) => item.words.length);
  const newestFirst = [...ranked].reverse();
  while (result.length < 3) {
    let best = 0,
      next: Recalled | undefined;
    const used = [...covered];
    for (const { c, words } of ranked) {
      if (result.some((item) => item.n === c.n)) continue;
      const fresh = words.filter(
        (w) => !used.some((s) => s.includes(w) || w.includes(s))
      );
      const score =
        fresh.slice(0, 5).reduce((sum, w) => sum + weight(w), 0) +
        (fresh.some(
          (w) => w.length >= 3 && counts.get(w)! <= 3 && !present.has(w)
        )
          ? 1
          : 0);
      if (score >= Math.log(1 + rows.length) * 1.02 && score >= best) {
        best = score;
        next = { ...c, matches: fresh.slice(0, 3) };
      }
    }
    if (!next) break;
    result.push(next);
    for (const w of next.matches) covered.add(w);
    if (result.length >= 3) continue;
    const first: Recalled = next;
    const later = newestFirst.find(
      ({ c, words }) =>
        c.n > first.n &&
        words.some(
          (w) =>
            first.matches.includes(w) &&
            (desired.has(w) || counts.get(w)! <= Math.max(2, rows.length / 10))
        )
    );
    // A second relevant action from the same round often explains how the
    // outcome was obtained. Never infer causality or pull an unrelated neighbor.
    const same = ranked.filter(
      ({ c, words }) =>
        Math.abs(c.n - first.n) === 1 &&
        sameRound.get(c.n) === sameRound.get(first.n) &&
        words.some((w) => w.length > 2 || desired.has(w))
    );
    const pair =
      later ?? same.find(({ words }) => words.some((w) => !covered.has(w)));
    if (pair && !result.some((x) => x.n === pair.c.n)) {
      result.push({ ...pair.c, matches: pair.words.slice(0, 3) });
      for (const w of pair.words) covered.add(w);
    }
  }
  return result.sort((a, b) => a.n - b.n);
}
export function recallRule(en: boolean, rows: Recalled[]) {
  const rule = en
    ? "recall contains earlier chapter actions and outcomes, in time order. Matches are search clues, not proof of identity or causation. Use a relevant consequence to force a different choice now, not a recap. Prioritize the author's picked scene. Respect later changes and the latest ledger. Never confuse equal sums, owners, promises and payments, or repeat a settled transaction."
    : "recall 是按时间列出的旧章行动和结果。matches 只是查找线索，同名、同价不等于同一件事。优先接作者指定的 picked；其余只取真正有关的，用先前留下的条件改变眼下的选择，不复述。分清谁欠谁、承诺和实付，以后来的变化和最新账目为准。已结清的不再讨、花过的不能再花。";
  if (!rows.some((r) => r.turn)) return rule;
  return (
    rule +
    (en
      ? " A turn is a choice from a connected arc. Let a still-relevant consequence change who acts or what it costs. Respect later settlements and the present goal; do not restage that choice."
      : "turn 是前段选中那场戏里做过的决定。看它留下的条件今天还算不算数，再让它改变谁出手或要付什么代价。已失效就按新情况写，不重演。")
  );
}

// Point to real passages, not the model's explanation of its work. A missing
// or invented pointer must never destroy the already accepted chapter draft.
export type ReturnLink = {
  from: number;
  at?: { n: number; before: string; after: string };
};
export function locateReturn(
  source: Recalled | undefined,
  chapters: Chapter[],
  raw: unknown
): ReturnLink | undefined {
  if (!source?.picked) return;
  const from = source.n;
  if (!raw || typeof raw !== "object") return { from };
  const p = raw as Record<string, unknown>;
  const c = chapters.find((i) => i.n === p.to);
  const { before, after } = p;
  const exact = (s: unknown, parts: string[]): s is string =>
    typeof s === "string" &&
    s.length <= 90 &&
    normalize(s).length >= 5 &&
    parts.some((t) => t.includes(s));
  if (
    !c ||
    c.n <= from ||
    p.from !== from ||
    !exact(before, [source.action, source.result]) ||
    !exact(after, [c.action, c.result]) ||
    normalize(before) === normalize(after)
  )
    return { from };
  return { from, at: { n: c.n, before, after } };
}
