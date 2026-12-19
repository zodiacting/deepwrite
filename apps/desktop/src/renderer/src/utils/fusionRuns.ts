import {
  episodeFor,
  episodeMove,
  episodeAt,
  episodesForBook
} from "./fusionEpisodes";
import { pairFor, pairMove, samePair, type Move } from "./fusionPairs";
import { sourceRoute, type Episode } from "./fusionCases";
import {
  entriesFor,
  maxUnits,
  insetFor,
  moveUnit,
  startLineup,
  pathFor,
  type Lineup,
  type Unit
} from "./fusionLineup";
import { playbooks, type PairedPlay } from "./fusionPlaybooks";

/** A source map, not a new list of hard prerequisites. These coordinates
 * never follow reordered neighbours or move into an outgoing prompt. */
function buildRoute(book: string) {
  const route = sourceRoute(book);
  if (!route) return [];
  const rows = entriesFor(book),
    byChapter = new Map<number, string>();
  for (const c of rows) byChapter.set(c.origin!.chapterIndex, c.chapter);
  const reviewed = rows
    .filter((c) => !c.origin?.automatic)
    .sort((a, b) => a.origin!.chapterIndex - b.origin!.chapterIndex);
  const milestones = reviewed.filter((c) => !pathFor(c)?.extra);
  const details = (n: number) => byChapter.get(n) ?? "";
  const short = (n: number) => details(n).split(" ")[0] ?? "";
  return route.runs.map(({ from, to, hints }) => {
    const target =
      milestones.find((c) => c.origin!.chapterIndex >= to) ??
      milestones.at(-1)!;
    const slot = target.origin!.chapterIndex;
    const scenes = reviewed.filter(
      (c) => c.origin!.chapterIndex >= from && c.origin!.chapterIndex <= to
    );
    const trace = route.traces.find((t) => t.target === to);
    const earlier = pathFor(target)?.uses ?? [];
    const links =
      to === slot && earlier.length
        ? [
            ...reviewed.filter((c) => earlier.includes(c.origin!.chapterIndex)),
            target
          ].map((c) => ({ chapter: c.chapter, event: c.event, quote: c.quote }))
        : undefined;
    return {
      from,
      to,
      slot,
      range: from === to ? short(from) : `${short(from)}–${short(to)}`,
      label: playbooks[book]?.gains[slot] ?? "",
      links,
      technique: trace?.label,
      extra: trace?.extra,
      minChapters: trace?.minChapters,
      anchor: trace?.steps.at(-1)?.n,
      steps:
        trace?.steps.map((c) => ({ ...c, chapter: details(c.n) })) ?? links,
      move: trace?.move,
      scenes: scenes.map((c) => ({
        chapter: c.chapter,
        event: c.event,
        quote: c.quote,
        move: c.focus
      })),
      hints: hints.map((h) => ({ ...h, chapter: details(h.n) })),
      // A coda is useful context, never automatically a requirement for the last gain.
      coda: to > slot
    };
  });
}
export function targetFor(plan: Lineup, slot: number) {
  return plan.units.findIndex((u) => u.slot === slot);
}

