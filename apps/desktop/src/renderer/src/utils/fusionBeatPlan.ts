import { normalize } from "./fusionChain";
import { nearCopy } from "./fusionContest";
import { currentLandings } from "./fusionLandings";
import type { Lineup, outline } from "./fusionLineup";
import { chapterPace } from "./fusionRuns";
import { weaveCue } from "./fusionEpisodes";
import type { LineupStory } from "./fusionLineupReview";

type Step = ReturnType<typeof outline>[number];
type Row = LineupStory["units"][number];
// The text the author sees and edits is the plan. Do not infer scenes from
// punctuation, sentence count, keywords or an equally sized slice of a draft.
export function plannedBeats(scene: string, count?: number, example?: string) {
  if (!count || count < 3 || count > 6) return;
  const rows = scene
    .trim()
    .split(/→|\r?\n/u)
    .map((s) => s.trim());
  if (rows.length !== count) return;
  // Do not label the library example itself as a new adaptation.
  const seen = example?.split("→").map(normalize) ?? [];
  for (const s of rows) {
    const text = normalize(s);
    if (
      (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 6 ||
      seen.some((prior) => nearCopy(prior, text))
    )
      return;
    seen.push(text);
  }
  return rows;
}

// Only request decisions in long growth arcs. Episode steps already have a
// selected schedule of their own. Never put a source coordinate in this map.
export function choiceRules(plan: Lineup, steps: Step[], en: boolean) {
  if (!plan.rhythm) return [];
  const order = steps.flatMap((s) => {
    if (s.episode) return [];
    const { rounds } = chapterPace(plan, s.n);
    if (rounds < 3) return [];
    const bridgeAt = s.weave && Math.min(rounds, weaveCue(s.weave, rounds));
    return [{ n: s.n, count: rounds, bridgeAt }];
  });
  if (!order.length) return [];
  return [
    en
      ? "For each n in choices, scene is one string of count distinct actions separated by →, 12–24 Chinese characters each. Show a decision under pressure, a concrete change making someone respond differently, then a new use or price of that change determining the outcome. Extra actions must earn a prerequisite or test a selected play, not repeat a win. Stage bridge only at bridgeAt when given. Keep each landing inside one action. Put the outcome in payoff."
      : "choices 列出的新书段号，scene 写成一串用 → 分开的行动，正好 count 次，每次12～24字。先在两难中出手，再让一个熟人因结果改做法，最后用这次变化换到原来拿不到的东西，或为它付代价。多出来的行动要用来争取缺的条件或让选定的招数经受一次考验，不重复领奖。有 bridgeAt 时只在这个序号的行动里用 bridge。每个落点只摘一次行动里的字。payoff 单写最后结果。",
    `choices=${JSON.stringify(order)}`
  ];
}

// A plan action is not evidence that it happened. The role is a writing cue,
// not a synthetic event. An extension postpones (never repeats) the last beat.
export function choiceTurn(
  step: Step,
  story: LineupStory,
  rounds: number,
  part: number,
  closes: boolean,
  en: boolean
) {
  if (rounds < 3 || step.episode) return;
  const row = story.units[step.n - 1]!;
  const extending = !closes && part >= rounds;
  const role = closes
    ? en
      ? "Spend an earlier choice to earn the payoff"
      : "用前面的选择换到这段的收获"
    : extending
      ? en
        ? "Resolve a fresh cost without spending the final choice"
        : "先解决新麻烦，最后的选择留到收尾"
      : part === 1
        ? en
          ? "Choose under pressure and show the immediate cost"
          : "让主角做取舍，当场看见得失"
        : part === rounds - 1
          ? en
            ? "Let the earlier outcome change a familiar person's next move"
            : "上一步有了结果，熟人这回怎么做？"
          : part === 2 && step.need
            ? en
              ? "Put an earlier condition to work or earn what is missing"
              : "用一次前面挣来的条件，缺的先挣到"
            : en
              ? "Make the chosen tactic meet resistance and change its price"
              : "让这招遇到阻力，换个办法或多付代价";
  const { play, bridge } = draftTactics(step, row, currentLandings(story));
  const all = plannedBeats(row.scene, rounds, step.bridge);
  const cue = step.weave && Math.min(rounds, weaveCue(step.weave, rounds));
  // A cross-thread action with an inconsistent or missing pointer can't
  // safely be assigned to one round just because the count matches.
  const split =
    all &&
    (!cue || (bridge && all[cue - 1]?.includes(bridge.action))) &&
    [play, bridge].every((p) => !p || all.some((a) => a.includes(p.action)));
  const scene = !split
    ? row.scene
    : extending
      ? ""
      : closes
        ? all.slice(Math.min(part, rounds) - 1).join(" → ")
        : all[part - 1]!;
  const rule = split
    ? extending
      ? en
        ? "Use the previous result and current ledger. No scheduled decision this round."
        : "这轮是加戏，只接实际结果和账目，不重演前面的选择，不提前写收尾。"
      : closes && part < rounds
        ? en
          ? "Compress all remaining decisions in goal.scene in order, keeping who pays and decides."
          : "提前收尾。把 goal.scene 剩下的选择顺着写完，可合并场面，不能漏掉谁决定、谁付代价。"
        : en
          ? "Only the planned action in goal.scene is due now. Show the change it forces."
          : "goal.scene 只写了本轮该做的事。写清它造成的变化，不抢后面的戏。"
    : en
      ? "goal.scene covers the whole arc. Use the ledger to find the next unplayed change. Do not invent a split."
      : "goal.scene 是整段方案，没分清各轮。按实际进展选还没写过的变化，不把整段每轮演一遍。";
  return {
    role,
    rule,
    action: split ? scene : undefined,
    play: split && play && !scene.includes(play.action) ? "" : undefined,
    goal: split
      ? {
          n: row.n,
          setup: row.setup,
          scene,
          ...(closes ? { payoff: row.payoff } : {})
        }
      : row
  };
}

// For an unmarked older draft there is no trustworthy one-to-one alignment.
// A verified plan action can still replace the whole example. Separately,
// withhold a reference deadline if this draft already gives a different one.
// Do not compare quantities as balances, infer equivalence or change the text.
function durations(s: string) {
  // Conservative fallback for old prose only. Compare explicit periods of
  // the same scale; an ordinal or a different unit is not a competing term.
  const spans =
    /(?<![第零〇一二两三四五六七八九十百千万半0-9])([零〇一二两三四五六七八九十百千万半0-9]+)(天|日|夜|年|个月|周|小时|时辰|分钟)/gu;
  return Array.from(s.matchAll(spans), ([, amount, unit]) => ({
    amount,
    unit: unit === "日" ? "天" : unit
  }));
}
function competingTime(row: Row, step: Step) {
  // setup contains inherited background (e.g. a system thirty years late),
  // not necessarily the terms someone negotiated in this arc.
  const own = durations([row.scene, row.payoff].join("\n"));
  return (
    own.length > 0 &&
    durations([step.bridge, step.thread, step.turnTest].join("\n")).some(
      ({ unit, amount }) =>
        own.some((d) => d.unit === unit) &&
        !own.some((d) => d.unit === unit && d.amount === amount)
    )
  );
}
export function draftTactics(
  step: Step,
  row: Row,
  hits: ReturnType<typeof currentLandings>
) {
  const find = (kind: "play" | "bridge") =>
    hits.find((x) => x.n === step.n && x.kind === kind);
  const play = find("play"),
    bridge = find("bridge");
  const beats = plannedBeats(row.scene, step.episode, step.bridge);
  // After an edit, never silently restore the old example behind a broken
  // sequence. Work from the whole draft until the author splits it again.
  const whole =
    !!step.episode &&
    !beats &&
    (!!bridge || /[→\n]/u.test(row.scene) || competingTime(row, step));
  return { play, bridge, beats, whole };
}
export function chapterTactics(
  step: Step,
  story: LineupStory,
  part: number,
  closes: boolean,
  en: boolean
) {
  const row = story.units[step.n - 1]!;
  const { play, bridge, beats, whole } = draftTactics(
    step,
    row,
    currentLandings(story)
  );
  const beat = beats?.[part - 1];
  const localized = !!(beat || whole || bridge);
  // Don't let a quote elsewhere in the arc expose the later decision early.
  const playHere = !play
    ? step.play
    : !beat || beat.includes(play.action)
      ? play.action
      : "";
  const rule = beat
    ? en
      ? "Only goal.scene is scheduled now. Do not invent a later win. Resolve the prior hook first. Preserve who decides, volunteers or imposes terms. In the closing round, pay off an earlier choice."
      : "goal.scene 就是这一场新书行动，先接上轮钩子，再把这一场写透。谁定条件、谁自愿让步不能颠倒。未到收尾不预支后场，收尾让前场的选择改变胜负。"
    : whole
      ? en
        ? "goal covers the whole arc. No confirmed split. Spend one unplayed change in order this round, using actual earlier results. Save the final choice for closes."
        : "goal 是本段整体方案，没有逐场对应。从已排的实际选择接起，按顺序推进一个还没发生的变化，最后一轮才兑现整段。别把主角主动让步改成别人开出的条件。"
      : step.episode
        ? en
          ? "No confirmed split. method.bridge and turnTest are examples only. Adapt the choice, never the example's people, amounts, conditions or deadlines. Actual carry and the new goal take precedence."
          : "尚无逐场对应。method.bridge 和 turnTest 只举例，不是事实。借选择和代价，不带示例中的人物、金额、成交条件和期限。以本书目标与实际账目为准。"
        : undefined;
  return {
    beat,
    whole,
    localized,
    rule,
    play: playHere,
    action: beat ?? (whole ? undefined : bridge?.action),
    goal: beat
      ? {
          n: row.n,
          setup: row.setup,
          scene: beat,
          ...(closes ? { payoff: row.payoff } : {})
        }
      : row
  };
}
