import { normalize } from "./fusionChain";
import { keptTerms } from "./fusionSerial";
import { locksFor } from "./fusionInheritance";
import { outline, type Lineup } from "./fusionLineup";
import type { ChapterBatch } from "./fusionChapters";
import type { LineupStory } from "./fusionLineupReview";

type Step = ReturnType<typeof outline>[number];
type Arc = LineupStory["units"][number];
type Kind = "play" | "bridge";
type Target = { n: number; kind: Kind };
export type Landing = Target & {
  action: string;
  result: string;
  // Never read a snapshot from a model or file. Any edit can change the
  // meaning of an excerpt even if the excerpt itself remains in the text.
  snapshot: string;
};
const kinds = ["play", "bridge"] as const;
export function landingTargets(steps: Step[]) {
  return steps.flatMap((s) =>
    kinds.flatMap((kind) => (s[kind]?.trim() ? [{ n: s.n, kind }] : []))
  );
}
// A chapter range locates the arc, NOT a matching phrase or a promise that
// the tactic worked. Never guess excerpts from a hook or another round.
export function landingContext(batches: ChapterBatch[], { n, kind }: Target) {
  const rows = batches.filter((b) => b.arc === n);
  const chapters = rows.flatMap(
    (b) => b.landings?.filter((x) => x.kind === kind) ?? []
  );
  const first = rows[0]?.chapters[0],
    end = rows.at(-1),
    last = end?.chapters.at(-1);
  return {
    chapters,
    range:
      first && last && end
        ? { first: first.n, last: last.n, closed: end.closes }
        : undefined,
    // Even old drafts have the action and result for each completed batch.
    // Show them as context only. No evidence is added to the actual model.
    endings: chapters.length
      ? []
      : rows.map((b) => {
          const { n, action, result } = b.chapters.at(-1)!;
          return { n, action, result };
        })
  };
}
// Do not send shelf coordinates. n is the new draft's number, not a source
// location. The same arc may have BOTH a selected play and an extra tactic.
export function landingRequest(steps: Step[], en: boolean) {
  const targets = landingTargets(steps);
  if (!targets.length) return { rules: [], fields: {} };
  return {
    rules: [
      en
        ? "For each listed n:kind make the new scene depend on that play or bridge. Show who decides, who pays and what changes in payoff. Distinguish an imposed condition from a voluntary choice. Two picks in one arc must do different work in the same event. Then append landings at the top level. For each pick copy a unique exact 6–40 character action from that unit's NEW scene and result from its NEW payoff. Use distinct action spans, never a keyword, explanation, source or example. If absent, fix the scene first."
        : "逐个看下面的「段号:借法」。写明谁拍板、谁付代价、谁因此改了做法；区分别人开出的条件和主角自己作的决定。payoff 写由此改变的结果。同段有 play 和 bridge 时，两招在一件事里各起不同作用。把落点放在顶层 landings：每项照填 n、kind，action 从本段新写的 scene 连续照摘，result 从该段 payoff 连续照摘，各取能单独看懂的6～40字，行动不能重用。找不到先改剧情，不摘示例、原书、单个词，不写分析。",
      targets.map(({ n, kind }) => `${n}:${kind}`).join(", ")
    ],
    fields: { landings: [{ ...targets[0]!, action: "…", result: "…" }] }
  };
}
export function landingTerms(plan: Lineup) {
  return [...keptTerms(plan), ...locksFor(plan).map((x) => x.value)];
}
function exact(s: unknown, text: string, terms: string[]): s is string {
  return (
    typeof s === "string" &&
    s.length <= 80 &&
    [...s].length <= 40 &&
    (s.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 6 &&
    !terms.some((t) => normalize(t) === normalize(s)) &&
    text.includes(s) &&
    text.indexOf(s) === text.lastIndexOf(s)
  );
}
const key = (t: Target) => `${t.n}:${t.kind}`;
const snapshot = (arc: Arc) =>
  JSON.stringify([arc.setup, arc.scene, arc.payoff]);
function candidates(raw: unknown, max: number) {
  if (!Array.isArray(raw) || raw.length > max) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const { n, kind, action, result } = item as Record<string, unknown>;
    if (
      typeof n !== "number" ||
      !Number.isSafeInteger(n) ||
      (kind !== "play" && kind !== "bridge")
    )
      return [];
    return [{ n, kind: kind as Kind, action, result }];
  });
}
// A pointer can help locate words; it can never certify creative quality.
// Reject duplicate labels and overlapping action spans for two picks in one
// arc. Shared payoffs are allowed: the point can be a single combined win.
export function readLandings(
  raw: unknown,
  plan: Lineup,
  units: Arc[]
): Landing[] {
  const steps = outline(plan);
  const fixed = landingTerms(plan);
  const targets = landingTargets(steps);
  const rows = candidates(raw, targets.length * 2);
  const found = targets.flatMap((target) => {
    const matching = rows.filter((r) => key(r) === key(target));
    const arc = units[target.n - 1];
    if (matching.length !== 1 || !arc) return [];
    const { action, result } = matching[0]!;
    const step = steps[target.n - 1]!;
    const terms = [...fixed, ...step.keep, step.motif];
    if (
      !exact(action, arc.scene, terms) ||
      !exact(result, arc.payoff, terms) ||
      normalize(action) === normalize(result)
    )
      return [];
    return [{ ...target, action, result, snapshot: snapshot(arc) }];
  });
  return distinctActions(found, (n) => units[n - 1]!.scene);
}
function distinctActions<T extends ChapterLanding>(
  rows: T[],
  text: (n: number) => string
) {
  return rows.filter(
    (a) =>
      !rows.some((b) => {
        if (a === b || a.n !== b.n) return false;
        if (normalize(a.action) === normalize(b.action)) return true;
        const scene = text(a.n),
          i = scene.indexOf(a.action),
          j = scene.indexOf(b.action);
        return i < j + b.action.length && j < i + a.action.length;
      })
  );
}
export function currentLandings(story: LineupStory) {
  return (story.landings ?? []).flatMap(
    ({ n, kind, action, result, snapshot: prior }) => {
      const arc = story.units[n - 1];
      return arc && snapshot(arc) === prior
        ? [{ n, kind, action, result }]
        : [];
    }
  );
}
// Only a writable arc may acquire a new pointer. Never let an overlong or
// invalid reply displace the prior version's evidence outside this edit.
export function mergeLandings(
  story: LineupStory,
  raw: unknown,
  writable: Step[]
) {
  const targets = landingTargets(writable);
  const allowed = new Set(targets.map(key));
  const keep = currentLandings(story).filter(
    (r) => !writable.some((w) => w.n === r.n)
  );
  return [
    ...keep,
    ...candidates(raw, targets.length * 2).filter((r) => allowed.has(key(r)))
  ];
}

