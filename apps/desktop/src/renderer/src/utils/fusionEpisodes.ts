import { sourceRoute, type Episode } from "./fusionCases";
import type { ChapterBatch } from "./fusionChapters";
import type { Move } from "./fusionPairs";
import type { Lineup, Unit } from "./fusionLineup";

export const episodesForBook = (book: string) =>
  sourceRoute(book)?.episodes ?? [];
export function episodeFor(b?: Move) {
  if (b?.episode && !b.pair)
    return episodesForBook(b.book).find((e) => e.to === b.to);
}
export function episodeMove(book: string, e: Episode): Move {
  return {
    book,
    to: e.to,
    episode: true,
    move: e.steps.map((s) => s.act).join(" → ")
  };
}
export function episodeAt(plan: Lineup, book: string, to: number) {
  return plan.units.findIndex(
    ({ bridge: b }) => b?.episode && b.book === book && b.to === to
  );
}
// Only explicit multi-arc threads share a source key. Order is read from the
// current cards, never persisted as a second list of fragile arc numbers.
export function weaveArcs(units: Unit[], b: Move) {
  return units.flatMap(({ bridge: other }, i) =>
    other?.weave && other.book === b.book && other.to === b.to ? [i + 1] : []
  );
}
export function validWeaves(units: Unit[]) {
  return units.every(({ bridge: b, onlyMove }) => {
    if (b?.weave === undefined) return true;
    const e = episodeFor(b);
    if (!e?.thread || onlyMove || !Number.isInteger(b.weave) || b.weave < 1)
      return false;
    const arcs = weaveArcs(units, b);
    return (
      arcs.length === e.steps.length &&
      arcs.every((n, i) => {
        const move = units[n - 1]!.bridge!;
        return move.weave === i + 1 && move.move === e.steps[i]!.act;
      }) &&
      !units.some(
        ({ bridge: r }) =>
          r?.episode && r.book === b.book && r.to === b.to && !r.weave
      )
    );
  });
}
// Keep the lead book's own milestones, even on a borrowed thread. Space the
// beats over the available range, skipping occupied cards and never evicting
// earlier picks. At most 16 slots; favor separation over exact even spacing.
export function spreadArcs(
  plan: Lineup,
  count: number,
  reserved?: ReadonlySet<number>
) {
  const free = plan.units.flatMap((u, i) =>
    u.onlyMove || u.bridge || reserved?.has(i + 1) ? [] : [i + 1]
  );
  if (plan.volumes?.length || count < 2 || free.length < count) return [];
  const first = free[0]!,
    last = free.at(-1)!;
  const gap = (last - first) / (count - 1);
  // Best prefix for each possible ending. Minimize deviations from the
  // ideal positions plus a penalty for neighboring beats of the same thread.
  let paths = [{ arcs: [first], cost: 0 }];
  for (let j = 1; j < count; j++) {
    const next: typeof paths = [];
    for (const arc of j === count - 1
      ? [last]
      : free.slice(j, free.length - count + j + 1)) {
      const options = paths
        .filter((p) => p.arcs.at(-1)! < arc)
        .map((p) => ({
          arcs: [...p.arcs, arc],
          cost:
            p.cost +
            Math.abs(arc - first - j * gap) +
            (arc === p.arcs.at(-1)! + 1 ? plan.units.length : 0)
        }));
      const best = options.sort((a, b) => a.cost - b.cost)[0];
      if (best) next.push(best);
    }
    paths = next;
  }
  return paths[0]?.arcs ?? [];
}
export function placeWeave(
  plan: Lineup,
  book: string,
  to: number,
  reserved?: ReadonlySet<number>
) {
  const e = episodesForBook(book).find((e) => e.to === to);
  if (!e?.thread || episodeAt(plan, book, to) >= 0) return;
  const arcs = spreadArcs(plan, e.steps.length, reserved);
  if (!arcs.length) return;
  arcs.forEach((n, i) => {
    plan.units[n - 1]!.bridge = {
      book,
      to,
      episode: true,
      weave: i + 1,
      move: e.steps[i]!.act
    };
  });
  return plan.units[arcs[0]! - 1]!.id;
}
export function clearWeave(plan: Lineup, b: Move) {
  if (!b.weave || plan.volumes?.length) return;
  for (const n of weaveArcs(plan.units, b)) delete plan.units[n - 1]!.bridge;
}
export function weaveAt(units: Unit[], index: number) {
  const b = units[index]?.bridge;
  if (!b?.weave) return;
  const arcs = weaveArcs(units, b);
  // Pass a real change between lines, not a foreign character or another
  // thread's instructions. Only the most recent intervening beat qualifies.
  const before = arcs[b.weave - 2] ?? 0;
  let prev = index - 1;
  while (prev >= before && !units[prev]?.bridge?.weave) prev--;
  return {
    beat: b.weave,
    arcs,
    ...(prev >= before ? { relay: prev + 1 } : {})
  };
}
export type Weave = NonNullable<ReturnType<typeof weaveAt>>;
export function weaveTargets(units: Unit[], index: number) {
  const w = weaveAt(units, index);
  if (!w) return [];
  const lo = w.arcs[w.beat - 2] ?? 0,
    hi = w.arcs[w.beat] ?? units.length + 1;
  return units.flatMap((u, i) =>
    !u.onlyMove && !u.bridge && i + 1 > lo && i + 1 < hi ? [i + 1] : []
  );
}
export function shiftWeave(plan: Lineup, index: number, to: number) {
  if (plan.volumes?.length || !weaveTargets(plan.units, index).includes(to))
    return;
  const from = plan.units[index]!,
    target = plan.units[to - 1]!;
  target.bridge = from.bridge!;
  delete from.bridge;
  return target.id;
}
// Derive the cue from the stable base pace, not a moving estimate (extra
// rounds) or an unchecked claim in a file. Early closure always brings it forward.
export function weaveCue(w: Weave, rounds: number) {
  return w.beat === 1
    ? 1
    : w.beat === w.arcs.length
      ? Infinity
      : Math.ceil(rounds / 2);
}
export function playedAt(w: Weave, rounds: number, rows: ChapterBatch[]) {
  return rows.find((b) => b.closes || b.part === weaveCue(w, rounds));
}
export function weavePhase(
  w: Weave,
  rounds: number,
  part: number,
  closes: boolean
) {
  const cue = weaveCue(w, rounds);
  if (part > cue) return "after";
  return closes || part === cue ? "now" : "before";
}
export function beatRecord(b: ChapterBatch) {
  const { n, action, result } = b.chapters.at(-1)!;
  return { n, action, result };
}
// The ledger is historical, not current cash. Keep both the turning action and
// its consequence at the end of that arc. A skipped arc has neither.
export function weaveMemory(
  w: Weave,
  batches: ChapterBatch[],
  units: Unit[],
  pace: (arc: number) => number
) {
  const completed = new Map(
    batches.filter((b) => b.closes).map((b) => [b.arc, b])
  );
  const wanted = w.arcs.slice(0, w.beat - 1);
  if (w.relay) wanted.push(w.relay);
  return {
    actual: wanted.flatMap((arc) => {
      const b = completed.get(arc);
      if (!b) return [];
      const { ties, assets, owed } = b.ledger;
      const prior = weaveAt(units, arc - 1)!;
      const cue = playedAt(
        prior,
        pace(arc),
        batches.filter((r) => r.arc === arc)
      );
      return [
        {
          arc,
          ...beatRecord(b),
          ...(cue && cue !== b ? { played: beatRecord(cue) } : {}),
          ties,
          assets,
          owed
        }
      ];
    }),
    skipped: wanted.filter((n) => !completed.has(n))
  };
}
export function weaveChapterRule(en: boolean) {
  return en
    ? "weave.beat is the current scene of a thread across the arcs listed. phase=before: earn a prerequisite, not the event. now: perform this bridge ONCE and show its immediate cost in the final result. after: weave.played already happened, use a new consequence, never replay it. On closes, make its consequence visible in the last action, result and ledger. Never finish the thread before its last arc. Use one continuing person, asset or skill from weave.actual; for relay, let that separate arc's outcome change the choice here. An earlier balance is historical; carry overrides it. weave.skipped are plan only: do not invent a payment or shared memory. Only on closes of the final beat show what fails without that earlier choice. No repeated trigger or forced time jump."
    : "weave.beat 是这条长线在 weave.arcs 里的第几场，不是本段的轮次。phase=before 只铺条件，不能提前演；now 才用 bridge 演这场，把代价写进本轮最后一章；after 时 weave.played 是演过的实况，只能用它的新后果，不能重演。closes 时把它的影响写进最后一章行动、结果和账目。非末场只留后手，不收整条线。沿用 weave.actual 里同一个熟人、家当或本事，若有 relay，用该段另一条线留下的实际条件改变这回的做法。旧账只作当时记录，最新 carry 优先；weave.skipped 仅有方案，不补造旧交、收款或经历。末场且 closes 才用具体行动回答 turnTest：没有早先的代价，今天哪一步办不成？不重复触发设定，不强行跳年。";
}
export function weaveRule(en: boolean) {
  return en
    ? "Each weave.arcs list identifies one thread spanning those NEW arcs. Apply only the current bridge at weave.beat. Preserve this arc's growth goal. Make one recurring person, skill or resource change over the listed arcs: pay a price, face limits or a changed allegiance, then use that change to decide the outcome ONLY at the last listed arc. For relay, use a concrete consequence from that other arc to change the choice, not two separate scenes. No duplicate rewards, imported settings or arbitrary time jumps."
    : "weave.arcs 相同的段共用一条长线，数字是新书段号。每段只演 weave.beat 对应的这一招 bridge，同时完成本段成长目标。首场为一个熟人、一门本事或一件家当付出代价，中途让它碰壁或改变立场，只有最后一场才用这个变化决定成败，回应 turnTest。若有 relay，用那个段号的另一条线留下的具体条件，改变这一次的做法，合成一件事，不是轮流表演。不要提前收线、重复领奖、硬跳年或带入配书世界。";
}
export function relationshipRule(en: boolean) {
  return en
    ? "For relationship=true give the same TWO new characters this thread throughout. Reuse the main plot's cast. First establish what one can demand of the other. Change it through an on-page cost or choice. In the last scene show the same request getting a different response for that reason. Do not equate courtesy with allegiance or spawn a side plot."
    : "relationship 为真的每条线，按同一组 weave.arcs 或同一段 episode，始终用本书同一对人物。优先用主线已有角色，先演谁能让谁做什么，中间为一个选择付代价，末场再提相似要求，用不同答复改变当段输赢。礼貌不等于归顺，不另开支线。";
}
export function episodeRule(en: boolean) {
  return en
    ? "For an episode, keep ONE arc. episode is the beat count in bridge. Give scene as ONE string with exactly that many distinct new actions, in order, separated by → (not an array). Each 12–23 Chinese characters: actor, action and change that forces the next choice. Use the new cast, rules, deadlines and costs. No labels. The last choice leads into payoff. Use turnTest to check causality: without the early choice the final outcome must change. Show the answer in action, not commentary. Adapt the question and examples to the new cast and era. Keep the arc's own goal, no transplanting source props, resetting established abilities or collecting the same reward twice."
    : "有 episode 时，按选定的戏分场，仍是一段：setup 写眼下缺什么。scene 是一个字符串，按 bridge 顺序写足 episode 指定的场数，用 → 隔开，不编号、不用数组。每场约12～23字，写本书谁做了什么、改变什么条件，逼出下场的选择。最后一场做决定，payoff 写后果。只借招数，不带例子的金额、期限或身份。用 turnTest 反推：删掉前面的选择，最后的结果就该不同。用行动写出答案，不要复述问题或另写分析。保留本段原目标，问题和例子中的职业、道具和人物换成本书已有的人和条件，不重开设定，不重复领奖。";
}

