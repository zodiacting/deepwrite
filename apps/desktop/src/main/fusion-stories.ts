import { randomUUID } from "node:crypto";
import { lstat, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";
import {
  StoryRecordSchema,
  OfficialFusionCatalogSchema,
  OFFICIAL_FUSION_CATALOG_MAX_BYTES,
  type StoryRecord,
  type FactoryRequest,
  type FactoryResponse,
  type LongBookAnalysisSource
} from "@maomaoxiezuo/contracts";
import { readLongBookAnalysisSource } from "../extras/agents/sources/long-book-source-reader";
import { bodyOf } from "./fusion-timeline";
import { editionId } from "./fusion-desk-store";
import { withConfigurationLock } from "./configuration-lock";
import type { Production } from "./fusion-factory";

type Book = Production["sources"][number];
type Task = Extract<FactoryResponse, { type: "storyTask" }>;
type Submission = Extract<FactoryRequest, { action: "storySubmit" }>;
const genres = ["历史权谋", "年代文", "古风言情"] as const;
export function openingOf(book: LongBookAnalysisSource) {
  const chapter = book.chapters.find(
    (c) => c.title !== "正文前内容" && c.text.length >= 180
  );
  return {
    chapter: chapter?.title ?? "",
    text: [...(chapter?.text ?? "").replace(/\s+/gu, "")]
      .slice(0, 1200)
      .join("")
  };
}
function locate(text: string, anchors: StoryRecord["sources"][number]) {
  const { first, last } = anchors;
  const start = text.indexOf(first),
    tail = text.indexOf(last),
    end = tail + last.length;
  if (
    start < 0 ||
    tail <= start ||
    end <= start + first.length ||
    text.lastIndexOf(first) !== start ||
    text.lastIndexOf(last) !== tail
  )
    throw new Error("Ambiguous evidence");
  return {
    before: [...text.slice(0, start)].slice(-100).join(""),
    hit: text.slice(start, end),
    after: [...text.slice(end)].slice(0, 160).join("")
  };
}
const compact = (text: string) =>
  text.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
function verify(record: StoryRecord, books: Book[]) {
  const body = compact(JSON.stringify(record.story));
  for (const anchor of record.sources) {
    const book = books.find((b) => b.digest === anchor.digest);
    if (!book) throw new Error("Changed edition");
    locate(book.opening.text, anchor);
    const stages = book.timeline?.stages;
    if (
      record.story.route &&
      (!stages ||
        !anchor.evidence ||
        book.timeline?.evidence !== anchor.evidence)
    )
      throw new Error("Ungrounded route");
    const original = compact(
        [
          book.opening.text,
          stages?.middle.text,
          stages?.late.text,
          stages?.prior.text,
          stages?.tail.text
        ].join("")
      ),
      title = compact(book.name.slice(0, -4));
    if (title.length >= 3 && body.includes(title))
      throw new Error("Source title");
    for (let i = 0; i + 12 <= original.length; i++)
      if (body.includes(original.slice(i, i + 12)))
        throw new Error("Verbatim text");
  }
}
async function readCache(path: string) {
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.size > 2 * 1024 * 1024)
      throw new Error("Invalid cache");
    return await readFile(path, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return "[]";
    throw e;
  }
}

