import { createHash, randomUUID } from "node:crypto";
import { lstat, rename, unlink, writeFile } from "node:fs/promises";
import { join, isAbsolute, dirname } from "node:path";
import {
  FusionShelfSchema,
  type FusionCase,
  type FusionCaseCatalog,
  type LongBookAnalysisSource
} from "@maomaoxiezuo/contracts";
import { readLongBookAnalysisSource } from "../extras/agents/sources/long-book-source-reader";
import { withConfigurationLock } from "./configuration-lock";
import { editionId } from "./fusion-desk-store";
import { dilemmas } from "./fusion-patterns";
import { sceneCases } from "./fusion-chapter-scenes";
import library from "../../../../resources/creative-library/source-shelf.json";
const bundled = FusionShelfSchema.parse(library);

type Cue = {
  chapter: number;
  from: number;
  to: number;
  topic: number;
  move: number;
  score: number;
};
export const shelfId = (digest: string) =>
  "src-" +
  createHash("sha256")
    .update("shelf:" + digest)
    .digest("hex")
    .slice(0, 20);
function locate(source: LongBookAnalysisSource, entry: FusionCase) {
  const c = source.chapters[entry.origin!.chapterIndex];
  if (!c || c.title.trim().slice(0, 256) !== entry.chapter)
    throw new Error("Changed heading");
  const points = [...c.text],
    end = entry.start + [...entry.quote].length;
  if (points.slice(entry.start, end).join("") !== entry.quote)
    throw new Error("Changed passage");
  return {
    type: "proof" as const,
    chapter: c.title,
    hit: entry.quote,
    before: points.slice(Math.max(0, entry.start - 100), entry.start).join(""),
    after: points.slice(end, end + 160).join("")
  };
}
// Only a matching edition may reuse annotations. For unseen books expose the
// observed cues and exact text, never claim a causal interpretation as fact.
export function shelfCases(
  source: LongBookAnalysisSource,
  digest: string,
  title: string,
  chapters: number,
  cues: Cue[],
  windows: number[][] = [],
  themes: string[][] = []
): FusionCase[] {
  const workId = shelfId(digest);
  const known = bundled.cases.filter((c) => c.workId === workId);
  for (const row of known) locate(source, row);
  const topic = cues.slice().sort((a, b) => b.score - a.score)[0]?.topic;
  const book = {
    workId,
    title: known[0]?.title ?? title.slice(0, 160),
    author: known[0]?.author ?? "未标注",
    genre:
      known[0]?.genre ??
      (topic !== undefined ? dilemmas[topic]?.[2] : undefined) ??
      "其他"
  };
  const found = sceneCases(source, book, chapters, windows, known, themes);
  for (const row of found) locate(source, row);
  return [...known, ...found];
}
type Source = { name: string; digest: string; highlights: FusionCase[] };
export function buildShelf(sources: Source[], version: string) {
  const cases = sources.flatMap((b) => b.highlights);
  if (!cases.length) return;
  return FusionShelfSchema.parse({ schemaVersion: 1, version, cases });
}
export async function sourceProof(root: string, sources: Source[], id: string) {
  const b = sources.find((s) => s.highlights.some((c) => c.id === id));
  if (!b) throw new Error("Unknown source");
  const path = join(root, b.name);
  if (!(await lstat(path)).isFile()) throw new Error("Changed source");
  const source = await readLongBookAnalysisSource("txt", path);
  if (editionId(source) !== b.digest) throw new Error("Changed edition");
  return {
    name: b.name,
    ...locate(
      source,
      b.highlights.find((c) => c.id === id)!
    )
  };
}
// This contains short quotations, unlike .ready.json. Keep it private and
// completely separate from the anonymous ready publication route.
export async function saveShelf(
  queue: string,
  root: string,
  shelf: FusionCaseCatalog
) {
  if (
    !isAbsolute(queue) ||
    !queue.endsWith(".queue.json") ||
    dirname(queue) === root
  )
    throw new Error("Invalid shelf destination");
  const path = queue.replace(/\.queue\.json$/u, ".sources.json");
  await withConfigurationLock(path, async () => {
    const tmp = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify(shelf), {
        flag: "wx",
        mode: 0o600,
        flush: true
      });
      await rename(tmp, path);
    } finally {
      await unlink(tmp).catch(() => {});
    }
  });
}
