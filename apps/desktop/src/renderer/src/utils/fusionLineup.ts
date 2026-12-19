import type { FusionCase } from "@maomaoxiezuo/contracts/renderer";
import {
  caseHighlight,
  sceneWitness,
  pickedEpisode,
  sourceShelf,
  sourceRoute,
  shelfFocus,
  suggestedTerm
} from "./fusionCases";
import { playbooks, staging, scenes } from "./fusionPlaybooks";
import { deviceChoices } from "./fusionOpeningDevices";
import { openingRoutes } from "./fusionOpeningRoutes";
import { createSettings, type Setting } from "./fusionInheritance";
import { keptTerms } from "./fusionSerial";
import { companionLinks } from "./fusionCompanions";
import {
  episodeFor,
  episodeMove,
  episodesForBook,
  validWeaves,
  weaveAt
} from "./fusionEpisodes";
import { echoAt, pairFor, validPairs, type Move } from "./fusionPairs";
import type { Highlight } from "./smartFusion";

export const parts = ["early", "middle", "late"] as const;
export type BookPart = (typeof parts)[number];
export const modes = ["A", "B", "C"] as const;
export type Mode = (typeof modes)[number];
export const maxUnits = 16;
export type Unit = {
  id: number;
  entry: FusionCase;
  mode: Mode;
  variation: number;
  keep: string;
  note: string;
  // Explicit author choice, separate from both the source evidence and free text.
  // For an appended tactic the entry is only the local evidence anchor.
  onlyMove?: true;
  bridge?: Move;
  // A swap keeps the original growth slot; a repeat never earns it twice.
  slot?: number;
  // Stable main-book reference when the author borrows another way to win.
  leadSegment?: number;
  // Explicitly borrowed premise. Never inferred from a tactic or editable note.
  device?: string;
  need: string;
  gain: string;
};
// Only generated versions have continuation volumes. The editable first board
// stays independent even when the selected result has a much longer outline.
export type Volume = { from: number; recall: number; hook: string };
export const volumeLimit = 25;
export type Lineup = {
  // Omitted by older files: their chapter budgets and thread cues stay put.
  rhythm?: "choices";
  // New-book workflow; source evidence stays inside the first 100 chapters.
  opening?: true;
  volumes?: Volume[];
  book: string;
  keep: string;
  loop: string;
  reward: string;
  settings: Setting[];
  direction: string;
  units: Unit[];
};
export function firstBoard(p: Lineup): Lineup {
  if (!p.volumes?.length) return p;
  const { volumes, ...root } = p;
  return { ...root, units: p.units.slice(0, volumes[0]!.from - 1) };
}
export function volumeAt(p: Lineup, n: number) {
  return p.volumes?.filter((v) => v.from <= n).at(-1);
}
const grouped = new Map<string, FusionCase[]>();
for (const row of sourceShelf.cases) {
  if (!grouped.has(row.workId)) grouped.set(row.workId, []);
  grouped.get(row.workId)!.push(row);
}
export const editions = [...grouped.values()].map((rows) => rows[0]!);
export const entriesFor = (id: string) => grouped.get(id) ?? [];
export const entryTitle = (c: FusionCase) =>
  c.origin!.automatic ? c.event : (c.origin!.keep ?? c.origin!.kind);
const chapter = (c: FusionCase) => c.origin!.chapterIndex;
export function pathFor(entry: FusionCase) {
  return !entry.origin?.automatic
    ? playbooks[entry.workId]?.path?.[chapter(entry)]
    : undefined;
}
export function relatedScenes(entry: FusionCase) {
  if (!pathFor(entry)) return [];
  return entriesFor(entry.workId)
    .filter(
      (c) =>
        c.id !== entry.id &&
        !!pathFor(c) &&
        c.origin!.kind === entry.origin!.kind
    )
    .sort((a, b) => chapter(a) - chapter(b));
}
export function sourceRange(entry: FusionCase) {
  const span = pathFor(entry)?.span;
  const heading = entry.chapter.split(" ")[0] || entry.chapter;
  if (!span) return heading;
  const labels = span.map(
    (n) =>
      entriesFor(entry.workId)
        .find((c) => chapter(c) === n)
        ?.chapter.split(" ")[0]
  );
  return labels.every(Boolean) ? labels.join("–") : heading;
}
function requirement(book: string, slot?: number) {
  const profile = playbooks[book];
  const source = slot === undefined ? undefined : profile?.path?.[slot];
  return (source?.uses ?? []).map((n) => ({
    slot: n,
    label: profile!.gains[n]!
  }));
}
export const joinNeeds = (labels: string[]) =>
  [...new Set(labels.filter(Boolean))].join(" ＋ ");
