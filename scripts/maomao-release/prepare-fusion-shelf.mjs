import { episodeData, traceSteps } from "./fusion-transitions.mjs";
import { mapRuns } from "./fusion-runs.mjs";
// Offline only: re-read the local editions, reuse their verified indexes and
// project a deterministic build resource. No queues, file paths or raw windows.
import { writeFile, rename, unlink, lstat } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
const [root, queue, version] = process.argv.slice(2);
if (!root || !queue || !/^\d+\.\d+\.\d+$/u.test(version))
  throw Error(
    "Usage: prepare-fusion-shelf.mjs <absolute books directory> <absolute .queue.json> <x.y.z>"
  );
const load = async (file) =>
  (
    await runnerImport(
      fileURLToPath(
        new URL(`../../apps/desktop/src/main/${file}.ts`, import.meta.url)
      ),
      { configFile: false, envDir: false }
    )
  ).module;
const { produceLibrary } = await load("fusion-factory");
const { offlineEncoder, bodyOf, indexEdition } = await load("fusion-timeline");
const { playbooks } = await load("../renderer/src/utils/fusionPlaybooks");
const { readLongBookAnalysisSource } = await load(
  "../extras/agents/sources/long-book-source-reader"
);
const { editionId } = await load("fusion-desk-store");
const { shelfId } = await load("fusion-shelf");
const encoder = process.env.MAOMAOXIEZUO_FUSION_ENCODER;
const run = await produceLibrary(root, undefined, version, {
  queue,
  themeTerms: (digest) =>
    playbooks[shelfId(digest)]?.threads.map((t) => t.terms),
  encode: encoder ? offlineEncoder(encoder) : undefined
});
if (
  run.failed ||
  !run.shelf ||
  run.sources.some((s) => !s.timeline || !s.highlights.length)
)
  throw Error(
    "Incomplete analysis; old shelf retained. Check the desk index and sources."
  );
