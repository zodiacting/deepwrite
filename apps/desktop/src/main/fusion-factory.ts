import { lstat, readdir, rename, writeFile, unlink } from "node:fs/promises";
import { join, dirname, isAbsolute } from "node:path";
import { randomUUID } from "node:crypto";
import {
  OFFICIAL_FUSION_CATALOG_MAX_BYTES,
  type OfficialFusionCatalog,
  type FactoryRequest,
  type FactoryResponse,
  type LongBookAnalysisSource
} from "@maomaoxiezuo/contracts";
import { readLongBookAnalysisSource } from "../extras/agents/sources/long-book-source-reader";
import { shelfCases, buildShelf, sourceProof, saveShelf } from "./fusion-shelf";
import { indexEdition, type Timeline, type Encoder } from "./fusion-timeline";
import { FusionStories, openingOf } from "./fusion-stories";
import { editionId } from "./fusion-desk-store";
import { dilemmas, turns, type Motif } from "./fusion-patterns";
import { withConfigurationLock } from "./configuration-lock";
import { key, project, type Signals } from "./fusion-projection";
// Classify only the nearest cue in the following 120 UTF-16 units. It is
// a pacing suggestion, not a causal claim about the source characters.
const reactions = [
  /沉默|愣住|没说话|鸦雀无声|一言不发|哑口无言/u,
  /变了脸|脸色|发白|发抖|慌了|惊讶|心惊|大惊|震惊/u,
  /反问|质问|问道|追问|怎么可能|[？?]/u,
  /离开|转身|走了|冲出|出门|退下|走出/u,
  /打断|推门|来人|门外|忽然|突然|这时|此时/u,
  /答应|点头|同意|应下|认了|妥协/u
];
function followCue(tail: string) {
  let first = tail.length,
    code = 0;
  for (const [i, re] of reactions.entries()) {
    const at = tail.search(re);
    if (at >= 0 && at < first) {
      first = at;
      code = i + 1;
    }
  }
  return code;
}
type Spot = { index: number; end: number; code: number };
function spots(text: string, patterns: Motif[]) {
  const hits: Spot[] = [];
  for (const [code, [re]] of patterns.entries())
    for (const m of text.matchAll(re))
      hits.push({ code, index: m.index, end: m.index + m[0].length });
  return hits.sort((a, b) => a.index - b.index);
}
type Match = Signals & {
  chapter: number;
  from: number;
  to: number;
  score: number;
};
// Signals have to occur in order inside one short scene. Frequency is
// counted once per chapter; repeated dialogue cannot inflate support.
export function analyzeBook(source: LongBookAnalysisSource) {
  const best = new Map<number, Match>();
  let chapters = 0;
  for (const [index, c] of source.chapters.entries()) {
    if (
      !index &&
      c.title === "正文前内容" &&
      source.diagnostics.some((d) => d.code === "preface_detected")
    )
      continue;
    chapters++;
    const seen = new Set<number>(),
      text = c.text;
    const problems = spots(text, dilemmas);
    if (!problems.length) continue;
    const responses = spots(text, turns);
    let cursor = 0;
    for (const problem of problems) {
      while (
        cursor < responses.length &&
        responses[cursor]!.index < problem.index
      )
        cursor++;
      for (let j = cursor; j < responses.length; j++) {
        const response = responses[j]!;
        if (response.index < problem.end) continue;
        if (response.end - problem.index > 190) break;
        const span = text.slice(problem.index, response.end);
        if (
          /求月票|求收藏|作者有话|读者群|推荐票|章末求|https?:|[�]/u.test(span)
        )
          continue;
        const gap = [...span].length;
        const beat = /[？?]/u.test(span)
          ? 0
          : /[“”「」]/u.test(span)
            ? 1
            : response.end >= text.length * 0.84
              ? 2
              : 3;
        const score =
          100 -
          gap / 4 +
          (beat === 0 ? 18 : beat === 1 ? 9 : 0) +
          (chapters <= 4 ? 8 : 0) +
          (response.end >= text.length * 0.84 ? 6 : 0);
        const row: Match = {
          topic: problem.code,
          move: response.code,
          chapter: index,
          from: problem.index,
          to: response.end,
          score,
          gap,
          beat,
          phase: Math.floor((index * 3) / source.chapters.length),
          follow: followCue(text.slice(response.end, response.end + 120)),
          support: 1
        };
        const k = key(row),
          previous = best.get(k);
        row.support = (previous?.support ?? 0) + Number(!seen.has(k));
        seen.add(k);
        if (!previous || previous.score < score) best.set(k, row);
        else previous.support = row.support;
      }
    }
  }
  return { chapters, matches: [...best.values()] };
}
type Source = {
  name: string;
  digest: string;
  slot: number;
  opening: ReturnType<typeof openingOf>;
  highlights: ReturnType<typeof shelfCases>;
  matches: Match[];
  timeline?: Timeline | undefined;
  chapters: number;
};
type Pick = { source: Source; match: Match };
function choose(sources: Source[]) {
  const picks: Pick[] = [],
    used = new Set<number>(),
    topics = new Map<number, number>(),
    moves = new Map<number, number>();
  const rarity = new Map<number, number>();
  for (const b of sources)
    for (const m of b.matches)
      rarity.set(key(m), (rarity.get(key(m)) ?? 0) + 1);
  const order = [...sources].sort(
    (a, b) => a.matches.length - b.matches.length
  );
  // Give each edition a first slot before spending any space on a second.
  for (let round = 0; round < 2; round++)
    for (const source of order) {
      if (picks.length >= 200) return picks;
      const first = picks.find((p) => p.source === source);
      let winning: Match | undefined,
        top = -Infinity;
      for (const m of source.matches) {
        if (
          used.has(key(m)) ||
          (first &&
            (m.topic === first.match.topic ||
              m.move === first.match.move ||
              m.chapter === first.match.chapter))
        )
          continue;
        const score =
          m.score +
          16 * Math.log2(1 + m.support) -
          7 * Math.log2(rarity.get(key(m))!) -
          12 * (topics.get(m.topic) ?? 0) -
          10 * (moves.get(m.move) ?? 0);
        if (score > top) {
          top = score;
          winning = m;
        }
      }
      if (!winning) continue;
      used.add(key(winning));
      topics.set(winning.topic, (topics.get(winning.topic) ?? 0) + 1);
      moves.set(winning.move, (moves.get(winning.move) ?? 0) + 1);
      picks.push({ source, match: winning });
    }
  return picks;
}
export async function produceLibrary(
  root: string,
  progress?: (done: number, total: number) => void,
  version = `1.${Date.now()}.0`,
  indexing?: {
    queue: string;
    encode?: Encoder | undefined;
    themeTerms?: (digest: string) => string[][] | undefined;
  }
) {
  if (!isAbsolute(root) || !(await lstat(root)).isDirectory())
    throw new Error("Invalid input");
  const names = (await readdir(root, { withFileTypes: true }))
    .filter(
      (e) =>
        e.isFile() && !e.name.startsWith(".") && /^[^/\\]+\.txt$/iu.test(e.name)
    )
    .map((e) => e.name)
    .sort();
  if (!names.length || names.length > 200) throw new Error("Invalid batch");
  const sources: Source[] = [];
  let chapters = 0,
    duplicates = 0,
    failed = 0;
  progress?.(0, names.length);
  for (const [index, name] of names.entries()) {
    try {
      const source = await readLongBookAnalysisSource("txt", join(root, name));
      const digest = editionId(source);
      if (sources.some((b) => b.digest === digest)) duplicates++;
      else {
        const analysis = analyzeBook(source);
        chapters += analysis.chapters;
        let windows: number[][] = [];
        const timeline = indexing
          ? await indexEdition(
              indexing.queue,
              digest,
              source,
              indexing.encode,
              (validated) => {
                windows = validated;
              }
            ).catch(() => undefined)
          : undefined;
        sources.push({
          name,
          digest,
          slot: sources.length + 1,
          opening: openingOf(source),
          chapters: analysis.chapters,
          timeline,
          highlights: shelfCases(
            source,
            digest,
            name.slice(0, -4),
            analysis.chapters,
            analysis.matches,
            windows,
            indexing?.themeTerms?.(digest)
          ),
          matches: analysis.matches
        });
      }
    } catch {
      failed++;
    }
    progress?.(index + 1, names.length);
    await new Promise((resolve) => setImmediate(resolve));
  }
  const picks = choose(sources);
  const rhythms = sources.flatMap((b) =>
    b.timeline?.rhythm.length === 6 ? [b.timeline.rhythm] : []
  );
  const rhythmPack = rhythms.length >= 3 ? { rhythms } : {};
  // A semantic-only batch may have no dictionary hits. Its empty projection
  // stays in memory until the first grounded story passes validation.
  if (
    !picks.length &&
    !sources.some((b) => b.highlights.length) &&
    rhythms.length < 3 &&
    sources.filter((b) => b.opening.text.length >= 100).length < 3
  )
    throw new Error("No supported patterns");
  let catalog: OfficialFusionCatalog = picks.length
    ? project(picks, version)
    : { schemaVersion: 1, version, cards: [], pairs: [] };
  Object.assign(catalog, rhythmPack);
  while (
    Buffer.byteLength(JSON.stringify(catalog)) >
    OFFICIAL_FUSION_CATALOG_MAX_BYTES
  ) {
    picks.pop();
    catalog = { ...project(picks, version), ...rhythmPack };
  }
  const covered = new Set(picks.map((p) => p.source.slot)).size;
  return {
    shelf: buildShelf(sources, version),
    scanned: names.length - failed,
    covered,
    chapters,
    duplicates,
    failed,
    catalog,
    sources,
    picks
  };
}
export type Production = Awaited<ReturnType<typeof produceLibrary>>;
export async function proofOf(root: string, run: Production, cardId: string) {
  const pick = run.picks[run.catalog.cards.findIndex((c) => c.id === cardId)];
  if (!pick) throw new Error("Unknown pattern");
  const { source, match } = pick;
  const path = join(root, source.name);
  if (!(await lstat(path)).isFile()) throw new Error("Changed source");
  const book = await readLongBookAnalysisSource("txt", path);
  if (editionId(book) !== source.digest) throw new Error("Changed edition");
  const { text, title } = book.chapters[match.chapter]!;
  return {
    type: "proof" as const,
    name: source.name,
    chapter: title,
    before: [...text.slice(Math.max(0, match.from - 202), match.from)]
      .slice(-100)
      .join(""),
    hit: text.slice(match.from, match.to),
    after: [...text.slice(match.to, match.to + 322)].slice(0, 160).join("")
  };
}
export async function writeReady(queue: string, root: string, run: Production) {
  if (
    run.failed ||
    (!run.catalog.cards.length &&
      !run.catalog.stories?.length &&
      !run.catalog.rhythms?.length) ||
    !isAbsolute(queue) ||
    !queue.endsWith(".queue.json") ||
    dirname(queue) === root
  )
    throw new Error("Invalid output");
  const path = queue.replace(/\.queue\.json$/u, ".ready.json");
  await withConfigurationLock(path, async () => {
    const temp = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temp, JSON.stringify(run.catalog), {
        mode: 0o600,
        flag: "wx",
        flush: true
      });
      await rename(temp, path);
    } finally {
      await unlink(temp).catch(() => {});
    }
  });
}

