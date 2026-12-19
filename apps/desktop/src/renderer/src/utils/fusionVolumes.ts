import {
  editions,
  entriesFor,
  openingFor,
  volumeLimit,
  type Lineup
} from "./fusionLineup";
import {
  threadReceipt,
  episodeMove,
  episodesForBook,
  episodeAt
} from "./fusionEpisodes";
import { pairMove, samePair } from "./fusionPairs";
import { playbooks } from "./fusionPlaybooks";
import {
  chapterPace,
  chapterBridge,
  nextId,
  standalone,
  pairSource
} from "./fusionRuns";
import { meaningful } from "./fusionWords";
import { sourceRoute } from "./fusionCases";
import { trackFor, type ChapterBook } from "./fusionChapters";

export type VolumeChoice = { pair?: string; middle?: string; recall?: number };
// A small, deterministic lexical tie-breaker, never a claim that a particular
// person or debt has to return. Defaults stay inside the author's shelf picks.
// Cache only the published techniques, never the author's outline or ledger.
const indexed = new Map<string, string[]>();
function relevance(text: string) {
  const current = new Set(meaningful(text));
  return (s: string, key?: string) => {
    let words = key ? indexed.get(key) : undefined;
    if (!words) {
      words = meaningful(s);
      if (key) indexed.set(key, words);
    }
    const matches = words.filter((w) => current.has(w));
    return { matches, score: matches.length };
  };
}
const catalog = editions.map(({ workId: book, title, genre }) => ({
  book,
  title,
  genre,
  pairs: playbooks[book]!.pairs.map((row) => ({
    key: `${book}:${row[0]}:${row[1]}`,
    row,
    book,
    title,
    label: row[2]
  })),
  episodes: episodesForBook(book).map((e) => ({
    key: `${book}:${e.to}`,
    e,
    book,
    title,
    label: e.label
  }))
}));

export function volumeMenu(v: ChapterBook) {
  const { plan: p, story } = v;
  const count = (p.volumes?.length ?? 0) + 1;
  if (count >= volumeLimit) return;
  const books = new Set([
    p.book,
    ...p.units.flatMap((u) =>
      u.bridge ? [u.bridge.book, u.entry.workId] : [u.entry.workId]
    )
  ]);
  const batches = trackFor(v)?.batches ?? [];
  const recent = batches.at(-1);
  const actual =
    recent?.arc === p.units.length && recent.closes ? recent : undefined;
  const last = story.units.at(-1)!;
  const score = relevance(
    [
      actual ? actual.chapters.at(-1)?.result : story.next,
      last.scene,
      last.payoff,
      actual?.ledger.ties,
      actual?.ledger.next,
      actual?.chapters.at(-1)?.hook
    ].join(" ")
  );
  const genre = entriesFor(p.book)[0]!.genre;
  const preferred = new Set(
    catalog
      .filter((g) => g.genre === genre && books.has(g.book))
      .map((g) => g.book)
  );
  // Extra beats should help with the live question, not background props
  // mentioned elsewhere in the previous plan. When in doubt keep just the pair.
  const need = new Set(
    meaningful(
      actual
        ? [actual.chapters.at(-1)?.hook, actual.ledger.next].join(" ")
        : story.next
    )
  );
  const priority = (book: string) =>
    book === p.book ? 0 : preferred.has(book) ? 1 : books.has(book) ? 2 : 3;
  const order = (
    a: { book: string; score: number },
    b: { book: string; score: number }
  ) =>
    Number(!preferred.has(a.book)) - Number(!preferred.has(b.book)) ||
    b.score - a.score ||
    priority(a.book) - priority(b.book);
  const pairs = catalog
    .flatMap((g) =>
      g.pairs
        .filter(
          ({ row, book }) =>
            (!p.opening ||
              (openingFor(book).segments.has(row[0]) &&
                openingFor(book).segments.has(row[1]))) &&
            !p.units.some((u) => samePair(u.bridge, pairMove(book, row, 1)))
        )
        .map((o) => ({ ...o, ...score(o.row.slice(2).join(" "), o.key) }))
    )
    .sort(order);
  // A single reviewed tactic can come from a longer sequence. Its route
  // endpoint may differ from the last chapter of that sequence. Don't pick it
  // automatically a second time, even if it was implicit in classic mode.
  const prior = new Set<string>();
  p.units.forEach((_, i) => {
    const b = chapterBridge(p, i + 1);
    if (!b || b.pair || b.episode) return;
    const t = sourceRoute(b.book)?.traces.find(
      (t) => t.target === b.to && b.move === t.move
    );
    if (t) prior.add(`${b.book}:${t.steps.at(-1)!.n}`);
  });
  const episodes = catalog
    .flatMap((g) =>
      g.episodes
        .filter(
          ({ e, book }) =>
            (!p.opening ||
              e.steps.every((s) => openingFor(book).segments.has(s.n))) &&
            episodeAt(p, book, e.to) < 0
        )
        .map((o) => ({
          ...o,
          used: prior.has(o.key),
          ...score(o.label + " " + o.e.steps.map((s) => s.act).join(" "), o.key)
        }))
    )
    .sort(order);
  const recalls = story.units
    .slice(0, -1)
    .map((s) => ({
      n: s.n,
      payoff: s.payoff,
      thread: threadReceipt(p, batches, s.n, chapterPace),
      ...score(s.scene + " " + s.payoff),
      used: p.volumes?.filter((t) => t.recall === s.n).length ?? 0
    }))
    .sort((a, b) => a.used - b.used || b.score - a.score || b.n - a.n);
  return { count, books, preferred, need, pairs, episodes, recalls, actual };
}
export function volumePlan(
  v: ChapterBook,
  menu: ReturnType<typeof volumeMenu>,
  choice: VolumeChoice = {}
) {
  if (!menu) return;
  const { pairs, episodes, recalls, preferred } = menu;
  const pair =
    choice.pair === undefined
      ? pairs.find((o) => preferred.has(o.book))
      : pairs.find((o) => o.key === choice.pair);
  if (!pair) return;
  const middle =
    choice.middle === undefined
      ? episodes.find(
          (o) =>
            !o.e.thread && // Only the author can choose a cross-chapter adaptation.
            preferred.has(o.book) &&
            o.score >= 2 &&
            o.matches.some((term) => menu.need.has(term)) &&
            !o.used &&
            (o.book !== pair.book ||
              !o.e.steps.some(
                (s) => s.n === pair.row[0] || s.n === pair.row[1]
              ))
        )
      : episodes.find((o) => o.key === choice.middle);
  const recall =
    choice.recall === undefined
      ? recalls[0]
      : recalls.find((o) => o.n === choice.recall);
  if (!recall || (choice.middle && !middle)) return;
  const p = v.plan,
    from = p.units.length + 1,
    id = nextId(p);
  const a = pairMove(pair.book, pair.row, 1),
    z = pairMove(pair.book, pair.row, 2);
  const tail = [standalone(p, id, pairSource(a)!, a)];
  if (middle) {
    const m = episodeMove(middle.book, middle.e);
    const entry = entriesFor(m.book).find(
      (c) => c.origin!.chapterIndex === m.to
    )!;
    tail.push(standalone(p, id + 1, entry, m));
  }
  tail.push(standalone(p, id + tail.length, pairSource(z)!, z));
  const plan: Lineup = {
    ...p,
    units: [...p.units, ...tail],
    volumes: [
      ...(p.volumes ?? []),
      { from, recall: recall.n, hook: v.story.next }
    ]
  };
  return { plan, pair, middle, recall, from, until: plan.units.length, tail };
}