const routes = new Map<string, ReturnType<typeof buildRoute>>();
export function routeFor(book: string) {
  if (!entriesFor(book).length) return [];
  if (!routes.has(book)) routes.set(book, buildRoute(book));
  return routes.get(book)!;
}
// One local locator for the editor, not a second imported plot. The author
// can move or remove this independent arc without rewriting a growth slot.
export function appendedAt(plan: Lineup, book: string, to: number) {
  return plan.units.findIndex(
    (u) =>
      u.onlyMove &&
      !u.bridge?.pair &&
      !u.bridge?.episode &&
      u.bridge?.book === book &&
      u.bridge.to === to
  );
}
export function appendBridge(plan: Lineup, book: string, to: number) {
  if (
    !plan.units.length ||
    plan.units.length >= maxUnits ||
    appendedAt(plan, book, to) >= 0
  )
    return;
  const row = routeFor(book).find((r) => r.to === to);
  if (!row?.move || row.anchor === undefined) return;
  return append(plan, { book, to, move: row.move }, row.anchor);
}
type Inset = NonNullable<ReturnType<typeof insetFor>>;
export function insertInset(plan: Lineup, preview: Inset) {
  const pick = insetFor(plan, preview.episode.to);
  if (
    !pick ||
    pick.placed ||
    pick.at !== preview.at ||
    pick.left !== preview.left ||
    pick.right !== preview.right ||
    pick.episode.to !== preview.episode.to ||
    pick.idea !== preview.idea
  )
    return;
  // Validate the whole move before changing the reactive board, even briefly.
  const copy = { ...plan, units: plan.units.slice() };
  const id = placeEpisode(copy, plan.book, pick.episode.to);
  if (!id || !moveUnit(copy, id, pick.at)) return;
  const added = copy.units[pick.at]!;
  added.mode = pick.left.mode;
  if (!insetFor(copy, pick.episode.to)?.placed) return;
  plan.units.splice(pick.at, 0, added);
  const unit = plan.units[pick.at]!;
  return {
    unit,
    to: pick.episode.to,
    bridge: unit.bridge,
    mode: unit.mode,
    left: pick.left,
    right: pick.right
  };
}
type Receipt = ReturnType<typeof insertInset>;
export function canUndoInset(plan: Lineup, receipt: Receipt) {
  if (!receipt || plan.volumes?.length) return false;
  const pick = insetFor(plan, receipt.to);
  return (
    !!pick?.placed &&
    pick.left === receipt.left &&
    pick.right === receipt.right &&
    plan.units[pick.at] === receipt.unit &&
    receipt.unit.bridge === receipt.bridge &&
    receipt.unit.mode === receipt.mode
  );
}
export function undoInset(plan: Lineup, receipt: Receipt) {
  if (!receipt || !canUndoInset(plan, receipt)) return false;
  plan.units.splice(plan.units.indexOf(receipt.unit), 1);
  return true;
}
export function placeEpisode(
  plan: Lineup,
  book: string,
  to: number,
  at?: number
) {
  const e = episodesForBook(book).find((r) => r.to === to);
  if (!e || !plan.units.length || episodeAt(plan, book, to) >= 0) return;
  const bridge = episodeMove(book, e);
  if (at === undefined) return append(plan, bridge, to);
  const slot = plan.units[at];
  if (!slot || slot.onlyMove || slot.bridge) return;
  slot.bridge = bridge;
  return slot.id;
}
function append(plan: Lineup, bridge: Move, anchor: number) {
  if (plan.units.length >= maxUnits) return;
  const entry = entriesFor(bridge.book).find(
    (c) => c.origin!.chapterIndex === anchor
  );
  if (!entry) return;
  const id = nextId(plan);
  plan.units.push(standalone(plan, id, entry, bridge));
  return id;
}
export function nextId(plan: Lineup) {
  return Math.max(maxUnits, ...plan.units.map((u) => u.id)) + 1;
}
export function standalone(
  plan: Lineup,
  id: number,
  entry: Unit["entry"],
  bridge: Move
): Unit {
  return {
    id,
    entry,
    onlyMove: true,
    bridge,
    mode: plan.units.at(-1)!.mode,
    variation: 0,
    keep: "",
    note: "",
    need: "",
    gain: ""
  };
}
export function pairSource(b: Move) {
  const row = pairFor(b);
  if (!row) return;
  const n = b.pair?.part === 1 ? row[0] : row[1];
  return entriesFor(b.book).find(
    (c) => !c.origin?.automatic && c.origin?.chapterIndex === n
  );
}
// A pair can also be applied to two existing arcs without replacing a single
// growth slot. Resolve the authoritative pair from the edition, not UI text.
export function placePair(
  plan: Lineup,
  book: string,
  choice: PairedPlay,
  at?: [number, number]
) {
  const row = playbooks[book]?.pairs?.find(
    (r) => r[0] === choice[0] && r[1] === choice[1]
  );
  if (!row || !plan.units.length) return;
  const a = pairMove(book, row, 1),
    z = pairMove(book, row, 2);
  if (plan.units.some((u) => samePair(u.bridge, a))) return;
  const first = pairSource(a),
    last = pairSource(z);
  if (!first || !last) return;
  if (at) {
    const [i, j] = at;
    const start = plan.units[i],
      end = plan.units[j];
    if (
      !(i < j) ||
      !start ||
      !end ||
      start.bridge ||
      end.bridge ||
      start.onlyMove ||
      end.onlyMove
    )
      return;
    start.bridge = a;
    end.bridge = z;
    return start.id;
  }
  if (plan.units.length + 2 > maxUnits) return;
  const id = nextId(plan);
  plan.units.push(
    standalone(plan, id, first, a),
    standalone(plan, id + 1, last, z)
  );
  return id;
}
export function bridgeLabel(b: NonNullable<Unit["bridge"]>) {
  const e = episodeFor(b);
  if (e) {
    if (b.weave)
      return `《${entriesFor(b.book)[0]!.title}》${e.steps[b.weave - 1]!.chapter.split(" ")[0]}`;
    const labels = e.steps.map((s) => s.chapter.split(" ")[0]);
    const span = e.thread
      ? labels.join(" · ")
      : `${labels[0]}–${labels.at(-1)}`;
    return `《${entriesFor(b.book)[0]!.title}》${span}`;
  }
  const entry = pairSource(b);
  if (entry) return `《${entry.title}》${entry.chapter.split(" ")[0]}`;
  const r = routeFor(b.book).find((r) => r.to === b.to);
  const range =
    r?.move === b.move && r.steps?.length
      ? [r.steps[0]!.chapter, r.steps.at(-1)!.chapter]
          .map((t) => t.split(" ")[0])
          .join("–")
      : r?.range;
  return `《${entriesFor(b.book)[0]!.title}》${range}`;
}
export function runMoves(row: ReturnType<typeof routeFor>[number]) {
  return [
    ...new Set(
      [
        row.move,
        ...row.scenes.map((s) => s.move),
        ...row.hints.map((h) => h.move)
      ].filter((m): m is string => !!m)
    )
  ];
}

