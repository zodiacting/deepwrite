import { sourceShelf } from "./fusionCases";
import { playbooks, type CompanionIdea } from "./fusionPlaybooks";
import type { Lineup, Unit } from "./fusionLineup";
import {
  episodeAt,
  episodesForBook,
  placeWeave,
  validWeaves,
  weaveAt
} from "./fusionEpisodes";

const genres = new Map(sourceShelf.cases.map((e) => [e.workId, e.genre]));
// These suggestions belong to a particular lead, not to a word or genre.
// A missing edition or either missing source line invalidates the suggestion.
export function companionChoices(book: string) {
  return (playbooks[book]?.companions ?? []).flatMap((idea) => {
    const genre = genres.get(book),
      other = genres.get(idea.book);
    if (
      !genre ||
      !other ||
      book === idea.book ||
      (genre !== other) !== !!idea.crossGenre
    )
      return [];
    const find = (id: string, to: number) =>
      episodesForBook(id).find((e) => e.to === to && e.focus && e.thread);
    const lead = find(book, idea.lead),
      guest = find(idea.book, idea.to);
    return lead && guest ? [{ idea, lead, guest }] : [];
  });
}

// The first lead beat must feed the first guest beat. In the other direction
// the actual last guest beat must feed the last lead beat. A third intervening
// thread, a single-arc treatment or an edit can invalidate either connection.
function route(plan: Lineup, idea: CompanionIdea) {
  const a = weaveAt(plan.units, episodeAt(plan, plan.book, idea.lead));
  const b = weaveAt(plan.units, episodeAt(plan, idea.book, idea.to));
  if (!a || !b || b.relay !== a.arcs[0]) return;
  const end = a.arcs.at(-1)!;
  if (weaveAt(plan.units, end - 1)?.relay !== b.arcs.at(-1)) return;
  const target = a.arcs[1]!;
  const via = b.arcs[idea.via - 1];
  const middle =
    via && weaveAt(plan.units, target - 1)?.relay === via
      ? { from: via, to: target }
      : undefined;
  return { lead: a.arcs, guest: b.arcs, middle };
}

// Derive the advice from the current route, even for a hand-placed pair.
// Do not store facts, source IDs, excerpts or a second set of arc numbers.
export function companionLinks(plan: Lineup) {
  const links = new Map<number, string>();
  if (!plan.units.some((u) => u.bridge?.weave && u.bridge.book === plan.book))
    return links;
  for (const { idea } of companionChoices(plan.book)) {
    const arcs = route(plan, idea);
    if (!arcs) continue;
    links.set(arcs.guest[0]!, idea.first);
    if (arcs.middle) links.set(arcs.middle.to, idea.middle);
    links.set(arcs.lead.at(-1)!, idea.last);
  }
  return links;
}

// Dry-run BOTH placements against a copy before committing either one.
// The existing spread algorithm only writes top-level bridge properties.
export function previewCompanion(plan: Lineup, book: string) {
  if (plan.volumes?.length) return;
  const choice = companionChoices(plan.book).find((x) => x.idea.book === book);
  if (!choice) return;
  const copy = { ...plan, units: plan.units.map((u) => ({ ...u })) };
  const leadPresent = episodeAt(plan, plan.book, choice.lead.to) >= 0;
  const guestPresent = episodeAt(plan, book, choice.guest.to) >= 0;
  if (!leadPresent) placeWeave(copy, plan.book, choice.lead.to);
  if (!guestPresent) {
    // If the author already moved either end inward, schedule the guest
    // INSIDE those bounds. Free space outside is not a valid handoff.
    const lead = weaveAt(
      copy.units,
      episodeAt(copy, plan.book, choice.lead.to)
    );
    if (!lead) return;
    const units = copy.units.slice(lead.arcs[0]!, lead.arcs.at(-1)! - 1);
    placeWeave({ ...copy, units }, book, choice.guest.to);
  }
  const arcs = route(copy, choice.idea);
  if (!arcs || !validWeaves(copy.units)) return;
  const changes = copy.units.flatMap((u, index) =>
    !plan.units[index]!.bridge && u.bridge?.weave
      ? [{ index, bridge: u.bridge }]
      : []
  );
  return { ...arcs, changes, leadPresent, guestPresent };
}

export type Placement = { unit: Unit; bridge: NonNullable<Unit["bridge"]> }[];
export function useCompanion(
  plan: Lineup,
  book: string
): Placement | undefined {
  const preview = previewCompanion(plan, book);
  if (!preview?.changes.length) return;
  return preview.changes.map(({ index, bridge }) => {
    const unit = plan.units[index]!;
    unit.bridge = bridge;
    // Keep the actual (possibly reactive) identity. Never undo another edit
    // that happens to use the same source and chapter later.
    return { unit, bridge: unit.bridge };
  });
}
export function canUndoCompanion(plan: Lineup, added: Placement) {
  return (
    !plan.volumes?.length &&
    !!added.length &&
    added.every(
      ({ unit, bridge }) => plan.units.includes(unit) && unit.bridge === bridge
    )
  );
}
export function undoCompanion(plan: Lineup, added: Placement) {
  if (!canUndoCompanion(plan, added)) return false;
  for (const { unit } of added) delete unit.bridge;
  return true;
}