export function threadRule(en: boolean) {
  return en
    ? "For a thread without weave or relationship, build a new connection, not a timeline. Pick ONE recurring person, resource or skill in this book. Plant a costly choice, show a new limit or a change of allegiance, then make that same person or resource change the outcome. Leave a specific new use for a later arc. Do not infer time jumps, insert a new system or change its timing."
    : "有 thread 但没有 weave 和 relationship 时，长线集中在一段。跨章例子并非连续旧事。挑本书同一个熟人、一门本事或一样家当贯穿：开头主角为它付了什么，中间它为何不够用或谁改了主意，结尾让它以新用法改变胜负，再留下以后还能用的关系或条件。不为了示例跳年、另加系统或改变系统早到迟到的方向。";
}
// Carry only witnessed choices from the active track. Do not resurrect a skipped arc,
// the old balance, an editorial prompt or a future hook as an accomplished event.
export function threadReceipt(
  plan: Lineup,
  batches: ChapterBatch[],
  arc: number,
  pace: (plan: Lineup, arc: number) => { rounds: number }
) {
  const bridge = plan.units[arc - 1]?.bridge;
  const e = episodeFor(bridge);
  if (!e?.thread) return;
  const arcs = bridge?.weave ? weaveArcs(plan.units, bridge) : undefined;
  if (arcs && arcs.at(-1) !== arc) return;
  const rounds = arcs
    ? batches.filter((b) => b.closes && arcs.includes(b.arc))
    : batches.filter((b) => b.arc === arc);
  if (rounds.length !== e.steps.length) return;
  const first = rounds[0],
    last = rounds.at(-1);
  if (!first || (!arcs && first.part !== 1) || !last?.closes) return;
  // A completed relationship needs the actual intervening choice as well.
  const middle = rounds[1];
  const turn =
    arcs && e.people && middle
      ? playedAt(
          { arcs, beat: 2 },
          pace(plan, middle.arc).rounds,
          batches.filter((b) => b.arc === middle.arc)
        )
      : middle;
  return {
    arc,
    ...(e.people && turn
      ? { turn: { ...beatRecord(turn), ties: turn.ledger.ties } }
      : {}),
    opening: beatRecord(
      arcs ? batches.find((b) => b.arc === first.arc)! : first
    ),
    ending: beatRecord(last),
    ties: last.ledger.ties
  };
}
