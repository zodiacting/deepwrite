import {
  FusionCaseCatalogSchema,
  FusionShelfSchema,
  type FusionCase,
  type FusionCaseCatalog,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import packed from "../../../../../../resources/creative-library/source-scenes.json?raw";
import preview from "../../../../../../resources/creative-library/preview.json";
import { playbooks, sceneTerms } from "./fusionPlaybooks";
import type { Clip, ReadingPage } from "./fusionEvidence";
import type { Highlight } from "./smartFusion";

// Empty in production. An isolated local build may provide clearly labelled review examples.
export const localCasePreview = FusionCaseCatalogSchema.parse(preview);
// Only imported by the lazy fusion feature. The build dictionary deduplicates
// repeated labels; reconstruct and validate the same contract as the desk.
type Scene = [
  string,
  string,
  number,
  string,
  number,
  number,
  number,
  number,
  NonNullable<FusionCase["origin"]>["stage"],
  string,
  (string | null)?,
  string?,
  string?
];
export type TraceStep = {
  n: number;
  quote: string;
  event: string;
  start: number;
};
export type RunTrace = {
  target: number;
  label: string;
  move: string;
  steps: TraceStep[];
  extra?: "interval" | "tail";
  minChapters?: number;
};
export type SourceRun = {
  from: number;
  to: number;
  hints: { n: number; term: string; hits: number; move: string }[];
};
type EpisodeRow = {
  since?: "1.13.0" | "1.14.0" | "1.15.0" | "1.16.0" | "1.17.0";
  focus?: string;
  people?: [string, string];
  label: string;
  steps: (TraceStep & { act: string })[];
};
export type Episode = {
  check: string;
  since:
    | "1.8.0"
    | "1.9.0"
    | "1.10.0"
    | "1.11.0"
    | "1.12.0"
    | NonNullable<EpisodeRow["since"]>;
  // Local textual evidence, never a literal requirement for the new story.
  focus?: string;
  people?: [string, string];
  thread?: string;
  label: string;
  to: number;
  steps: (TraceStep & {
    act: string;
    chapter: string;
    stage: Scene[8];
    skipped: number;
  })[];
};
export function matchesEpisode(e: Episode, query: string, stage = "") {
  const q = query.trim().toLowerCase();
  const hit = (value?: string) => !!value?.toLowerCase().includes(q);
  const group = !q || [e.label, e.check, e.thread].some(hit);
  return e.steps.some(
    (s) =>
      (!stage || s.stage === stage) &&
      (group || [s.chapter, s.event, s.quote, s.act].some(hit))
  );
}
const routes = new Map<
  string,
  { runs: SourceRun[]; traces: RunTrace[]; episodes: Episode[] }
>();
export const sourceRoute = (id: string) => routes.get(id);
type Edition = {
  workId: string;
  title: string;
  genre: string;
  author: string;
  chapters: number;
  words: string[];
  motifs?: Record<string, [number, number?]>;
  tracks?: string;
  runs?: [number, number, [number, number, number, number][]][];
  traces?: RunTrace[];
  episodes?: EpisodeRow & {
    acts: Record<number, string[]>;
    checks: Record<number, string>;
    extra: EpisodeRow[];
    threads?: (EpisodeRow & { thread: string; check: string })[];
  };
  scenes: Scene[];
};
// A trace may end before its browsing interval. Identify a sequence by its
// last actual scene, not by the end of the interval or the UI list index.
function episodesFor(book: Edition): Episode[] {
  const data = book.episodes;
  if (!data) return [];
  const chapters = new Map(book.scenes.map((s) => [s[7], s]));
  const order = new Map(
    [...chapters.keys()].sort((a, b) => a - b).map((n, i) => [n, i])
  );
  const rows: EpisodeRow[] = [data];
  for (const t of book.traces ?? []) {
    const acts = data.acts[t.target];
    if (acts)
      rows.push({
        label: t.label,
        steps: t.steps.map((s, i) => ({ ...s, act: acts[i]! }))
      });
  }
  const annotate = (
    { label, steps, focus, people }: EpisodeRow,
    since: Episode["since"],
    check: string,
    thread?: string
  ): Episode => ({
    label,
    check,
    since,
    ...(thread ? { thread } : {}),
    ...(focus ? { focus } : {}),
    ...(people ? { people } : {}),
    to: steps.at(-1)!.n,
    steps: steps.map((s, i) => ({
      ...s,
      chapter: chapters.get(s.n)![1],
      stage: chapters.get(s.n)![8],
      skipped: i ? order.get(s.n)! - order.get(steps[i - 1]!.n)! - 1 : 0
    }))
  });
  return [
    ...[...rows, ...data.extra].map((row, i) =>
      annotate(
        row,
        i < rows.length ? "1.8.0" : (row.since ?? "1.9.0"),
        data.checks[row.steps.at(-1)!.n]!
      )
    ),
    ...(data.threads ?? []).map((row) =>
      annotate(
        row,
        row.people ? "1.12.0" : row.focus ? "1.11.0" : "1.10.0",
        row.check,
        row.thread
      )
    )
  ];
}
// The mask describes the whole chapter. Never attach it to a model-facing clip.
const masks = new Map<string, string>();
export function matchesThread(entry: FusionCase, bit: number) {
  if (!entry.origin || bit < 0 || bit > 2) return false;
  const mask = masks.get(entry.workId)?.[entry.origin.chapterIndex];
  return !!(Number(mask) & (1 << bit));
}
function readShelf(raw: string) {
  const { books, version } = JSON.parse(raw) as {
    books: Edition[];
    version: string;
  };
  for (const book of books) {
    if (book.tracks) masks.set(book.workId, book.tracks);
    if (book.runs)
      routes.set(book.workId, {
        traces: book.traces ?? [],
        episodes: episodesFor(book),
        runs: book.runs.map(([from, to, hints]) => ({
          from,
          to,
          hints: hints.map(([n, w, hits, m]) => ({
            n,
            term: book.words[w]!,
            hits,
            move: book.words[m]!
          }))
        }))
      });
  }
  const cases = books.flatMap(
    ({
      chapters,
      scenes,
      words,
      motifs,
      tracks: _tracks,
      traces: _traces,
      episodes: _episodes,
      runs: _runs,
      ...book
    }) =>
      scenes.map(
        ([
          suffix,
          chapter,
          start,
          quote,
          e,
          a,
          f,
          chapterIndex,
          stage,
          kind,
          link,
          x,
          y
        ]) => {
          const key = (s: string) => book.workId + "-" + s;
          const [k, p] = motifs?.[suffix] ?? [];
          const event = words[e],
            focus = words[f];
          return {
            ...book,
            id: key(suffix),
            chapter,
            start,
            quote,
            excerpt: quote,
            event,
            appeal: words[a],
            focus,
            setup: link === null ? x : event,
            payoff: link === null ? y : focus,
            origin: {
              chapterIndex,
              chapters,
              stage,
              kind,
              automatic: link !== null,
              ...(k !== undefined && words[k] ? { keep: words[k] } : {}),
              ...(p !== undefined ? { premise: words[p] } : {}),
              ...(link ? { echo: { prior: key(link), anchor: x } } : {})
            }
          };
        }
      )
  );
  const rank = (c: (typeof cases)[number]) =>
    c.origin.automatic
      ? 3
      : c.id.includes("-unit")
        ? 2
        : c.id.endsWith("-3")
          ? 1
          : 0;
  cases.sort((a, b) => rank(a) - rank(b));
  return FusionShelfSchema.parse({ schemaVersion: 1, version, cases });
}
export const sourceShelf = readShelf(packed);
const byId = new Map(sourceShelf.cases.map((c) => [c.id, c]));
// A group may cite a different passage from the single pick in the same chapter.
// Keep those witnesses out of the single-pick catalog and its coverage counts.
const sceneId = (id: string, to: number, n: number) => `${id}-scene-${to}-${n}`;
const witnesses = new Map<string, { entry: FusionCase; episode: Episode }>();
export const shelfBooks = [
  ...new Map(sourceShelf.cases.map((c) => [c.workId, c])).values()
];
for (const { workId, genre, author, title, origin } of shelfBooks) {
  for (const episode of sourceRoute(workId)?.episodes ?? []) {
    for (const {
      n,
      chapter,
      stage,
      start,
      quote,
      event,
      act
    } of episode.steps) {
      const id = sceneId(workId, episode.to, n);
      const entry: FusionCase = {
        workId,
        genre,
        author,
        title,
        id,
        chapter,
        start,
        quote,
        excerpt: quote,
        event,
        focus: act,
        appeal: episode.check,
        setup: event,
        payoff: act,
        origin: {
          stage,
          chapterIndex: n,
          chapters: origin!.chapters,
          kind: episode.thread ? "长线戏" : "连续戏",
          automatic: false
        }
      };
      witnesses.set(id, { entry, episode });
    }
  }
}
// Opening routes can cite a single reviewed scene without importing the
// entire sequence. Its clip is checked against the same witness registry.
export const witnessById = (id: string) => witnesses.get(id)?.entry;
export const sceneWitness = (book: string, to: number, n: number) =>
  witnessById(sceneId(book, to, n));
export function pickedEpisode(row: Highlight) {
  const { book, chapterId } = row.clip.page;
  if (book.kind === "case" && book.channel === "shelf")
    return witnesses.get(chapterId)?.episode;
}
export function episodeTerms(id: string, to: number) {
  const terms = sceneTerms[id]?.[to];
  if (!terms) return [];
  if (
    !sourceRoute(id)?.episodes.some(
      (e) =>
        e.to === to &&
        terms.pick
          .split("、")
          .every((w) => e.steps.some((s) => s.quote.includes(w)))
    )
  )
    return [];
  return terms.timing?.map((t) => `${terms.pick}、${t}`) ?? [terms.pick];
}
// Search the optional rewrite separately from the source. A later scene in a
// sequence is not evidence that the original device appears at that stage.
export function matchingSettings(
  id: string,
  e: Episode,
  query: string,
  stage = ""
) {
  const terms = episodeTerms(id, e.to);
  if (!terms.length) return [];
  const device = sceneTerms[id]![e.to]!;
  if (
    stage &&
    !device.pick
      .split("、")
      .every((word) =>
        e.steps.some((s) => s.stage === stage && s.quote.includes(word))
      )
  )
    return [];
  const q = query.trim().toLowerCase();
  return terms.filter((term, i) => {
    if (!q || term.toLowerCase().includes(q)) return true;
    const timing = device.timing?.[i];
    return (
      !!timing &&
      [device.pick + timing, `${timing}的${device.pick}`].some((label) =>
        label.toLowerCase().includes(q)
      )
    );
  });
}
export function pickPresets(row: Highlight) {
  const e = pickedEpisode(row),
    book = row.clip.page.book;
  if (!e || book.kind !== "case") return [];
  const terms = episodeTerms(book.entry.workId, e.to);
  // Do not replace the author's own wording when switching a preset.
  return row.keep && !terms.includes(row.keep) ? [] : terms;
}
// The editable base stays intact. Changing/clearing a device swaps only an
// untouched suggestion, never a draft that the author has already edited.
export function blendFocus(row: Highlight) {
  if (!row.keep) return row.focus;
  const episode = pickedEpisode(row),
    book = row.clip.page.book;
  if (!episode || book.kind !== "case" || !usesBaseFocus(row, episode))
    return row.focus;
  const id = book.entry.workId;
  const index = episodeTerms(id, episode.to).indexOf(row.keep);
  return sceneTerms[id]?.[episode.to]?.uses[index] ?? row.focus;
}
export function usesBaseFocus(row: Highlight, episode = pickedEpisode(row)) {
  return !!episode && row.focus === episode.steps.map((s) => s.act).join(" → ");
}
export function episodeSelection(
  workId: string,
  to: number
): Highlight | undefined {
  const episode = sourceRoute(workId)?.episodes.find((e) => e.to === to);
  if (!episode) return;
  const terms = episodeTerms(workId, to);
  const parts = episode.steps.map((s) =>
    caseHighlight(
      witnesses.get(sceneId(workId, to, s.n))!.entry,
      "shelf",
      sourceShelf.version
    )
  );
  return {
    ...parts[0]!,
    event: "",
    appeal: "",
    keep: terms.length > 1 ? terms[0]! : "",
    focus: episode.steps.map((s) => s.act).join(" → "),
    bundle: parts.map((p) => p.clip)
  };
}
// Resolve membership from the edition, never from the first chosen chapter alone.
export function validShelfBundle(row: Highlight) {
  const { clip, bundle } = row;
  const e = pickedEpisode(row);
  if (!bundle) return !e;
  const book = clip.page.book;
  if (book.kind !== "case" || book.channel !== "shelf") return false;
  const expected = e
    ? episodeSelection(book.entry.workId, e.to)
    : bookSelection(book.entry.workId);
  const same = (a: Clip, b: Clip) =>
    a.page.chapterId === b.page.chapterId &&
    a.page.book.key === b.page.book.key &&
    a.page.book.version === b.page.book.version &&
    a.start === b.start &&
    a.text === b.text;
  return (
    !!expected?.bundle &&
    same(clip, expected.clip) &&
    expected.bundle.length === bundle.length &&
    expected.bundle.every((p, i) => same(bundle[i]!, p))
  );
}
export function earlier(entry: FusionCase) {
  return byId.get(entry.origin?.echo?.prior ?? "");
}

export type CaseChannel = "preview" | "official" | "shelf";
export const caseBookKey = (channel: CaseChannel, entry: FusionCase) =>
  `case:${channel}:${entry.workId}`;
// Keep the editable writing suggestion with an automatic label. Never
// infer a story event from it or substitute it for a verified excerpt.
export function shelfFocus(entry: FusionCase) {
  const { focus, appeal, origin } = entry;
  const combined = `${focus}\n${appeal}`;
  return (origin?.automatic || entry.id.includes("-unit")) &&
    appeal &&
    !focus.includes(appeal) &&
    combined.length <= 240
    ? combined
    : focus;
}
export function suggestedTerm(entry: FusionCase) {
  const term = entry.origin?.keep ?? "";
  // A sentence describing the outcome is not a verbatim instruction.
  if (entry.origin?.premise) return term;
  return term ===
    playbooks[entry.workId]?.gains[entry.origin?.chapterIndex ?? -1] ||
    (!entry.origin?.automatic &&
      term.split("、").some((part) => part.length > 8))
    ? ""
    : term;
}
export function caseHighlight(
  entry: FusionCase,
  channel: CaseChannel,
  version: string
): Highlight {
  const page: ReadingPage = {
    book: {
      kind: "case",
      key: caseBookKey(channel, entry),
      title: entry.title,
      version,
      entry,
      channel
    },
    chapterId: entry.id,
    chapter: entry.chapter,
    content: entry.excerpt,
    offset: entry.start,
    nextOffset: null
  };
  const at = entry.excerpt.indexOf(entry.quote);
  if (at < 0 || at !== entry.excerpt.lastIndexOf(entry.quote))
    throw new Error("Missing case evidence");
  return {
    clip: {
      page,
      start: entry.start + [...entry.excerpt.slice(0, at)].length,
      text: entry.quote
    },
    event: entry.event,
    appeal: entry.appeal,
    focus: channel === "shelf" ? shelfFocus(entry) : entry.focus,
    keep: channel === "shelf" ? suggestedTerm(entry) : "",
    selected: false,
    locked: false
  };
}
export async function fetchCases(api: MaomaoxiezuoApi) {
  return FusionCaseCatalogSchema.parse(
    await api.fusionLibrary?.getOfficialCases()
  );
}
/** No entry ID, selected text or private input is sent to the public catalog. */
export async function verifyCaseClips(api: MaomaoxiezuoApi, clips: Clip[]) {
  let remote: FusionCaseCatalog | undefined;
  for (const { page, text, start } of clips) {
    const { book } = page;
    if (book.kind !== "case") continue;
    const catalog =
      book.channel === "shelf"
        ? sourceShelf
        : book.channel === "preview"
          ? localCasePreview
          : (remote ??= await fetchCases(api));
    const entry =
      book.channel === "shelf"
        ? (byId.get(book.entry.id) ?? witnesses.get(book.entry.id)?.entry)
        : catalog.cases.find((c) => c.id === book.entry.id);
    if (
      !entry ||
      catalog.version !== book.version ||
      JSON.stringify(entry) !== JSON.stringify(book.entry)
    )
      return false;
    const actual = caseHighlight(entry, book.channel, catalog.version).clip;
    if (
      actual.page.book.key !== book.key ||
      actual.page.book.title !== book.title ||
      actual.page.chapter !== page.chapter ||
      actual.page.chapterId !== page.chapterId ||
      actual.page.content !== page.content ||
      actual.page.offset !== page.offset ||
      actual.start !== start ||
      actual.text !== text
    )
      return false;
  }
  return true;
}

// One explicit basket item per book. The composite is built from the same
// verified edition as individual highlights, never from the current page/filter.
const profiles = new Map<string, Highlight>();
export function bookSelection(id: string): Highlight | undefined {
  const cached = profiles.get(id);
  if (cached) return { ...cached };
  const cases = sourceShelf.cases.filter((c) => c.workId === id);
  const stages = ["early", "middle", "late"] as const;
  const entries: FusionCase[] = [];
  const used = new Set<string>();
  for (const stage of stages) {
    const entry = cases.find(
      (c) =>
        c.origin?.stage === stage &&
        !c.origin.echo &&
        !used.has(c.quote) &&
        [...c.quote].length >= 8
    );
    if (!entry) return;
    entries.push(entry);
    used.add(entry.quote);
  }
  const extra = cases.find(
    (c) =>
      !c.origin?.automatic && !used.has(c.quote) && [...c.quote].length >= 8
  );
  if (extra) entries.push(extra);
  entries.sort((a, b) => a.origin!.chapterIndex - b.origin!.chapterIndex);
  const guide = playbooks[id];
  const route =
    guide &&
    [
      guide.loop,
      ...guide.overview.map((line, i) => ["前：", "中：", "后："][i] + line)
    ].join("\n");
  const topics = new Map<string, Set<string>>();
  for (const c of route ? [] : cases) {
    if (!c.origin?.automatic) continue;
    const tag = c.event.split(/ [｜·] /u)[0]!;
    if (!tag || tag.length > 10) continue;
    if (!topics.has(tag)) topics.set(tag, new Set());
    topics.get(tag)!.add(c.origin.stage);
  }
  const recurring = [...topics]
    .filter(([, s]) => s.size === 3)
    .map(([tag]) => tag)
    .slice(0, 3);
  const focus = entries
    .map(
      (c) =>
        `${{ early: "前", middle: "中", late: "后" }[c.origin!.stage]}：${c.focus}`
    )
    .join("\n");
  const signals = recurring.length
    ? `\n三段均有的自动标签：${recurring.join("、")}`
    : "";
  if (focus.length > 240) return;
  const parts = entries.map((c) =>
    caseHighlight(c, "shelf", sourceShelf.version)
  );
  const enriched = route && `${route}\n${focus}`;
  const row: Highlight = {
    ...parts[0]!,
    focus:
      enriched && enriched.length <= 240
        ? enriched
        : route && route.length <= 240
          ? route
          : focus.length + signals.length <= 240
            ? focus + signals
            : focus,
    event: "",
    appeal: "",
    keep:
      entries.find((c) => c.origin?.premise)?.origin?.premise ??
      parts[0]!.keep ??
      "",
    bundle: parts.map((p) => p.clip)
  };
  profiles.set(id, row);
  return { ...row };
}
