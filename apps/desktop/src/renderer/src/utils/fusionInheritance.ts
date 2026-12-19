import type { Lineup } from "./fusionLineup";
import type { LineupStory } from "./fusionLineupReview";
import { normalize } from "./fusionChain";

export const settingKinds = [
  "identity",
  "opening",
  "gift",
  "era",
  "bond"
] as const;
export type SettingKind = (typeof settingKinds)[number];
export type Setting = { kind: SettingKind; value: string; locked: boolean };
export function createSettings(
  suggestions: Partial<Record<SettingKind, string>> = {}
): Setting[] {
  return settingKinds.map((kind) => ({
    kind,
    value: suggestions[kind] ?? "",
    locked: false
  }));
}
export function locksFor(plan: Lineup) {
  return plan.settings
    .filter((s) => s.locked)
    .map(({ kind, value }) => ({ kind, value: value.trim() }));
}
export type Anchor = { kind: SettingKind; n: number; quote: string };
type Arc = LineupStory["units"][number];
const passages = (arc: Arc) => [arc.setup, arc.scene, arc.payoff];
// Keep only locators that can be checked against the newly written arcs. Never
// display or forward additional model commentary or an unverified quotation.
export function readAnchors(
  raw: unknown,
  plan: Lineup,
  units: Arc[]
): Anchor[] {
  if (!Array.isArray(raw) || raw.length > settingKinds.length) return [];
  return locksFor(plan).flatMap(({ kind }) => {
    const entries = raw.filter((x) => x?.kind === kind);
    if (entries.length !== 1) return [];
    const { n, quote } = entries[0] as Record<string, unknown>;
    if (
      typeof n !== "number" ||
      !Number.isInteger(n) ||
      typeof quote !== "string" ||
      quote.length > 100 ||
      normalize(quote).length < 6
    )
      return [];
    const arc = units[n - 1];
    return arc && passages(arc).some((s) => s.includes(quote))
      ? [{ kind, n, quote }]
      : [];
  });
}
// A changed arc always needs a fresh author decision. Text snapshots stay local.
export function confirmArc(story: LineupStory, kind: SettingKind, n: number) {
  const arc = story.units[n - 1];
  if (!arc) return;
  story.confirmations ??= {};
  story.confirmations[kind] = { n, snapshot: JSON.stringify(arc) };
}
// Obvious refusals/negations should go to the author, not count as literal hits.
// This deliberately is not an inference about the meaning of the passage.
export function literalInContext(part: string, value: string) {
  if (
    !value ||
    !part.includes(value) ||
    normalize(part.replaceAll(value, "")).length < 4
  )
    return false;
  const before = part.slice(0, part.indexOf(value));
  return !/(?:不|并非|没有|没能|从未|并未|拒绝|放弃|不肯|不愿|不再|不是|并不是|未曾|不曾)(?:成为|当|去|跟他|跟她|做)?[“「\s]*$/u.test(
    before
  );
}
export function locateSettings(plan: Lineup, story: LineupStory) {
  return locksFor(plan).map(({ kind, value }) => {
    const confirmed = story.confirmations?.[kind];
    const manual =
      confirmed &&
      JSON.stringify(story.units[confirmed.n - 1]) === confirmed.snapshot
        ? confirmed.n
        : undefined;
    const direct = story.units.find((u) =>
      passages(u).some((part) => literalInContext(part, value))
    );
    const evidence = story.anchors?.find(
      (a) =>
        a.kind === kind &&
        story.units[a.n - 1] &&
        passages(story.units[a.n - 1]!).some((s) => s.includes(a.quote))
    );
    const n = manual ?? direct?.n;
    const suggested = evidence?.n;
    return {
      kind,
      value,
      n,
      manual: !!manual,
      suggested,
      quote: evidence?.quote
    };
  });
}
export const modeLabels = {
  zh: { A: "只借爽点", B: "跟着主角成长", C: "保留经典场面" },
  en: {
    A: "Borrow the payoff",
    B: "Follow the lead’s growth",
    C: "Keep the scene types"
  }
} as const;
const labels = {
  identity: ["主角身份", "Lead identity"],
  opening: ["开局事件", "Opening event"],
  gift: ["金手指 / 专长", "Ability or advantage"],
  era: ["时代 / 背景", "Era or setting"],
  bond: ["人物关系", "Relationship"]
} as const;
export function settingLabel(kind: SettingKind, en: boolean) {
  return labels[kind][en ? 1 : 0];
}