// A proposal is not a performed action. Only accept a citation to an action
// and the immediate result of that SAME chapter in this round, never a hook.
export type ChapterLanding = Target & { action: string; result: string };
type ChapterFields = Pick<Arc, "n"> & { action: string; result: string };
export function chapterLandings(
  raw: unknown,
  { eligible, excludedTerms }: { eligible: Kind[]; excludedTerms: string[] },
  chapters: ChapterFields[]
) {
  if (!eligible.length || !Array.isArray(raw)) return [];
  const items = candidates(raw, eligible.length * 2);
  const rows = eligible.flatMap((kind) => {
    const matches = items.filter((x) => x.kind === kind);
    if (matches.length !== 1) return [];
    const { n, action, result } = matches[0]!;
    const c = chapters.find((row) => row.n === n);
    if (
      !c ||
      !exact(action, c.action, excludedTerms) ||
      !exact(result, c.result, excludedTerms) ||
      normalize(action) === normalize(result)
    )
      return [];
    return [{ n, kind, action, result }];
  });
  return distinctActions(rows, (n) => chapters.find((c) => c.n === n)!.action);
}
export function chapterLandingRequest(
  step: Step,
  phase: string | undefined,
  first: number,
  en: boolean
) {
  const eligible = landingTargets([step]).flatMap(({ kind }) =>
    kind === "bridge" && phase && phase !== "now" ? [] : [kind]
  );
  if (!eligible.length) return { eligible, rules: [], field: "" };
  const list = eligible.join(", ");
  return {
    eligible,
    rules: [
      en
        ? `Preserve who decides and who pays in goal. Do not turn a voluntary choice into an imposed condition. When a tactic (${list}) changes a decision this round, include one top-level landings item per such kind. n is the NEW chapter number. Copy unique 6–40 character spans from that same chapter's action and result, never a hook. Do not reuse an action, rush a later beat or replay an earlier one. Omit unplayed kinds.`
        : `遵守 goal 里谁作决定、谁付代价，不把自愿让步改成被迫服从。本轮实际改变决定的招（${list}），每种在顶层 landings 里标一处：kind 照填，n 用本轮新章号，action 和 result 分别连续照摘该章行动和结果各6～40字，不摘钩子。不能共用行动。尚未用或前面用过的招不必再演，不提前兑现。`
    ],
    field: `"landings":[{"n":${first},"kind":"${eligible[0]}","action":"…","result":"…"}],`
  };
}
