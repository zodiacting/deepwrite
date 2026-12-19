import { playbooks, type PairedPlay } from "./fusionPlaybooks";
import type { Lineup, Unit } from "./fusionLineup";

export type Move = {
  book: string;
  to: number;
  move: string;
  episode?: true;
  // Ordered scene number, not a chapter round. Its arc follows the card.
  weave?: number;
  pair?: { from: number; part: 1 | 2 };
};
export function pairFor(b?: Move) {
  if (!b?.pair) return;
  const p = b.pair;
  return playbooks[b.book]?.pairs?.find(([a, z]) => a === p.from && z === b.to);
}
export function pairMove(book: string, row: PairedPlay, part: 1 | 2): Move {
  return {
    book,
    to: row[1],
    move: part === 1 ? row[3] : row[4],
    pair: { from: row[0], part }
  };
}
export function samePair(b: Move | undefined, other: Move | undefined) {
  return (
    !!b?.pair &&
    !!other?.pair &&
    b.book === other.book &&
    b.to === other.to &&
    b.pair.from === other.pair.from
  );
}
export function pairPositions(units: Unit[], b: Move) {
  const index = (part: number) =>
    units.findIndex(
      (u) => samePair(u.bridge, b) && u.bridge?.pair?.part === part
    );
  return [index(1), index(2)] as const;
}
// A link is to its actual partner, even when another arc is inserted in the gap.
// Reject a crossed request, not the intervening unrelated edits.
export function validPairs(units: Unit[]) {
  const seen = new Set<string>();
  for (const u of units) {
    const b = u.bridge;
    if (!b?.pair) continue;
    const [a, z] = pairPositions(units, b);
    if (a < 0 || z <= a || units[a]!.onlyMove !== units[z]!.onlyMove)
      return false;
    const key = JSON.stringify([b.book, b.pair.from, b.to, b.pair.part]);
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
export function echoAt(
  units: Unit[],
  index: number
): { nextArc?: number; priorArc?: number } | undefined {
  const b = units[index]?.bridge;
  if (!b?.pair) return;
  const [a, z] = pairPositions(units, b);
  if (a < 0 || z <= a) return;
  return b.pair.part === 1 ? { nextArc: z + 1 } : { priorArc: a + 1 };
}
export function removePair(plan: Lineup, b: Move) {
  if (!b.pair) return false;
  const [a, z] = pairPositions(plan.units, b);
  if (a < 0 || z <= a) return false;
  if (plan.units[a]!.onlyMove) {
    if (plan.units.length <= 2) return false;
    plan.units = plan.units.filter((_, i) => i !== a && i !== z);
  } else {
    delete plan.units[a]!.bridge;
    delete plan.units[z]!.bridge;
  }
  return true;
}
export function pairRule(en: boolean) {
  return en
    ? "nextArc and priorArc connect two NEW arcs, even when far apart. In the first, show a concrete outcome (including setbacks) that changes a relationship, cost or limit. In the second, bring that same person or constraint back through an action. Change the choice and outcome because of it. Preserve the lead book's world, era and growth goals. Adapt example occupations, genders and devices, do not import a new genre, reset the cast, or repeat the first outcome."
    : "nextArc 和 priorArc 是本书前后两场的段号，可以隔段。前场要写出具体结果（也可以吃亏），留下一个人的态度变化、一笔代价或新限制；后场让同一个人真的改做一件事，或用到那次留下的条件，改变这一回的选择和结果。拿掉前场，后场就不能照样发生。不要重演上次的办法。人物、性别、行业、时代、能力和道具要服从新书已有设定，不能把配书世界观带进来；原有段落仍兑现自己的成长目标。";
}