function initialNeed(book: string, slot: number) {
  return joinNeeds(requirement(book, slot).map((r) => r.label));
}
function guide(book: string) {
  const entries = entriesFor(book);
  const edited = entries
    .filter((c) => !c.origin?.automatic)
    .sort((a, b) => chapter(a) - chapter(b));
  const points = edited.length
    ? edited
    : ["early", "middle", "late"].flatMap((stage) =>
        entries.filter((c) => c.origin?.stage === stage).slice(0, 1)
      );
  const keep = points.find((c) => c.origin?.premise)?.origin?.premise ?? "";
  const profile = playbooks[book];
  return {
    points,
    keep,
    loop:
      profile?.loop ??
      points
        .map((c) => c.appeal)
        .join(" → ")
        .slice(0, 180),
    gains: points.map(
      (c) => profile?.gains[chapter(c)] ?? c.appeal.slice(0, 50)
    )
  };
}
// Count distinct reviewed sources, not repeated arcs, borrowed scenes or chapter cues.
export function lineupScope(plan: Lineup) {
  const selected = new Set(
    plan.units.filter((u) => !u.onlyMove).map((u) => u.entry.id)
  );
  const entries = entriesFor(plan.book);
  const highlights = entries.filter((c) => !c.origin?.automatic);
  const remaining = highlights.filter((c) => !selected.has(c.id)).length;
  return {
    chapters: entries[0]?.origin?.chapters ?? 0,
    highlights: highlights.length,
    remaining
  };
}
export function suggestedLoop(book: string) {
  return guide(book).loop;
}

// Count chapter headings, not split fragments, printed numbers or thirds of
// the book. Some editions have duplicate headings or spurious scene breaks.
const openings = new Map<
  string,
  { segments: Set<number>; moves: { entry: FusionCase; gain: string }[] }
