import {
  readSample,
  restoreSample,
  type OpeningSample
} from "./fusionOpeningSample";
import { openingPerson } from "./fusionOpeningPeople";
import {
  copiesTrace,
  entriesFor,
  openingDevice,
  outline,
  proof,
  type Lineup
} from "./fusionLineup";
import {
  literalInContext,
  locateSettings,
  readAnchors,
  type Anchor,
  type SettingKind
} from "./fusionInheritance";
import { readLandings, type Landing } from "./fusionLandings";
import { deviceAction, type OpeningDevice } from "./fusionOpeningDevices";
import { keptTerms } from "./fusionSerial";
import { actionIndex } from "./fusionContest";
import { normalize } from "./fusionChain";
import { copiesEvidence, parseObject } from "./smartFusion";

export type LineupStory = {
  sample?: OpeningSample;
  returning?: string;
  anchors?: Anchor[];
  landings?: Landing[];
  confirmations?: Partial<Record<SettingKind, { n: number; snapshot: string }>>;
  title: string;
  synopsis: string;
  hook: string;
  next: string;
  units: { n: number; setup: string; scene: string; payoff: string }[];
};
export const arcLimits = { setup: 180, scene: 240, payoff: 180 } as const;
export const openingLimits = {
  hook: 600,
  title: 160,
  synopsis: 1400,
  ...arcLimits
} as const;
function text(s: unknown, max: number): s is string {
  return typeof s === "string" && !!normalize(s) && s.length <= max;
}
function copied(plan: Lineup, story: LineupStory) {
  const content = [
    story.title,
    story.hook,
    story.synopsis,
    story.next,
    ...(plan.volumes ?? []).map((v) => v.hook),
    ...story.units.flatMap((u) => [u.setup, u.scene, u.payoff])
  ].join("\n");
  return copiesTrace(plan, content) || copiesEvidence(proof(plan), content);
}
// Repair is syntax-only; every normalized reply still passes the full domain validator.
function removeUnambiguousEmptyMember(raw: string): string | undefined {
  const removals: { start: number; end: number }[] = [];
  const stack: ("object" | "array")[] = [];
  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];
    if (char === '"') {
      const start = i;
      i++;
      for (; i < raw.length; i++) {
        if (raw[i] === "\\") i++;
        else if (raw[i] === '"') break;
      }
      if (i >= raw.length) return;
      if (raw.slice(start, i + 1) === '""' && stack.at(-1) === "object") {
        let before = start - 1;
        while (before >= 0 && /\s/u.test(raw[before]!)) before--;
        let after = i + 1;
        while (after < raw.length && /\s/u.test(raw[after]!)) after++;
        if (raw[before] === "," && raw[after] === "}")
          removals.push({ start: before, end: i + 1 });
      }
      continue;
    }
    if (char === "{") stack.push("object");
    else if (char === "[") stack.push("array");
    else if (char === "}" || char === "]") {
      const expected = char === "}" ? "object" : "array";
      if (stack.pop() !== expected) return;
    }
  }
  if (!removals.length || stack.length) return;
  let fixed = raw;
  for (const { start, end } of removals.reverse())
    fixed = fixed.slice(0, start) + fixed.slice(end);
  return fixed;
}

function decodeJsonStringFragment(fragment: string): string | undefined {
  try {
    const value: unknown = JSON.parse(`"${fragment}"`);
    return typeof value === "string" ? value : undefined;
  } catch {
    return;
  }
}

