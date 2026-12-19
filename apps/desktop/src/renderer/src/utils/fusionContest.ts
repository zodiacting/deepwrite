import { normalize } from "./fusionChain";
import { shuffleReading } from "./fusionEvaluation";
import { keptTerms, steps } from "./fusionSerial";
import {
  copiesEvidence,
  parseObject,
  readPitch,
  type Highlight
} from "./smartFusion";

export const paths = ["contrast", "desire", "mutation"] as const;
export type Path = (typeof paths)[number];
export type Route = {
  path: Path;
  premise: string;
  first: string;
  next: string;
  later: string;
  moves: string[];
};
const criteria = ["click", "stay", "series"] as const;
export type Vote = {
  criterion: (typeof criteria)[number];
  path: Path;
  quote: string;
  why: string;
};
export type Decision = {
  votes: Vote[];
  risks: Record<Path, string>;
  winner: Path;
  split: boolean;
};
function short(value: unknown, limit = 240): value is string {
  return (
    typeof value === "string" &&
    [...value].length <= limit &&
    [...normalize(value)].length >= 4
  );
}

// Detect surface rewrites, not semantic equivalence. Never penalize shared keep terms.
function pairs(s: string) {
  const chars = [...s];
  return new Set(chars.slice(1).map((char, i) => chars[i]! + char));
}
function similar(overlap: number, total: number) {
  return overlap > 0 && 2 * overlap >= 0.8 * total;
}
export function nearCopy(left: string, right: string) {
  if (left === right) return true;
  const a = pairs(left),
    b = pairs(right);
  return similar([...a].filter((k) => b.has(k)).length, a.size + b.size);
}
// The same Dice threshold for a serial, without recomputing all earlier pairs
// for each new chapter. This index belongs to one validation pass only.
export function actionIndex() {
  const exact = new Set<string>(),
    lengths: number[] = [],
    hits = new Map<string, number[]>();
  return (text: string) => {
    if (exact.has(text)) return true;
    const keys = pairs(text),
      counts = new Map<number, number>();
    for (const key of keys)
      for (const i of hits.get(key) ?? []) {
        const n = (counts.get(i) ?? 0) + 1;
        if (similar(n, keys.size + lengths[i]!)) return true;
        counts.set(i, n);
      }
    for (const key of keys) {
      const ids = hits.get(key) ?? [];
      ids.push(lengths.length);
      hits.set(key, ids);
    }
    exact.add(text);
    lengths.push(keys.size);
    return false;
  };
}
export function readRoutes(raw: string, rows: Highlight[]) {
  const data = parseObject(raw);
  if (!data) return;
  if ("question" in data && Object.keys(data).length === 1) {
    const question = readPitch(raw, rows);
    if (typeof question === "string") return { question };
    return;
  }
  if (!Array.isArray(data.routes) || data.routes.length !== paths.length)
    return;
  const terms = rows.map(keptTerms);
  const words = terms.flat().sort((a, b) => b.length - a.length);
  const strip = (s: string) =>
    normalize(words.reduce((t, term) => t.replaceAll(term, ""), s));
  const routes: Route[] = [];
  for (const value of data.routes) {
    const { path, premise, first, next, later, moves } = value ?? {};
    if (
      !paths.includes(path) ||
      routes.some((r) => r.path === path) ||
      ![premise, first, next, later].every((v) => short(v))
    )
      return;
    if (!Array.isArray(moves) || moves.length !== rows.length)
      return { issue: "routeMissing", path: path as Path } as const;
    const missing = terms.findIndex((group, i) => {
      const move = moves[i];
      return (
        !short(move) ||
        strip(move).length < 2 ||
        !group.every((t) => move.includes(t)) ||
        (group.length > 0 &&
          !group.some((t) =>
            [first, next, later].some((beat) => beat.includes(t))
          ))
      );
    });
    if (missing >= 0)
      return {
        issue: "routeItem",
        path: path as Path,
        item: missing + 1
      } as const;
    if (new Set(moves.map(normalize)).size !== rows.length)
      return { issue: "routeMissing", path: path as Path } as const;
    const route: Route = { path, premise, first, next, later, moves };
    if (
      copiesEvidence(rows, [premise, first, next, later, ...moves].join("\n"))
    )
      return;
    const scenes = steps.map((k) => strip(route[k]));
    if (
      scenes.some((s) => s.length < 2) ||
      new Set(scenes).size !== steps.length ||
      routes.some(
        (r) =>
          nearCopy(strip(r.premise), strip(premise)) ||
          scenes.filter((s) => steps.some((k) => nearCopy(s, strip(r[k]))))
            .length >= 2
      )
    )
      return { issue: "routeRepeat" } as const;
    routes.push(route);
  }
  return { routes };
}

// Assign fresh anonymous ids. Preserve this exact mapping through adjudication.
export function shuffled(routes: Route[], random = Math.random) {
  const rest = routes.slice();
  const [first] = rest.splice(Math.floor(random() * 3), 1);
  return [first!, ...shuffleReading(rest[0]!, rest[1]!, random)];
}

export function readDecision(raw: string, order: Route[], rows: Highlight[]) {
  const data = parseObject(raw);
  if (!data || order.length !== 3) return;
  const { votes, risks } = data;
  if (
    !votes ||
    typeof votes !== "object" ||
    Array.isArray(votes) ||
    !Array.isArray(risks) ||
    risks.length !== order.length ||
    !risks.every((r) => short(r)) ||
    new Set(risks.map(normalize)).size !== 3
  )
    return;
  const result: Vote[] = [];
  for (const [i, criterion] of criteria.entries()) {
    const { pick, quote, why } =
      (votes as Record<string, Partial<Vote> & { pick?: number }>)[criterion] ??
      {};
    const candidate =
      typeof pick === "number" && Number.isInteger(pick)
        ? order[pick - 1]
        : undefined;
    if (
      !candidate ||
      !short(quote, 80) ||
      !candidate[steps[i]!].includes(quote) ||
      !short(why) ||
      normalize(why) === normalize(quote) ||
      result.some((v) => normalize(v.why) === normalize(why))
    )
      return;
    result.push({ criterion, path: candidate.path, quote, why });
  }
  if (
    copiesEvidence(
      rows,
      [...risks, ...result.flatMap((v) => [v.quote, v.why])].join("\n")
    )
  )
    return;
  const majority = order.find(
    (r) => result.filter((v) => v.path === r.path).length >= 2
  );
  const winner = majority?.path ?? result[2]!.path;
  if (data.winner !== order.findIndex((r) => r.path === winner) + 1) return;
  const decision: Decision = {
    votes: result,
    winner,
    split: !majority,
    risks: Object.fromEntries(
      order.map((r, i) => [r.path, risks[i]])
    ) as Decision["risks"]
  };
  return { decision, story: JSON.stringify(data.story ?? null) };
}

export function readDevelopment(
  raw: string,
  route: Route,
  rows: Highlight[],
  genre: string
) {
  const story = readPitch(raw, rows);
  if (
    story &&
    typeof story !== "string" &&
    story.genre === genre &&
    steps.every((k) => story[k].includes(route[k]))
  )
    return story;
}