// This is the release projection, not the desk's open-ended discovery path.
// Do not silently ship a changed edition with a stale or incomplete plan.
const pending = new Set(Object.keys(playbooks));
async function project({ highlights: rows, name, digest }) {
  const { workId, title, genre, author, origin } = rows[0];
  const profile = playbooks[workId];
  if (!profile || !pending.delete(workId) || shelfId(digest) !== workId)
    throw Error("Unknown or duplicate edition");
  const { threads, path, gains, overview, returnIdea } = profile;
  const file = join(root, name);
  if (!(await lstat(file)).isFile()) throw Error("Changed source");
  const source = await readLongBookAnalysisSource("txt", file);
  if (editionId(source) !== digest)
    throw Error("Edition changed during projection");
  const body = bodyOf(source);
  const sections = new Set(rows.map((c) => c.origin.chapterIndex));
  const edited = rows
    .filter((c) => !c.origin.automatic)
    .map((c) => c.origin)
    .sort((a, b) => a.chapterIndex - b.chapterIndex);
  const core = edited.filter((c) => !path[c.chapterIndex]?.extra);
  const positions = body.flatMap((text, n) => (text ? [n] : []));
  const slots = new Set(edited.map((c) => c.chapterIndex));
  if (
    positions.length !== origin.chapters ||
    positions.length !== sections.size ||
    positions.some((n) => !sections.has(n)) ||
    threads.length !== 3 ||
    new Set(threads.map((t) => t.move)).size !== 3 ||
    threads.some(
      (t) => !t.label || !t.terms.length || t.terms.some((k) => k.length < 2)
    ) ||
    edited.length === core.length ||
    edited.filter((c) => c.stage === "late").length < 2 ||
    slots.size !== edited.length ||
    slots.size !== Object.keys(path).length ||
    new Set(overview).size !== 3 ||
    !returnIdea.move ||
    returnIdea.from >= returnIdea.to ||
    ![returnIdea.from, returnIdea.to].every((n) =>
      core.some((c) => c.chapterIndex === n)
    ) ||
    core.length < 10 ||
    core.length > 14 ||
    core.flatMap((c) => path[c.chapterIndex].uses ?? []).length < 3 ||
    new Set(core.map((c) => c.stage)).size !== 3 ||
    edited.some(
      ({ chapterIndex: n }) =>
        !gains[n] ||
        !path[n] ||
        path[n].uses?.some(
          (x) => x >= n || !slots.has(x) || (!path[n].extra && path[x].extra)
        )
    )
  )
    throw Error(`Incomplete chapter coverage or growth plan: ${workId}`);
  let gap = 0;
  for (const n of positions) {
    gap = slots.has(n) ? 0 : gap + 1;
    if (gap >= 100) throw Error(`Missing milestones: ${workId}`);
  }
  // One local bit per theme per chapter, never a claim about causality or a passage.
  const tracks = source.chapters
    .map(({ text }, n) =>
      !body[n]
        ? 0
        : threads.reduce(
            (mask, { terms }, bit) =>
              terms.some((k) => text.includes(k)) ? mask | (1 << bit) : mask,
            0
          )
    )
    .join("");
  if (
    threads.some((_, i) => !positions.some((n) => Number(tracks[n]) & (1 << i)))
  )
    throw Error(`Empty theme: ${workId}`);
  let windows;
  await indexEdition(queue, digest, source, undefined, (rows) => {
    windows = rows;
  });
  const runs = mapRuns(
    source.chapters.map((c) => c.text),
    positions,
    threads,
    path,
    windows
  );
  const traces = traceSteps(workId, source, path, runs);
  const lastMilestone = Math.max(
    ...Object.keys(path)
      .map(Number)
      .filter((n) => !path[n].extra)
  );
  if (
    !traces.some((t) => !t.extra) ||
    (positions.at(-1) > lastMilestone &&
      !traces.some((t) => t.extra === "tail"))
  )
    throw Error(`Missing reviewed passage: ${workId}`);
  const words = [];
  const ids = new Map();
  function index(word) {
    if (!ids.has(word)) {
      ids.set(word, words.length);
      words.push(word);
    }
    return ids.get(word);
  }
  const scenes = rows.map(
    ({
      id,
      chapter,
      start,
      quote,
      event,
      appeal,
      focus,
      origin: o,
      setup,
      payoff
    }) => [
      id.slice(workId.length + 1),
      chapter,
      start,
      quote,
      index(event),
      index(appeal),
      index(focus),
      o.chapterIndex,
      o.stage,
      o.kind,
      ...(o.automatic
        ? o.echo
          ? [o.echo.prior.slice(workId.length + 1), o.echo.anchor]
          : []
        : [null, setup, payoff])
    ]
  );
  return {
    workId,
    title,
    genre,
    author,
    chapters: origin.chapters,
    tracks,
    traces,
    episodes: episodeData(workId, source, positions, traces),
    runs: runs.map(([from, to, hints]) => [
      from,
      to,
      hints.map(([n, word, hits, move]) => [n, index(word), hits, index(move)])
    ]),
    words,
    // Indexed separately to keep older scene tuples and unlabelled editions readable.
    motifs: Object.fromEntries(
      rows
        .filter((r) => r.origin.keep || r.origin.premise)
        .map((r) => [
          r.id.slice(workId.length + 1),
          [
            index(r.origin.keep ?? ""),
            ...(r.origin.premise ? [index(r.origin.premise)] : [])
          ]
        ])
    ),
    scenes
  };
}
const books = [];
for (const source of run.sources) books.push(await project(source));
if (pending.size) throw Error("Missing editions; old shelf retained");
const dest = fileURLToPath(
  new URL(
    "../../resources/creative-library/source-scenes.json",
    import.meta.url
  )
);
const tmp = dest + "." + randomUUID() + ".tmp";
try {
  await writeFile(tmp, JSON.stringify({ version, books }) + "\n", {
    flag: "wx",
    mode: 0o600,
    flush: true
  });
  await rename(tmp, dest);
} finally {
  await unlink(tmp).catch(() => {});
}
console.log({
  books: books.length,
  sections: run.chapters,
  highlights: run.shelf.cases.length,
  linked: run.shelf.cases.filter((c) => c.origin.echo).length
});