function readableMalformedReply(raw: string): string {
  const source = raw
    .trim()
    .replace(/^```(?:json)?\s*/iu, "")
    .replace(/\s*```$/u, "");
  const labels: [string, string][] = [
    ["title", "书名"],
    ["genre", "题材"],
    ["synopsis", "简介"],
    ["hook", "开场"],
    ["next", "后续方向"],
    ["after", "试读"]
  ];
  const lines: string[] = [];
  for (const [key, label] of labels) {
    const match = source.match(
      new RegExp(String.raw`"${key}"\s*:\s*"((?:\\.|[^"\\])*)"`, "u")
    );
    const value = match?.[1] ? decodeJsonStringFragment(match[1]) : undefined;
    if (value?.trim()) lines.push(`${label}\n${value.trim()}`);
  }
  const units =
    /\{\s*"n"\s*:\s*(\d+)\s*,\s*"setup"\s*:\s*"((?:\\.|[^"\\])*)"\s*,\s*"scene"\s*:\s*"((?:\\.|[^"\\])*)"\s*,\s*"payoff"\s*:\s*"((?:\\.|[^"\\])*)"\s*\}/gu;
  for (const match of source.matchAll(units)) {
    const [n, setup, scene, payoff] = match
      .slice(1)
      .map((part) => (part ? decodeJsonStringFragment(part) : undefined));
    if (setup && scene && payoff)
      lines.push(
        `第 ${n} 段\n铺垫：${setup}\n人物行动：${scene}\n结果：${payoff}`
      );
  }
  if (lines.length) return lines.join("\n\n");
  const looksStructured =
    /^[[{]/u.test(source) ||
    /"(?:title|synopsis|hook|units|next)"\s*:/u.test(source);
  return looksStructured
    ? "本次回复未能整理成可读方案，原稿未改动。"
    : raw.trim();
}

export function readableLineupReply(raw: string): string {
  const fixed = removeUnambiguousEmptyMember(raw);
  const value = parseObject(raw) ?? (fixed ? parseObject(fixed) : undefined);
  if (!value) return readableMalformedReply(raw);
  const labels: [string, string][] = [
    ["title", "书名"],
    ["genre", "题材"],
    ["synopsis", "简介"],
    ["hook", "开场"],
    ["next", "后续方向"],
    ["after", "试读"]
  ];
  const lines: string[] = [];
  for (const [key, label] of labels)
    if (typeof value[key] === "string" && value[key].trim())
      lines.push(`${label}\n${value[key].trim()}`);
  if (Array.isArray(value.units))
    for (const [i, row] of value.units.entries()) {
      if (!row || typeof row !== "object") continue;
      const unit = row as Record<string, unknown>;
      const parts = [
        ["铺垫", unit.setup],
        ["人物行动", unit.scene],
        ["结果", unit.payoff]
      ].filter(
        (part): part is [string, string] =>
          typeof part[1] === "string" && !!part[1].trim()
      );
      if (parts.length)
        lines.push(
          `第 ${typeof unit.n === "number" ? unit.n : i + 1} 段\n` +
            parts.map(([label, text]) => `${label}：${text.trim()}`).join("\n")
        );
    }
  return lines.length ? lines.join("\n\n") : readableMalformedReply(raw);
}

export function readLineup(raw: string, plan: Lineup) {
  let value = parseObject(raw);
  // Correct only a provably invalid empty trailing key; never invent story text.
  const withoutEmptyKey = value ? undefined : removeUnambiguousEmptyMember(raw);
  if (!value && withoutEmptyKey) value = parseObject(withoutEmptyKey);
  // A stream may end in the last, optional string. Only salvage a complete,
  // independently parseable top-level object. Never repair a plot or an arc.
  const candidate = withoutEmptyKey ?? raw;
  if (!value && plan.opening && candidate.length <= 20000) {
    const cut = candidate.match(/,\s*"after"\s*:\s*"(?:[^"\\]|\\.)*$/u);
    if (cut?.index)
      value = parseObject(
        candidate
          .slice(0, cut.index)
          .trim()
          .replace(/^```(?:json)?\s*/iu, "") + "}"
      );
  }
  const result = validateLineup(value && { ...value, sample: undefined }, plan);
  if ("error" in result) return result;
  const sample = readSample(plan, result, value?.after);
  return sample ? { ...result, sample } : result;
}
// A bounded checkpoint or a locally merged book is not a single model reply.
// Keep the raw response limit and validate the entire structured story here.
export function validateLineup(
  input: unknown,
  plan: Lineup
): LineupStory | { error: "invalid" | "genreIssue" | "orderIssue" | "copied" } {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return { error: "invalid" };
  const value = input as Record<string, unknown>;
  if (
    !value ||
    !text(value.title, openingLimits.title) ||
    !text(value.synopsis, openingLimits.synopsis) ||
    !text(value.hook, openingLimits.hook) ||
    !text(value.next, 300) ||
    !Array.isArray(value.units)
  )
    return { error: "invalid" };
  if (value.genre !== entriesFor(plan.book)[0]!.genre)
    return { error: "genreIssue" };
  if (!plan.units.length || value.units.length !== plan.units.length)
    return { error: "orderIssue" };
  const units: LineupStory["units"] = [];
  for (const [index, row] of value.units.entries()) {
    const u = row as Record<string, unknown> | null;
    const n = index + 1;
    if (!u || u.n !== n) return { error: "orderIssue" };
    if (
      !text(u.setup, arcLimits.setup) ||
      !text(u.scene, arcLimits.scene) ||
      !text(u.payoff, arcLimits.payoff)
    )
      return { error: "invalid" };
    units.push({ n, setup: u.setup, scene: u.scene, payoff: u.payoff });
  }
  const { title, synopsis, hook, next } = value;
  const landings = value.landings
    ? readLandings(value.landings, plan, units)
    : [];
  const person = openingPerson(plan, { units }, value.returning);
  const story = {
    ...(person ? { returning: person.who } : {}),
    ...(landings.length ? { landings } : {}),
    title,
    synopsis,
    hook,
    next,
    units,
    anchors: readAnchors(value.anchors, plan, units)
  };
  if (copied(plan, story)) return { error: "copied" };
  const sample = restoreSample(plan, story, value.sample);
  return sample ? { ...story, sample } : story;
}

type LineupIssue = {
  key:
    | "lockIssue"
    | "leadIssue"
    | "unitIssue"
    | "setupIssue"
    | "sameIssue"
    | "actionIssue"
    | "fieldIssue"
    | "copied";
  params: Record<string, string | number>;
  arc?: number;
};
function beyondTerms(terms: string[], part: string) {
  return normalize(terms.reduce((s, t) => s.replaceAll(t, ""), part));
}
// This is a link into the current new-book plan, not a semantic verdict.
// Preserve old drafts with a premise only in setup; offer a local repair.
export function openingChoices(plan: Lineup, story: LineupStory) {
  if (!plan.opening) return [];
  const keep = keptTerms(plan);
  const terms = [...keep].sort((a, b) => b.length - a.length);
  const groups = new Map<
    string,
    {
      terms: string[];
      unit: LineupStory["units"][number];
      check: boolean;
      missing: boolean;
      device?: OpeningDevice;
    }
  >();
  const placed = new Set<string>();
  for (const [index, u] of plan.units.entries()) {
    const device = openingDevice(plan.book, u.device);
    if (!device) continue;
    const unit = story.units[index]!;
    const check = !deviceAction(unit.scene, device.terms);
    groups.set(device.key, {
      unit,
      device,
      terms: device.terms,
      check,
      missing: false
    });
    device.terms.forEach((t) => placed.add(t));
  }
  for (const term of keep) {
    if (placed.has(term)) continue;
    const action = story.units.find(
      (u) =>
        literalInContext(u.scene, term) &&
        beyondTerms(terms, u.scene).length >= 6
    );
    const mention = story.units.find((u) =>
      [u.setup, u.scene, u.payoff].some((s) => s.includes(term))
    );
    const unit = action ?? mention ?? story.units[0]!;
    // One choice can put multiple requirements into play. Show it once and
    // preserve every term in that same action when requesting a repair.
    const key = `${unit.n}:${!action}:${!mention}`;
    const group = groups.get(key);
    if (group) group.terms.push(term);
    else
      groups.set(key, {
        terms: [term],
        unit,
        check: !action,
        missing: !mention
      });
  }
  return [...groups.values()];
}

// A premise may be a one-off event. Check its footprints in the actual story,
// not in marketing copy, source labels, the plan, or an explanation by the model.
export function reviewLineup(plan: Lineup, story: LineupStory) {
  const keep = keptTerms(plan);
  const terms = [...keep].sort((a, b) => b.length - a.length);
  const passages = story.units.map((u) => ({
    n: u.n,
    parts: [u.setup, u.scene, u.payoff].filter((part) =>
      beyondTerms(terms, part)
    )
  }));
  const coverage = keep.map((term) => ({
    term,
    arcs: passages
      .filter((p) => p.parts.some((part) => part.includes(term)))
      .map((p) => p.n)
  }));
  const issues: LineupIssue[] = [];
  const settings = locateSettings(plan, story);
  for (const s of settings)
    if (!s.n) issues.push({ key: "lockIssue", params: { terms: s.value } });
  const missing = coverage.filter((c) => !c.arcs.length).map((c) => c.term);
  if (missing.length)
    issues.push({ key: "leadIssue", params: { terms: missing.join("、") } });
  const seen = actionIndex();
  const steps = outline(plan);
  for (const row of steps) {
    const { n } = row,
      { setup, scene, payoff } = story.units[n - 1]!;
    if (
      !text(setup, arcLimits.setup) ||
      !text(scene, arcLimits.scene) ||
      !text(payoff, arcLimits.payoff)
    ) {
      issues.push({ key: "fieldIssue", params: { n }, arc: n });
      continue;
    }
    const absent = row.device
      ? deviceAction(scene, row.keep)
        ? []
        : row.keep
      : row.keep.filter((term) => !scene.includes(term));
    if (absent.length)
      issues.push({
        key: "unitIssue",
        params: { n, terms: absent.join("、") },
        arc: n
      });
    const absentNeeds = row.unmet.filter((need) => !setup.includes(need));
    if (absentNeeds.length)
      issues.push({
        key: "setupIssue",
        params: { n, need: absentNeeds.join(" ＋ ") },
        arc: n
      });
    const action = beyondTerms(
      [...keep, ...row.keep].sort((a, b) => b.length - a.length),
      scene
    );
    if (action.length < 6)
      issues.push({ key: "actionIssue", params: { n }, arc: n });
    else if (seen(action))
      issues.push({ key: "sameIssue", params: { n }, arc: n });
  }
  // Edits are local, but they must meet the same source protection as a fresh reply.
  if (copied(plan, story)) issues.push({ key: "copied", params: {} });
  return { story, coverage, settings, issues, steps };
}