// Main owns the scan and quota. Only the maintenance build can lease excerpts.
export class FusionFactory {
  private result: Production | undefined;
  private stories: FusionStories | undefined;
  private active = false;
  private updating = false;
  private done = 0;
  private total = 0;
  private remaining: number;
  constructor(
    private readonly file: string,
    private readonly root: string,
    limit = 0,
    private readonly encoder?: Encoder
  ) {
    this.remaining =
      Number.isInteger(limit) && limit > 0 && limit <= 30 ? limit : 0;
  }
  async run(input: FactoryRequest): Promise<FactoryResponse> {
    if (this.updating && input.action !== "status") throw new Error("Busy");
    if (input.action === "produce" && !this.active) {
      this.active = true;
      this.result = undefined;
      this.stories = undefined;
      this.done = this.total = 0;
      void produceLibrary(
        this.root,
        (done, total) => {
          this.done = done;
          this.total = total;
        },
        undefined,
        { queue: this.file, encode: this.encoder }
      )
        .then(async (result) => {
          const stories = new FusionStories(this.file, this.root, result);
          await stories.load();
          if (
            !result.failed &&
            !(this.encoder && result.sources.some((b) => !b.timeline)) &&
            (result.catalog.cards.length ||
              result.catalog.stories?.length ||
              result.catalog.rhythms?.length)
          )
            await stories.save(() => writeReady(this.file, this.root, result));
          if (
            result.shelf &&
            !result.failed &&
            result.sources.every((b) => !this.encoder || b.timeline)
          )
            await saveShelf(this.file, this.root, result.shelf);
          this.result = result;
          this.stories = stories;
        })
        .catch(() => {
          this.result = undefined;
        })
        .finally(() => {
          this.active = false;
        });
    }
    const run = this.result,
      stories = this.stories;
    if ("version" in input) {
      if (
        this.active ||
        !run ||
        !stories ||
        run.catalog.version !== input.version
      )
        throw new Error("Stale run");
      if (input.action === "proof" && input.card.startsWith("src-"))
        return sourceProof(this.root, run.sources, input.card);
      if (input.action === "proof")
        return input.card.startsWith("story-")
          ? stories.proof(input.card)
          : proofOf(this.root, run, input.card);
      this.updating = true;
      try {
        if (input.action === "storySubmit")
          await stories.submit(input, (result) =>
            writeReady(this.file, this.root, result)
          );
        else if (this.remaining) {
          const next = await stories.next(input.shelfKey);
          if (next) {
            this.remaining--;
            return next;
          }
        }
      } finally {
        this.updating = false;
      }
    }
    if (this.active)
      return { type: "working", done: this.done, total: this.total };
    if (!run || !stories) throw new Error("No output");
    const { scanned, covered, chapters, duplicates, failed, catalog } = run;
    return {
      type: "ready",
      ...(run.shelf ? { shelf: run.shelf } : {}),
      version: catalog.version,
      scanned,
      covered,
      chapters,
      duplicates,
      failed,
      index: {
        books: run.sources.filter((b) => b.timeline).length,
        windows: run.sources.reduce(
          (n, b) => n + (b.timeline?.windows ?? 0),
          0
        ),
        characters: run.sources.reduce(
          (n, b) => n + (b.timeline?.characters ?? 0),
          0
        ),
        links: run.sources.reduce((n, b) => n + (b.timeline?.links ?? 0), 0),
        routes: catalog.stories?.filter((s) => s.route).length ?? 0,
        failed: run.sources.filter((b) => !b.timeline).length
      },
      aiLimit: stories.pending ? this.remaining : 0,
      excluded: stories.excluded,
      catalogJson:
        catalog.cards.length ||
        catalog.stories?.length ||
        catalog.rhythms?.length
          ? JSON.stringify(catalog)
          : ""
    };
  }
}
