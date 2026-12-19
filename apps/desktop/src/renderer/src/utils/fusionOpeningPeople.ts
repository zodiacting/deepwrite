import type { ChapterBatch } from "./fusionChapters";
import { literalInContext } from "./fusionInheritance";
import { firstBoard, type Lineup } from "./fusionLineup";
import type { LineupStory } from "./fusionLineupReview";

// Store a reading cue, never a model's biography or an assertion about motive.
// Recompute both ends from this version on every edit, including hand edits.
export function openingPerson(
  plan: Lineup,
  story: Pick<LineupStory, "units" | "returning">,
  who: unknown = story.returning
) {
  if (
    !plan.opening ||
    typeof who !== "string" ||
    !/^[\p{L}][\p{L}·]{0,10}[\p{L}]$/u.test(who) ||
    /^(?:主角|男主角?|女主角?|配角|某人|熟人|对方|自己|他们|她们|大家|众人|系统|人物|旁人|路人|一个人)$/u.test(
      who
    )
  )
    return;
  const rows = story.units
    .slice(0, firstBoard(plan).units.length)
    .filter((u) => [u.scene, u.payoff].some((s) => literalInContext(s, who)));
  const first = rows[0],
    later = rows.at(-1);
  if (
    !first ||
    !later ||
    first.n > 2 ||
    first.n >= later.n ||
    (first.scene === later.scene && first.payoff === later.payoff)
  )
    return;
  return { who, first, later };
}

type Person = NonNullable<ReturnType<typeof openingPerson>>;

// A name in the plan or the ledger isn't evidence of a chapter action. Do
// not take an unplayed event, a forward hook or another track as history.
export function personScene(batches: ChapterBatch[], arc: number, who: string) {
  for (const b of batches.slice().reverse()) {
    if (b.arc !== arc) continue;
    const c = b.chapters
      .slice()
      .reverse()
      .find(
        (x) =>
          literalInContext(x.action, who) || literalInContext(x.result, who)
      );
    if (c) return { n: c.n, action: c.action, result: c.result };
  }
}

export function personPassages(person: Person, batches: ChapterBatch[]) {
  return [person.first, person.later].map((u) => ({
    u,
    seen: personScene(batches, u.n, person.who),
    outlined: batches.some((b) => b.arc === u.n)
  }));
}

function personPlan(person: Person, en: boolean, batches: ChapterBatch[]) {
  const { who } = person;
  return [
    en
      ? `${who} · new story plan only. Follow the actual outline and latest ledger first.`
      : `${who} · 新书方案，未必已经发生。已有章纲时，以章纲和最近账目为准。`,
    ...personPassages(person, batches).map(({ u, seen, outlined }) => {
      if (seen)
        return [
          en ? `Outline ch. ${seen.n}` : `已排第${seen.n}章`,
          seen.action,
          seen.result
        ].join(" · ");
      if (outlined)
        return en
          ? `#${u.n}: name not located in the selected outline actions/results. Do not assume a prior choice.`
          : `第${u.n}段：所选章纲的行动和结果里没找到这个称呼，不把计划当成已经发生的事。`;
      return [
        en ? `Plan #${u.n}` : `计划第${u.n}段`,
        u.setup,
        u.scene,
        u.payoff
      ].join(" · ");
    }),
    en
      ? "What does this person stand to lose? Let an earlier choice change the terms of the later one, not just their opinion."
      : "这个人怕失去什么？前一次选择要改变后一次行动的条件，不能只让人改口夸主角。"
  ].join("\n");
}

export function openingConflict(
  plan: Lineup,
  story: LineupStory | undefined,
  from: number,
  to: number,
  en: boolean,
  batches: ChapterBatch[] = []
) {
  if (!plan.opening || !story || from !== 1) return {};
  const person = openingPerson(plan, story);
  return {
    conflict: story.units[0]!.setup,
    ...(person && person.later.n <= to
      ? { relationships: personPlan(person, en, batches) }
      : {})
  };
}