// Only the classic-scene mode can draw an additional reviewed technique.
// B follows the growth links alone. Never promote automatic keyword matches,
// or override an author's changes with an inferred move.
export function chapterBridge(plan: Lineup, arc: number) {
  const u = plan.units[arc - 1]!;
  if (u.bridge) return u.bridge;
  if (
    u.mode !== "C" ||
    !u.slot ||
    u.variation ||
    u.note.trim() ||
    u.keep.trim() ||
    plan.direction.trim() ||
    plan.keep.trim() ||
    plan.settings.some((s) => s.locked)
  )
    return;
  const original = startLineup(plan.book);
  if (
    plan.loop !== original.loop ||
    plan.reward !== original.reward ||
    original.units.length > plan.units.length ||
    plan.units.slice(original.units.length).some((v) => !v.onlyMove) ||
    plan.units.slice(0, original.units.length).some((v, i) => {
      const expected = original.units[i]!;
      return (
        v.mode === "A" ||
        v.slot !== expected.slot ||
        v.entry.id !== expected.entry.id ||
        v.gain !== expected.gain ||
        v.need !== expected.need
      );
    })
  )
    return;
  const row = routeFor(plan.book).find(
    (r) => r.to === u.slot && !r.extra && r.move
  );
  if (row?.move) return { book: plan.book, to: row.to, move: row.move };
}

export function episodePace(episode: Episode) {
  return { rounds: episode.steps.length, count: 3 };
}
/** Draw pacing, not events, from the gap before this milestone. Do not
 * resurrect removed sources or treat a reordered span as a chronological gap. */
export function chapterPace(plan: Lineup, arc: number) {
  const current = plan.units[arc - 1]!;
  const episode = episodeFor(current.bridge);
  if (episode && !current.bridge?.weave) return episodePace(episode);
  const single = {
    rounds: 1,
    count: current.entry.workId !== plan.book ? 5 : 3
  };
  const n = current.slot;
  if (
    !n ||
    current.mode === "A" ||
    current.entry.workId !== plan.book ||
    current.entry.origin?.chapterIndex !== n ||
    pathFor(current.entry)?.extra
  )
    return single;
  const prior = plan.units[arc - 2];
  if (prior?.slot !== undefined && prior.slot >= n) return single;
  const runs = routeFor(plan.book).filter((r) => r.slot === n && !r.coda);
  const length = runs.reduce((s, r) => s + r.to - r.from + 1, 0);
  // Keep the old per-request size. The source span is an upper bound, not
  // a supply of new events. A growth arc has a choice, a change in leverage
  // and a payoff. Allow a separate setup for a prerequisite or a selected play.
  const span = Math.max(1, Math.ceil(runs.length / 2));
  const choices =
    3 + Number(!!current.need.trim()) + Number(current.mode === "C");
  return {
    rounds: plan.rhythm ? Math.min(span, choices) : span,
    count: Math.min(
      8,
      Math.max(
        3,
        Math.ceil(Math.sqrt(length / span)),
        // Quoting one more scene must not invalidate an existing chapter file.
        runs.at(-1)?.links?.length ?? 0,
        runs.at(-1)?.minChapters ?? 0
      )
    )
  };
}

export function batchPace(plan: Lineup, n: number, links: number) {
  const { rounds, count } = chapterPace(plan, n);
  return { rounds, count: Math.min(8, Math.max(count, links + 3)) };
}