// Edition fingerprints and evidence never enter the public catalog. A run owns
// one outstanding lease. A re-scan invalidates it, but not the process budget.
export class FusionStories {
  private readonly path: string;
  private raw = "[]";
  private items: StoryRecord[] = [];
  private used = new Set<string>();
  private lease:
    | undefined
    | {
        task: string;
        shelfKey: string;
        books: Book[];
        genre: Task["genre"];
        upgrade?: StoryRecord | undefined;
      };
  excluded = 0;
  constructor(
    queue: string,
    private root: string,
    private run: Production
  ) {
    if (
      !isAbsolute(queue) ||
      normalize(queue) !== queue ||
      !queue.endsWith(".queue.json") ||
      dirname(queue) === root
    )
      throw new Error("Invalid path");
    this.path = queue.replace(/\.queue\.json$/u, ".semantic.json");
  }
  private async fresh(book: Book) {
    const path = join(this.root, book.name);
    if (
      !(await lstat(this.root)).isDirectory() ||
      !(await lstat(path)).isFile()
    )
      throw new Error("Changed source");
    const current = await readLongBookAnalysisSource("txt", path);
    if (editionId(current) !== book.digest) throw new Error("Changed edition");
    return current;
  }
  private projection(items: StoryRecord[]) {
    const catalog = OfficialFusionCatalogSchema.parse({
      ...this.run.catalog,
      stories: items.map((r) => r.story)
    });
    if (
      Buffer.byteLength(JSON.stringify(catalog)) >
      OFFICIAL_FUSION_CATALOG_MAX_BYTES
    )
      throw new Error("Full");
    return catalog;
  }
  async load() {
    this.raw = await readCache(this.path);
    const records = StoryRecordSchema.array()
      .max(66)
      .parse(JSON.parse(this.raw));
    for (const record of records) {
      try {
        if (record.sources.some((s) => this.used.has(s.digest)))
          throw new Error("Duplicate");
        verify(record, this.run.sources);
        const next = [...this.items, record];
        this.run.catalog = this.projection(next);
        this.items = next;
        for (const source of record.sources) this.used.add(source.digest);
      } catch {
        this.excluded++;
      }
    }
  }
  async save(write: () => Promise<void>) {
    await withConfigurationLock(this.path, async () => {
      if ((await readCache(this.path)) !== this.raw)
        throw new Error("Stale cache");
      await write();
    });
  }
  async proof(id: string) {
    const [, index, slot, stage] = id.split("-");
    const anchor = this.items[Number(index)]?.sources[Number(slot)];
    const book = this.run.sources.find((b) => b.digest === anchor?.digest);
    if (!anchor || !book) throw new Error("Unknown story");
    const current = await this.fresh(book);
    if (stage) {
      const stages = book.timeline?.stages;
      if (
        !stages ||
        book.timeline?.evidence !== anchor.evidence ||
        !(
          stage === "middle" ||
          stage === "late" ||
          stage === "prior" ||
          stage === "tail"
        )
      )
        throw new Error("No evidence");
      const { chapter, from, to, text } = stages[stage];
      const points = [...bodyOf(current)[chapter]!];
      if (points.slice(from, to).join("") !== text)
        throw new Error("Stale evidence");
      return {
        type: "proof" as const,
        name: book.name,
        chapter: current.chapters[chapter]!.title,
        hit: text,
        before: points.slice(Math.max(0, from - 100), from).join(""),
        after: points.slice(to, to + 160).join("")
      };
    }
    const { text, chapter } = openingOf(current);
    return {
      type: "proof" as const,
      name: book.name,
      chapter,
      ...locate(text, anchor)
    };
  }
  private attempted = new Set<string>();
  private group() {
    if (this.run.failed) return;
    // A legacy opening is usable until the replacement passes. It cannot mark the long route as done.
    for (const item of this.items) {
      if (item.story.route) continue;
      const books = item.sources.map((a) =>
        this.run.sources.find((b) => b.digest === a.digest)!
      );
      if (
        books.every((b) => b.timeline?.stages && !this.attempted.has(b.digest))
      )
        return { books, genre: item.story.genre, upgrade: item };
    }
    const eligible = this.run.sources.filter(
      (b) =>
        !this.used.has(b.digest) &&
        !this.attempted.has(b.digest) &&
        b.opening.text.length >= 100
    );
    const pool = eligible.filter((b) => b.timeline?.stages);
    const books: Book[] = [];
    // Maximize complementary middle/late functions. Keep short single-scene inputs separate.
    const roles = new Set<number>();
    while (pool.length && books.length < 3) {
      const score = (b: Book) =>
        b.timeline!.stages!.roles.filter((id) => !roles.has(id)).length;
      pool.sort(
        (a, b) => score(b) - score(a) || a.digest.localeCompare(b.digest)
      );
      const book = pool.shift()!;
      books.push(book);
      for (const id of book.timeline!.stages!.roles) roles.add(id);
    }
    const selected =
      books.length === 3
        ? books
        : eligible
            .filter((b) => b.chapters === 1 && b.opening.text.length < 1200)
            .slice(0, 3);
    if (selected.length === 3)
      return {
        books: selected,
        genre: genres[this.items.length % genres.length]!
      };
    return;
  }
  get pending() {
    return !!this.group();
  }
  async next(shelfKey: string): Promise<Task | undefined> {
    if (this.lease) throw new Error("Busy");
    const group = this.group();
    if (!group) return;
    const { books, genre, upgrade } = group,
      task = randomUUID();
    const excerpts: string[] = [];
    for (const book of books)
      excerpts.push(openingOf(await this.fresh(book)).text);
    const stages = books.flatMap((book) => {
      const s = book.timeline?.stages;
      return s
        ? [
            {
              middle: s.middle.text,
              late: s.late.text,
              prior: s.prior.text,
              tail: s.tail.text
            }
          ]
        : [];
    });
    this.lease = { task, shelfKey, books, genre, upgrade };
    return {
      type: "storyTask",
      task,
      genre,
      excerpts,
      ...(stages.length === 3 ? { stages } : {})
    };
  }
  async submit(
    input: Submission,
    write: (result: Production) => Promise<void>
  ) {
    const lease = this.lease;
    if (
      !lease ||
      lease.task !== input.task ||
      lease.shelfKey !== input.shelfKey
    )
      throw new Error("Unknown task");
    this.lease = undefined;
    for (const b of lease.books) this.attempted.add(b.digest);
    if (!input.result) {
      this.excluded++;
      return;
    }
    for (const book of lease.books) await this.fresh(book);
    let next: StoryRecord[], catalog: Production["catalog"];
    try {
      const record = StoryRecordSchema.parse({
        story: input.result.story,
        sources: input.result.sources.map((s, i) => ({
          ...s,
          digest: lease.books[i]!.digest,
          evidence: lease.books[i]!.timeline?.evidence
        }))
      });
      if (!!record.story.route !== lease.books.every((b) => b.timeline?.stages))
        throw new Error("Wrong coverage");
      if (record.story.genre !== lease.genre) throw new Error("Wrong genre");
      verify(record, lease.books);
      next = lease.upgrade
        ? this.items.map((item) => (item === lease.upgrade ? record : item))
        : [...this.items, record];
      catalog = this.projection(next);
    } catch {
      this.excluded++;
      return;
    }
    await this.save(async () => {
      const temp = `${this.path}.${randomUUID()}.tmp`,
        raw = JSON.stringify(next);
      try {
        await writeFile(temp, raw, { flag: "wx", mode: 0o600, flush: true });
        await rename(temp, this.path);
      } finally {
        await unlink(temp).catch(() => {});
      }
      // If the separate public write fails, the next scan rebuilds from this checkpoint.
      await write({ ...this.run, catalog });
      this.raw = raw;
      this.items = next;
      for (const b of lease.books) this.used.add(b.digest);
      this.run.catalog = catalog;
    });
  }
}
