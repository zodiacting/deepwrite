import { editions, entriesFor, type Lineup } from "./fusionLineup";
import { companionLinks } from "./fusionCompanions";
import {
  clearWeave,
  episodeAt,
  episodesForBook,
  placeWeave,
  spreadArcs,
  weaveAt
} from "./fusionEpisodes";
import { placeEpisode } from "./fusionRuns";

// The picker borrows only from the lead genre. The larger manual catalog can
// still manage deliberate cross-genre selections. Never require a name or role.
export function relationshipsFor(plan: Lineup) {
  const genre = entriesFor(plan.book)[0]?.genre;
  return editions
    .filter((b) => b.genre === genre)
    .flatMap(({ workId: book, title }) => {
      const e = episodesForBook(book).find((e) => e.people && e.thread);
      return e
        ? [{ book, title, e, used: episodeAt(plan, book, e.to) >= 0 }]
        : [];
    })
    .sort(
      (a, b) => Number(b.book === plan.book) - Number(a.book === plan.book)
    );
}

// A third thread occupying an empty card between a pair of connected beats
// would silently steal the relay. Protect precisely those intervals. If there
// are fewer than three safe slots, offer one *explicit* single-arc placement.
function reserved(plan: Lineup) {
  const slots = new Set<number>();
  for (const target of companionLinks(plan).keys()) {
    const from = weaveAt(plan.units, target - 1)?.relay;
    if (from) for (let n = from + 1; n < target; n++) slots.add(n);
  }
  return slots;
}
export function relationshipLayout(plan: Lineup, book: string) {
  const pick = relationshipsFor(plan).find((x) => x.book === book);
  if (!pick || plan.volumes?.length) return;
  const index = episodeAt(plan, book, pick.e.to);
  const occupied = plan.units[index];
  if (occupied)
    return {
      e: pick.e,
      arcs: weaveAt(plan.units, index)?.arcs ?? [index + 1],
      occupied
    };
  const arcs = spreadArcs(plan, pick.e.steps.length, reserved(plan));
  if (!arcs.length) {
    const free = plan.units.flatMap((u, i) =>
      u.onlyMove || u.bridge ? [] : [i + 1]
    );
    const one = free[Math.floor(free.length / 2)];
    if (one) arcs.push(one);
  }
  return { e: pick.e, arcs, occupied };
}
export function addRelationship(
  plan: Lineup,
  book: string,
  preview: readonly number[]
) {
  const view = relationshipLayout(plan, book);
  if (
    !view ||
    view.occupied ||
    !view.arcs.length ||
    view.arcs.length !== preview.length ||
    view.arcs.some((a, i) => a !== preview[i])
  )
    return;
  return view.arcs.length === 1
    ? placeEpisode(plan, book, view.e.to, view.arcs[0]! - 1)
    : placeWeave(plan, book, view.e.to, reserved(plan));
}
export function removeRelationship(plan: Lineup, book: string) {
  const slot = relationshipLayout(plan, book)?.occupied;
  if (!slot?.bridge || slot.onlyMove) return;
  if (slot.bridge.weave) clearWeave(plan, slot.bridge);
  else delete slot.bridge;
}
