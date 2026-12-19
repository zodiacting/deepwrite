import type {
  FusionCase,
  LongBookAnalysisSource
} from "@maomaoxiezuo/contracts";
import { bodyOf } from "./fusion-timeline";
import {
  angles,
  stakes,
  beats,
  gestures,
  type Angle
} from "./fusion-scene-rules";

type Book = Pick<FusionCase, "workId" | "title" | "genre" | "author">;
const boilerplate =
  /作者有话|舍不得孩子套不着狼|求月票|求收藏|读者群|推荐票|求追读|催更|求好评|求支持|五星好评|发电|求票|章节报错|书友群|本章完|未完待续|番茄小说|https?:|[-=_]{6,}|[�]|(.)\1{5}/u;
const hooks: Angle[] = [
  [
    /醒来|睁开|穿越|重生|陌生|记忆|前世|上一世/u,
    "开篇钩子",
    "认知错位",
    "先让主角按旧经验行动，再用一个日常细节证明世界已经变了。",
    4
  ],
  [
    /谁|什么|怎么|为什么|难道|[？?]/u,
    "开篇钩子",
    "开场疑问",
    "开场先给一个常识解释不了的结果，让主角为了弄明白它当场做错一件事。",
    4
  ],
  [
    /死|救命|赶走|滚|危险|失去|欠|被迫|离婚|退婚|断亲/u,
    "开篇钩子",
    "危机入场",
    "从主角即将失去某样东西的最后一刻开始，把背景藏进他临场争取的条件里。",
    1
  ]
];
const specific =
  /录取通知书|军令状|婚书|信物|玉佩|玉牌|戒指|项链|手镯|令牌|腰牌|虎符|兵符|密信|密旨|书信|遗书|遗嘱|账本|账册|暗号|地图|钥匙|字据|欠条|借条|地契|房契|婚约|嫁妆|聘礼|彩礼|封赏|粮票|名额|秘方|配方|药方|解药|证词|口供|证据|身世|约定|承诺|赌约|誓言|契约|诅咒|预言|封印|传承|血脉|灵根|天赋|禁地|密室|宝藏|遗迹|藏宝图|碎片|禁忌|传说|真相|秘密/gu;
// Only general concepts and bounded quantities, never arbitrary extracted
// names or spans. A lone number without a subject is not a premise.
const mechanisms =
  /情报系统|签到系统|系统|重生|穿越|穿书|预知|读心|金手指|签到|天赋|商城|词条|副本|契约|卖身契|身世|替嫁|和离|退婚|断亲|分家|入赘|改嫁|收养|赐婚|婚约|下乡|赶海|打猎|科举|夺嫡|兵权|救灾|囤粮|分成|违约金|招工|转正|顶替|冒名|灵根|修炼|功法|法宝|飞剑|丹药|境界|转职|觉醒|异能|升级/gu;