>();
export function openingFor(book: string) {
  const cached = openings.get(book);
  if (cached) return cached;
  const entries = entriesFor(book);
  const segments = new Set(
    [
      ...new Set(
        entries.filter((c) => /^第\d+章/u.test(c.chapter)).map(chapter)
      )
    ]
      .sort((a, b) => a - b)
      .slice(0, 100)
  );
  const moves = (openingRoutes[book]?.moves ?? []).flatMap(([n, gain]) => {
    if (!segments.has(n)) return [];
    const rows = entries.filter((c) => chapter(c) === n);
    const episode = episodesForBook(book).find(
      (e) =>
        e.steps.some((s) => s.n === n) &&
        e.steps.every((s) => segments.has(s.n))
    );
    const entry =
      rows.find((c) => !c.origin?.automatic) ??
      (episode && sceneWitness(book, episode.to, n)) ??
      rows[0];
    return entry ? [{ entry, gain }] : [];
  });
  const result = { segments, moves };
  openings.set(book, result);
  return result;
}
// Cross-genre borrowing stays tactic-only. Rebuild the choice from the
// local edition; neither a saved file nor a model supplies any source text.
export function openingDevices(lead: string, book: string) {
  const rows = entriesFor(book);
  if (!rows.length || entriesFor(lead)[0]?.genre !== rows[0]!.genre) return [];
  return deviceChoices(book, rows, openingFor(book).segments);
}
export function openingDevice(lead: string, key?: string) {
  if (!key) return;
  return openingDevices(lead, key.split(":")[0]!).find((d) => d.key === key);
}
export function setOpeningDevice(plan: Lineup, u: Unit, key?: string) {
  if (!openingLead(plan, u) || !plan.units.includes(u) || u.onlyMove)
    return false;
  if (key === undefined) {
    delete u.device;
    return true;
  }
  const d = openingDevice(plan.book, key);
  if (
    !d ||
    plan.units.some(
      (x) =>
        x !== u &&
        openingDevice(plan.book, x.device)?.entry.workId === d.entry.workId
    )
  )
    return false;
  u.device = key;
  return true;
}
export function deviceConflict(plan: Lineup) {
  return (
    plan.opening &&
    plan.units.some((u) => {
      const terms = openingDevice(plan.book, u.device)?.terms;
      return (
        terms &&
        ((terms.includes("提前三十年") && plan.keep.includes("迟到三十年")) ||
          (terms.includes("迟到三十年") && plan.keep.includes("提前三十年")))
      );
    })
  );
}
export function openingMove(entry: FusionCase) {
  return openingFor(entry.workId).moves.find((m) => m.entry.id === entry.id);
}
export function openingLead(plan: Lineup, unit: Unit) {
  if (plan.opening && unit.leadSegment !== undefined)
    return openingFor(plan.book).moves.find(
      (m) => chapter(m.entry) === unit.leadSegment
    );
}
// Pairing reuses two ordinary opening borrows. Check BOTH positions against
// the current edition and draft before changing either one. Never substitute
// a late-book thread, an automatic hint, or a different free slot.
function pairSlots(plan: Lineup) {
  const pair = plan.opening && openingRoutes[plan.book]?.pair;
  if (!pair || pair.book === plan.book) return;
  const lead = openingFor(plan.book).moves;
  const guest = openingFor(pair.book).moves;
  const slots = pair.choices.flatMap(([a, b, idea]) => {
    const index = lead.findIndex((m) => chapter(m.entry) === a);
    const main = lead[index];
    const other = guest.find((m) => chapter(m.entry) === b);
    const unit = plan.units[index];
    if (
      !main ||
      !other ||
      !unit ||
      unit.leadSegment !== a ||
      unit.gain !== main.gain ||
      main.entry.origin?.automatic ||
      other.entry.origin?.automatic ||
      unit.need !== (plan.units[index - 1]?.gain.trim() ?? "")
    )
      return [];
    return [{ n: index + 1, main, other, idea, unit }];
  });
  if (slots.length === 2 && slots[1]!.n === slots[0]!.n + 1) return slots;
}
export function openingPair(plan: Lineup) {
  const slots = pairSlots(plan);
  if (!slots) return;
  const active = slots.every(
    ({ unit, other, idea }) =>
      unit.entry.id === other.entry.id && unit.note === idea
  );
  if (
    !active &&
    !slots.every(
      ({ unit, main }) => unit.entry.id === main.entry.id && !unit.note
    )
  )
    return;
  const { main, other } = slots[0]!;
  return {
    slots,
    active,
    title: other.entry.title,
    cross: main.entry.genre !== other.entry.genre
  };
}
// Only untouched editorial notes are disposable. An author's replacement
// survives changing a tactic, moving the scene, and reopening the draft.
function isPairNote(plan: Lineup, u: Unit) {
  const pair = plan.opening && openingRoutes[plan.book]?.pair;
  return (
    !!pair &&
    u.entry.workId === pair.book &&
    pair.choices.some(
      ([a, b, idea]) =>
        u.leadSegment === a && chapter(u.entry) === b && u.note === idea
    )
  );
}
function dropPairNotes(plan: Lineup) {
  for (const u of plan.units) if (isPairNote(plan, u)) u.note = "";
}
export function editOpeningNote(plan: Lineup, u: Unit, value: string) {
  if (!plan.opening || u.note === value || !plan.units.includes(u)) return;
  // A revised first decision need not supply the original prop to the second.
  const slots = pairSlots(plan);
  if (slots && slots[0]!.unit === u && isPairNote(plan, slots[1]!.unit))
    slots[1]!.unit.note = "";
  u.note = value;
}
export function openingSuggestions(plan: Lineup) {
  const slots = pairSlots(plan);
  if (!slots?.every(({ unit, other }) => unit.entry.id === other.entry.id))
    return [];
  return slots
    .filter(({ unit }) => isPairNote(plan, unit))
    .map(({ n, idea }) => ({ n, idea }));
}
export function setOpeningPair(plan: Lineup, apply: boolean) {
  const pair = openingPair(plan);
  if (!pair || pair.active === apply) return false;
  for (const { unit, other, main, idea } of pair.slots) {
    unit.entry = apply ? other.entry : main.entry;
    unit.note = apply ? idea : "";
  }
  return true;
}
export function borrowOpening(plan: Lineup, unit: Unit, entry?: FusionCase) {
  const original = openingLead(plan, unit);
  if (!original || !plan.units.includes(unit)) return;
  if (entry && (entry.workId === plan.book || !openingMove(entry))) return;
  const next = entry ?? original.entry;
  if (unit.entry.id === next.id) return;
  const pair = openingRoutes[plan.book]?.pair;
  if (
    pair &&
    pair.book === unit.entry.workId &&
    pair.choices.some(
      ([a, b]) => unit.leadSegment === a && chapter(unit.entry) === b
    )
  )
    dropPairNotes(plan);
  unit.entry = next;
}
// Edits, swaps and moves affect the next decision immediately. No stale
// prerequisite strings after changing a goal or moving a scene to the start.
export function linkOpening(plan: Lineup) {
  if (!plan.opening) return;
  plan.units.forEach((u, i) => {
    u.need = plan.units[i - 1]?.gain.trim() ?? "";
  });
  if (plan.units.some((u) => isPairNote(plan, u)) && !pairSlots(plan))
    dropPairNotes(plan);
}
export function openingExample(plan: Lineup) {
  const route = openingRoutes[plan.book];
  if (
    !plan.opening ||
    !route ||
    plan.direction.trim() ||
    plan.keep.trim() ||
    plan.settings.some((s) => s.locked)
  )
    return;
  const original = openingFor(plan.book).moves;
  if (
    plan.units.slice(0, 3).length === 3 &&
    plan.units
      .slice(0, 3)
      .every(
        (u, i) =>
          !u.note.trim() &&
          !u.device &&
          !u.keep.trim() &&
          original[i]?.entry.id === u.entry.id &&
          original[i]?.gain === u.gain
      )
  )
    return route.example;
}
export function startLineup(
  book: string,
  selected: Highlight[] = [],
  opening = false
): Lineup {
  const { points, keep, loop, gains } = guide(book);
  const pick = selected.find(
    (r) =>
      r.bundle &&
      !pickedEpisode(r) &&
      r.clip.page.book.key === `case:shelf:${book}`
  );
  const plan: Lineup = {
    book,
    rhythm: "choices",
    // Basket defaults are suggestions, not an instruction to copy their spelling.
    keep: pick && (pick.locked || pick.keep !== keep) ? (pick.keep ?? "") : "",
    settings: createSettings(
      opening ? undefined : playbooks[book]?.suggestions
    ),
    reward: playbooks[book]?.reward ?? "",
    loop,
    direction: "",
    units: points
      .filter((c) => !pathFor(c)?.extra)
      .slice(0, maxUnits)
      .map((entry, i) => ({
        id: i + 1,
        entry,
        mode: "B",
        variation: 0,
        note: "",
        keep: "",
        slot: chapter(entry),
        need: initialNeed(book, chapter(entry)),
        gain: gains[points.indexOf(entry)]!
      }))
  };
  if (opening) {
    plan.opening = true;
    plan.loop = openingRoutes[book]!.loop;
    plan.units = openingFor(book).moves.map(({ entry, gain }, i) => ({
      id: i + 1,
      entry,
      leadSegment: chapter(entry),
      mode: "B",
      variation: 0,
      note: "",
      keep: "",
      need: "",
      gain
    }));
    linkOpening(plan);
  }
  return plan;
}
// A prop or local resource can travel with a card. Never import another book's ladder.
export function addUnit(
  plan: Lineup,
  index: number,
  entry: FusionCase,
  id: number,
  replace = false,
  repeat = false
) {
  const old = plan.units[index];
  if (
    !old ||
    plan.opening ||
    ((replace || repeat) && (old.bridge?.pair || old.bridge?.episode)) ||
    (!replace && plan.units.length >= maxUnits)
  )
    return;
  const match = repeat
    ? old
    : plan.units.find((u) => !u.onlyMove && u.entry.id === entry.id);
  const own = entry.workId === plan.book;
  const { points, gains } = guide(plan.book);
  const i = points.findIndex((c) => c.id === entry.id);
  const slot = replace
    ? old.slot
    : own &&
        !match &&
        i >= 0 &&
        !plan.units.some((u) => u.slot === chapter(entry))
      ? chapter(entry)
      : undefined;
  const next: Unit = {
    ...(slot !== undefined ? { slot } : {}),
    id,
    entry,
    mode: repeat || (replace && !own) ? old.mode : "C",
    variation: match && !replace ? (match.variation % 3) + 1 : 0,
    note: replace ? old.note : "",
    keep:
      repeat || (replace && old.keep.trim())
        ? old.keep
        : !own &&
            !entry.origin?.automatic &&
            entry.genre === entriesFor(plan.book)[0]?.genre &&
            !entry.origin?.premise
          ? suggestedTerm(entry)
          : "",
    need: replace
      ? old.need
      : slot !== undefined
        ? initialNeed(plan.book, slot)
        : old.mode !== "A"
          ? old.gain
          : "",
    gain: replace ? old.gain : slot !== undefined ? gains[i]! : ""
  };
  plan.units.splice(index + (replace ? 0 : 1), Number(replace), next);
  return next;
}
export function moveUnit(plan: Lineup, id: number, to: number) {
  const rows = plan.units,
    index = rows.findIndex((r) => r.id === id);
  if (index < 0 || to < 0 || to >= rows.length || index === to) return;
  const next = rows.slice();
  const [unit] = next.splice(index, 1);
  next.splice(to, 0, unit!);
  if (!validPairs(next) || !validWeaves(next)) return false;
  rows.splice(0, rows.length, ...next);
  linkOpening(plan);
  return true;
}
export function optionsFor(unit: Unit, book: string) {
  const genre = entriesFor(book)[0]!.genre;
  const special =
    !unit.onlyMove && unit.mode === "C" && unit.entry.genre === genre
      ? scenes[entryTitle(unit.entry)]
      : undefined;
  return (
    special ??
    (!unit.onlyMove && unit.mode === "C" && unit.entry.workId === book
      ? playbooks[book]?.threads.map((t) => t.move)
      : undefined) ??
    staging[genre] ?? [
      "当众验明本事，换来旁人引荐。",
      "把选择交给旧对头，让他先承认结果。",
      "把机会让给同伴，换到以后能独立办事的资格。"
    ]
  );
}
// An edited premise takes precedence over the original motif, including its time direction.
function motifFor(plan: Lineup, unit: Unit) {
  const origin = unit.entry.origin!;
  if (unit.onlyMove || unit.entry.workId !== plan.book) return "";
  const premise = entriesFor(plan.book).find((c) => c.origin?.premise)?.origin
    ?.premise;
  if (
    premise &&
    (plan.keep.trim() || plan.settings.some((s) => s.locked)) &&
    premise !== plan.keep &&
    keptTerms({ keep: premise }).some((term) => origin.keep?.includes(term))
  )
    return plan.keep.trim();
  return suggestedTerm(unit.entry);
}
export function unitTitle(plan: Lineup, unit: Unit) {
  const motif = motifFor(plan, unit);
  if (unit.keep.trim()) return unit.keep.trim();
  if (unit.onlyMove && unit.bridge) {
    const b = unit.bridge;
    return (
      (unit.mode !== "A" && unit.gain.trim()) ||
      episodeFor(b)?.label ||
      pairFor(b)?.[2] ||
      sourceRoute(b.book)?.traces.find((t) => t.target === b.to)?.label ||
      b.move
    );
  }
  if (motif && motif === plan.keep.trim()) return motif;
  if (unit.mode === "B" && unit.gain.trim()) return unit.gain.trim();
  if (unit.entry.workId !== plan.book) return entryTitle(unit.entry);
  if (unit.mode === "A") return unit.note.trim().slice(0, 36);
  // A replaced premise must not come back through the source label.
  return motif || unit.gain.trim() || unit.entry.origin!.kind;
}
// A chapter interval locates the evidence, not a causal relationship. Only the
// exact, unchanged three-card arrangement gets a suggested new-book handoff.
export function insetFor(plan: Lineup, to?: number) {
  const sheet = playbooks[plan.book];
  const link =
    to === undefined
      ? sheet?.insets[0]
      : sheet?.insets.find((row) => row.episode === to);
  if (!sheet || !link) return;
  const units = firstBoard(plan).units;
  const at = units.findIndex((u) => u.slot === link.left) + 1;
  const left = units[at - 1],
    middle = units[at];
  const placed =
    !!middle?.onlyMove &&
    middle.bridge?.episode === true &&
    middle.bridge.book === plan.book &&
    middle.bridge.to === link.episode;
  const right = units[at + Number(placed)];
  const clean = (u: Unit) =>
    u.mode !== "A" && !u.note && !u.variation && u.entry.workId === plan.book;
  const anchor = (u: Unit, slot: number) =>
    clean(u) &&
    !u.onlyMove &&
    // Adding another tactic later must not erase an already chosen transition.
    (placed || !u.bridge) &&
    u.slot === slot &&
    !u.entry.origin?.automatic &&
    chapter(u.entry) === slot &&
    u.gain === sheet.gains[slot] &&
    u.need === initialNeed(plan.book, slot);
  if (
    !left ||
    !right ||
    !anchor(left, link.left) ||
    !anchor(right, link.right) ||
    (placed &&
      (middle.bridge?.pair ||
        middle.bridge?.weave ||
        !clean(middle) ||
        middle.gain ||
        middle.need ||
        middle.keep ||
        chapter(middle.entry) !== link.episode)) ||
    (!placed && (plan.volumes?.length || units.length >= maxUnits))
  )
    return;
  const episode = episodesForBook(plan.book).find(
    (e) => e.to === link.episode && !e.thread
  );
  if (
    !episode ||
    !episode.steps.length ||
    (placed && middle.bridge?.move !== episodeMove(plan.book, episode).move) ||
    !episode.steps.every((s) => s.n > link.left && s.n < link.right) ||
    units.some(
      (u, i) =>
        !(placed && i === at) &&
        ((u.bridge?.book === plan.book && u.bridge.to === link.episode) ||
          (u.entry.workId === plan.book &&
            episode.steps.some((s) => s.n === chapter(u.entry))))
    )
  )
    return;
  return { at, left, right, placed, episode, idea: link.idea };
}
// Menus may browse every eligible gap. Writing and replay only resolve the
// actual cards, never the active preview or every unused editorial suggestion.
export function insetsFor(plan: Lineup) {
  return (playbooks[plan.book]?.insets ?? []).flatMap((link) => {
    const pick = insetFor(plan, link.episode);
    return pick ? [pick] : [];
  });
}
function handoffs(plan: Lineup) {
  const result = new Map<number, { from: number; idea?: string }>();
  for (const [i, u] of firstBoard(plan).units.entries()) {
    if (!u.onlyMove || !u.bridge?.episode || u.bridge.book !== plan.book)
      continue;
    const pick = insetFor(plan, u.bridge.to);
    if (pick?.placed && pick.at === i) {
      result.set(i, { from: i, idea: pick.idea });
      result.set(i + 1, { from: i + 1 });
    }
  }
  return result;
}
export function outline(plan: Lineup) {
  const joins = handoffs(plan);
  const links = companionLinks(plan);
  const available = new Map<string, number>();
  const idea = playbooks[plan.book]?.returnIdea;
  const slots = new Map<number, { n: number; gain: string }>();
  return plan.units.map((u, i) => {
    const borrowed = u.entry.workId !== plan.book;
    const gain = u.mode === "A" ? "" : u.gain.trim();
    const earlier =
      idea && u.slot === idea.to && gain ? slots.get(idea.from) : undefined;
    // A soft echo is only useful while both slots still mean the same thing.
    // Never put deleted or reworded material back into a reordered plan.
    const callback =
      idea &&
      earlier &&
      gain === playbooks[plan.book]?.gains[idea.to] &&
      earlier.gain === playbooks[plan.book]?.gains[idea.from]
        ? { from: earlier.n, move: idea.move }
        : undefined;
    const linked = requirement(plan.book, u.slot);
    const manual = u.need.trim();
    // The model sees current arc numbers and the author's wording, never source IDs.
    const wants =
      u.mode === "A" || !manual
        ? []
        : plan.opening && !u.onlyMove
          ? [{ label: manual, n: available.get(manual) }]
          : linked.length &&
              manual === joinNeeds(linked.map((item) => item.label))
            ? linked.map((item) => {
                const prior = slots.get(item.slot);
                const source = plan.units.find(
                  (other) => other.slot === item.slot
                );
                return {
                  label:
                    prior?.gain ||
                    (source?.mode !== "A" && source?.gain.trim()) ||
                    item.label,
                  n: prior?.n
                };
              })
            : [
                ...new Set(
                  manual
                    .split("＋")
                    .map((s) => s.trim())
                    .filter(Boolean)
                )
              ].map((label) => ({ label, n: available.get(label) }));
    const uses = wants.flatMap((w) => (w.n ? [w.n] : []));
    // In a new volume each arc must spend the preceding change. Its last arc
    // also needs an older resource or person, in addition to the paired setup.
    const volume = volumeAt(plan, i + 1);
    if (volume) {
      uses.push(i);
      if (u.bridge?.pair?.part === 2) uses.push(volume.recall);
    }
    const unmet = wants.filter((w) => !w.n).map((w) => w.label);
    const need = joinNeeds(wants.map((w) => w.label));
    if (gain) {
      available.set(gain, i + 1);
      if (u.slot !== undefined) slots.set(u.slot, { gain, n: i + 1 });
    }
    const writing = optionsFor(u, plan.book)[u.variation - 1] ?? "";
    // An imported beat needs both halves of the tactic. A lead C beat
    // already has the distinction in twist; don't send it twice in play.
    const play = u.onlyMove
      ? ""
      : plan.opening && borrowed
        ? (openingMove(u.entry)?.gain ?? "")
        : borrowed || (u.mode === "C" && u.entry.origin?.automatic)
          ? shelfFocus(u.entry)
          : u.mode === "C"
            ? u.entry.focus
            : "";
    const device = openingDevice(plan.book, u.device);
    const handoff = joins.get(i);
    const weave = weaveAt(plan.units, i);
    const episode = episodeFor(u.bridge);
    const motif = u.mode !== "C" || u.keep.trim() ? "" : motifFor(plan, u);
    return {
      n: i + 1,
      ...(volume ? { volume: plan.volumes!.indexOf(volume) + 2 } : {}),
      ...(callback ? { callback } : {}),
      // Soft references do not spend a second reward or alter saved chapter pacing.
      ...(handoff ? { handoff } : {}),
      mode: u.mode,
      borrowed,
      keep: device?.terms ?? keptTerms(u),
      ...(device ? { device: device.label } : {}),
      need,
      gain,
      missing: unmet.length > 0,
      uses,
      unmet,
      ...(u.mode === "C" && !borrowed && !u.onlyMove && pathFor(u.entry)
        ? { pattern: u.entry.origin!.kind, twist: u.entry.appeal }
        : {}),
      play,
      motif,
      staging: writing,
      ...(u.bridge ? { bridge: u.bridge.move } : {}),
      ...(weave ? { weave } : {}),
      ...(links.has(i + 1) ? { connection: links.get(i + 1) } : {}),
      ...(episode && !weave ? { episode: episode.steps.length } : {}),
      ...(episode?.thread ? { thread: episode.thread } : {}),
      // Keep both source names local. Only the kind of continuity matters.
      ...(episode?.people ? { relationship: true as const } : {}),
      ...(episode && (!weave || weave.beat === weave.arcs.length)
        ? { turnTest: episode.check }
        : {}),
      ...echoAt(plan.units, i),
      ...(u.onlyMove ? { standalone: true } : {}),
      // The first pitch can use a suggested event. It is not an author lock
      // for chapter planning, rewrites, or the accepted novel.
      note: isPairNote(plan, u) ? "" : u.note.trim()
    };
  });
}
export function growthSources(s: ReturnType<typeof outline>[number]) {
  const arcs = new Set(s.uses);
  if (s.callback) arcs.add(s.callback.from);
  if (s.handoff) arcs.add(s.handoff.from);
  return arcs;
}
// A swap keeps the growth slot even if the new scene is from a different book.
// Once the new story exists, keep the link and any custom goal, not the
// original example's profession, price or reward. No stored outline is mutated.
export function draftGrowth(
  plan: Lineup,
  step: ReturnType<typeof outline>[number]
) {
  const slot = plan.units[step.n - 1]!.slot;
  const example = plan.opening
    ? openingLead(plan, plan.units[step.n - 1]!)?.gain
    : slot === undefined
      ? undefined
      : playbooks[plan.book]?.gains[slot];
  return {
    authorGoal: step.gain && step.gain !== example ? step.gain : undefined,
    handoff: step.handoff ? { from: step.handoff.from } : undefined,
    callback: step.callback ? { from: step.callback.from } : undefined
  };
}
export function proof(plan: Lineup) {
  const rows = [
    ...(plan.opening
      ? plan.units.flatMap((u) => openingLead(plan, u)?.entry ?? [])
      : entriesFor(plan.book).filter((c) => !c.origin?.automatic)),
    ...plan.units.map((u) => u.entry),
    ...plan.units.flatMap(
      (u) => openingDevice(plan.book, u.device)?.entry ?? []
    ),
    ...plan.units.flatMap(({ bridge }) => {
      if (!bridge) return [];
      const episode = episodeFor(bridge);
      if (episode) {
        if (bridge.weave && bridge.weave !== 1) return [];
        const slots = new Set(episode.steps.map((s) => s.n));
        return entriesFor(bridge.book).filter((c) =>
          slots.has(c.origin!.chapterIndex)
        );
      }
      if (bridge.pair) {
        const n = bridge.pair.part === 1 ? bridge.pair.from : bridge.to;
        return entriesFor(bridge.book).filter(
          (c) => !c.origin?.automatic && c.origin?.chapterIndex === n
        );
      }
      const route = sourceRoute(bridge.book);
      const run = route?.runs.find((r) => r.to === bridge.to);
      if (!run) return [];
      const slots = new Set([
        run.to,
        ...run.hints.map((h) => h.n),
        ...(route?.traces
          .find((t) => t.target === bridge.to)
          ?.steps.map((s) => s.n) ?? [])
      ]);
      return entriesFor(bridge.book).filter((c) =>
        slots.has(c.origin!.chapterIndex)
      );
    })
  ];
  return [...new Map(rows.map((c) => [c.id, c])).values()].map((c) =>
    caseHighlight(c, "shelf", sourceShelf.version)
  );
}

export function copiesTrace(plan: Lineup, text: string) {
  if (
    plan.units.some(
      (u) =>
        (!u.bridge?.weave || u.bridge.weave === 1) &&
        episodeFor(u.bridge)?.steps.some((s) => text.includes(s.quote))
    )
  )
    return true;
  const ids = new Set([
    plan.book,
    ...plan.units.flatMap((u) => (u.bridge ? [u.bridge.book] : []))
  ]);
  return [...ids].some((id) =>
    sourceRoute(id)?.traces.some((t) =>
      t.steps.some((s) => text.includes(s.quote))
    )
  );
}