function motif(quote: string, link?: string) {
  const terms = [
    ...new Set([
      ...(quote.match(mechanisms) ?? []),
      ...(quote.match(specific) ?? [])
    ])
  ];
  // Reuse the concrete, fixed-vocabulary stakes that already drive tagging.
  // Single-character matches (e.g. a verb like 娶) are not standalone motifs.
  if (!terms.length) {
    for (const [rule] of stakes) {
      const word = quote.match(rule)?.[0];
      if (
        word &&
        word.length >= 2 &&
        !/^(他人|所有人|大家都|对方|名字|身份|所有|出门|回去|决定|出发|离开|朋友|大家|众人|当众|敌人|敌方|兄弟|条件|合作|家人|第一名|自己|回家|竞争|丈夫|妻子|哥哥|姐姐|妹妹|弟弟|奖励|任务|同伴|生意|同盟|性命|生命|活命|死亡|去死|对手|孩子|大夫|病人|人命|活下去|资格)$/u.test(
          word
        )
      ) {
        terms.push(word);
        break;
      }
    }
  }
  const span = quote.match(
    /(?:提前|迟到|推迟|早来|晚来)?[零一二三四五六七八九十百千万两\d]{1,5}(?:年|个月|天|时辰|小时)(?:前|后)?/u
  )?.[0];
  if (terms.length && span) terms.splice(1, 0, span);
  if (link) terms.unshift(link);
  // Short references must not accidentally reconstruct the whole excerpt.
  const keep = [...new Set(terms)].slice(0, 2).join("、");
  return keep && !keep.includes(quote) ? keep : undefined;
}
// Extractive evidence only. Sentence boundaries are found in the original,
// not in the whitespace-stripped encoder input. Never splice two quotations.
function* sentences(text: string) {
  for (const m of text.matchAll(
    /[^。！？!?；\r\n]+[。！？!?；]?[”’」』】]?/gu
  )) {
    const s = m[0].trim();
    if (!s || boilerplate.test(s)) continue;
    const segments =
      s.length > 72 ? s.matchAll(/[^，,：:、]+[，,：:、]?/gu) : null;
    const offset = m.index + m[0].indexOf(s);
    if (!segments) {
      yield { quote: s, offset };
      continue;
    }
    let part = "",
      start = 0;
    for (const c of segments) {
      if (part.length + c[0].length > 68) {
        if (part) yield { quote: part.trimEnd(), offset: offset + start };
        part = "";
      }
      if (!part) start = c.index;
      part += c[0];
    }
    if (part) yield { quote: part.trimEnd(), offset: offset + start };
  }
}
type Hit = {
  quote: string;
  start: number;
  kind: string;
  event: string;
  focus: string;
  idea: string;
  weight: number;
  priorChapter?: number | undefined;
};
function anglesForChapter(
  text: string,
  opening: boolean,
  windows: number[][],
  all: number[][],
  used: Set<string>
) {
  const result: Hit[] = [];
  let pos = 0,
    points = 0,
    compact = 0,
    win = 0;
  for (const { quote, offset } of sentences(text)) {
    const chunk = text.slice(pos, offset);
    pos = offset;
    points += [...chunk].length;
    compact += [...chunk.replace(/\s/gu, "")].length;
    if (
      quote.length < 8 ||
      quote.length > 72 ||
      [...quote].length < 8 ||
      used.has(quote) ||
      !/[\p{Script=Han}]{3}/u.test(quote) ||
      quote.trim() !== quote
    )
      continue;
    const center = compact + [...quote.replace(/\s/gu, "")].length / 2;
    while (win + 1 < windows.length && center >= windows[win]![2]!) win++;
    const w = windows[win];
    const first =
      opening && points < 1100
        ? hooks.find((a) => a[0].test(quote))
        : undefined;
    const matches = angles.filter((a) => a[0].test(quote));
    const main = first ?? matches[0] ?? beats.find((a) => a[0].test(quote));
    if (!main) continue;
    const stake = stakes.find((a) => a[0].test(quote));
    const next = matches.find(
      (a) =>
        a[1] !== main[1] && a[4] !== main[4] && a[0].source !== main[0].source
    );
    const contrast = next && quote.search(next[0]) < quote.search(main[0]);
    const pair = next ? (contrast ? [next, main] : [main, next]) : [main];
    const event = [stake?.[1], pair.map((a) => a[2]).join(" · ")]
      .filter(Boolean)
      .join(" ｜ ");
    const actions = gestures
      .filter(([pattern]) => {
        const at = quote.search(pattern);
        return (
          at >= 0 &&
          !/(?:无需|不用|不需要|不能|没有|未能|不敢|不曾|不肯|不想|不愿|无法|不必|并未|不可能|别|不).{0,2}$/u.test(
            quote.slice(Math.max(0, at - 6), at)
          )
        );
      })
      .sort((a, b) => quote.search(a[0]) - quote.search(b[0]))
      .slice(0, 3)
      .map((a) => a[1]);
    const shape = actions.length ? `，用${actions.join("、")}推进` : "";
    const focus = `${stake ? "围绕" + stake[1] + "，" : ""}写${pair.map((a) => a[2]).join("与")}${shape}。`;
    const idea = [stake ? stake[2] + "。" : "", ...pair.map((a) => a[3])].join(
      ""
    );
    if (focus.includes(quote)) continue;
    const mean = w ? w.slice(5).reduce((v, n) => v + n, 0) / 12 : 0;
    const lift = w
      ? Math.max(-1.8, Math.min(2.6, (w[5 + main[4]]! - mean) / 310))
      : 0;
    const weight =
      (!first && !matches.length ? -15 : 0) +
      (first ? 15 : 0) +
      Math.min(2, gestures.filter(([re]) => re.test(quote)).length) +
      (next ? 4 : 0) +
      (stake ? 4 : 0) +
      lift +
      (angles.indexOf(main) < 39 ? 2 : 0) +
      (quote.length >= 18 && quote.length <= 55 ? 2 : 0) +
      (/[。！？!?】][”’」』]?$/u.test(quote) ? 1 : 0) +
      (/，|但是|却|反而/u.test(quote) ? 1 : 0);
    result.push({
      quote,
      start: points,
      kind: main[1],
      event,
      focus,
      idea,
      weight,
      priorChapter: w ? all[w[3]!]?.[0] : undefined
    });
  }
  return result;
}
export function sceneCases(
  source: LongBookAnalysisSource,
  book: Book,
  chapters: number,
  spans: number[][],
  known: FusionCase[],
  themes: string[][] = []
) {
  const byChapter = new Map<number, number[][]>();
  for (const w of spans) {
    const index = w[0]!;
    if (!byChapter.has(index)) byChapter.set(index, []);
    byChapter.get(index)!.push(w);
  }
  const out: FusionCase[] = [];
  const used = new Set(known.map((c) => c.quote));
  const times = new Map<string, number>();
  const seen = new Map<string, FusionCase[]>();
  const body = bodyOf(source);
  let order = 0;
  for (const [i, c] of source.chapters.entries()) {
    if (!body[i]) continue;
    const stage =
      order * 3 < chapters
        ? "early"
        : order * 3 < 2 * chapters
          ? "middle"
          : "late";
    const pool = anglesForChapter(
      c.text,
      order++ === 0,
      byChapter.get(i) ?? [],
      spans,
      used
    );
    const score = (h: Hit) =>
      h.weight - Math.min(6, (times.get(h.focus) ?? 0) * 2);
    // A matching word alone is not a scene. Prefer grounded passages in the
    // already classified pool; keep the original threshold for a second cue.
    const priority = new Map<Hit, number>();
    for (const hit of pool) {
      const hits = themes.filter((terms) =>
        terms.some((k) => hit.quote.includes(k))
      ).length;
      priority.set(hit, score(hit) + (hits ? 8 + 2 * (hits - 1) : 0));
    }
    pool.sort(
      (a, b) => priority.get(b)! - priority.get(a)! || a.start - b.start
    );
    const first = pool[0];
    if (!first) continue;
    const second = pool.find(
      (h) =>
        h.kind !== first.kind &&
        h.quote !== first.quote &&
        h.focus !== first.focus &&
        Math.abs(h.start - first.start) > 180 &&
        score(h) >= 13
    );
    for (const [j, h] of [first, second].entries()) {
      if (!h) continue;
      const { start, quote, kind, event } = h;
      const anchors = [...new Set(quote.match(specific) ?? [])];
      const related = anchors.flatMap((anchor) =>
        (seen.get(anchor) ?? [])
          .filter(
            (r) =>
              i - r.origin!.chapterIndex >= 2 &&
              r.origin!.kind !== kind &&
              r.focus !== h.focus
          )
          .map((row) => ({ row, anchor }))
      );
      const before =
        related.find((b) => b.row.origin!.chapterIndex === h.priorChapter) ??
        related.at(-1);
      const echo = before
        ? { prior: before.row.id, anchor: before.anchor }
        : undefined;
      // The two sides are independently supported. Their connection is a proposed
      // new writing move, not an assertion about the original author's intent.
      const focus = before
        ? `前段：${before.row.focus.split("后段：").at(-1)!.split("。")[0]}。后段：${h.focus}让前后两次选择围绕同一条线索。`
        : h.focus;
      const keep = motif(quote, echo?.anchor);
      const entry: FusionCase = {
        ...book,
        id: `${book.workId}-c${i}-${j}`,
        chapter: c.title.trim().slice(0, 256),
        start,
        quote,
        excerpt: quote,
        event,
        appeal: h.idea,
        setup: event,
        payoff: focus,
        focus,
        origin: {
          chapterIndex: i,
          chapters,
          stage,
          kind,
          automatic: true,
          ...(keep ? { keep } : {}),
          ...(echo ? { echo } : {})
        }
      };
      out.push(entry);
      used.add(quote);
      times.set(h.focus, (times.get(h.focus) ?? 0) + 1);
      for (const anchor of anchors) {
        const recent = seen.get(anchor) ?? [];
        recent.push(entry);
        if (recent.length > 12) recent.shift();
        seen.set(anchor, recent);
      }
    }
  }
  return out;
}
