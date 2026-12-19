import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FusionCaseCatalogSchema,
  FusionCaseSchema
} from "../../packages/contracts/src/fusion-cases.ts";

// Operator-only tooling. Never scan user workspaces or ship the private review file.
const parser = fileURLToPath(
  new URL(
    "../../apps/desktop/src/extras/agents/sources/long-book-source-reader.ts",
    import.meta.url
  )
);
let reader;
export async function loadBook(path) {
  if (extname(path).toLowerCase() !== ".txt")
    throw new Error("Only explicit TXT files are supported.");
  if (!reader) {
    const { runnerImport } = await import("vite");
    const { module } = await runnerImport(parser, {
      configFile: false,
      envDir: false
    });
    reader = module.readLongBookAnalysisSource;
  }
  return reader("txt", path);
}
const digest = (value) => createHash("sha256").update(value).digest("hex");
const json = (value) => JSON.stringify(value, null, 2) + "\n";
export async function prepareCases(files, output) {
  if (!files.length || files.length > 200)
    throw new Error("Supply 1–200 authorized TXT files.");
  const candidates = [];
  for (const [index, file] of files.entries()) {
    const source = await loadBook(resolve(file));
    candidates.push({
      file: resolve(file),
      id: `case-${index + 1}`,
      workId: `work-${index + 1}`,
      // Filenames may contain internal tags or identifiers. Require a public title.
      title: "",
      author: "",
      genre: "",
      chapters: source.chapters.map(({ order, title, volume }) => ({
        order,
        title,
        volume
      })),
      chapterOrder: 1,
      excerpt: "",
      quote: "",
      event: "",
      appeal: "",
      setup: "",
      payoff: "",
      focus: "",
      rightsReference: "",
      publicDistribution: false,
      reviewer: "",
      approval: ""
    });
  }
  await writeFile(output, json({ version: "1.0.0", candidates }), {
    flag: "wx",
    mode: 0o600
  });
}
function privateField(value) {
  return typeof value === "string" && value.trim().length > 0;
}
export async function reviewCases(file, requireApproval = true) {
  const plan = JSON.parse(await readFile(file, "utf8"));
  if (
    !Array.isArray(plan.candidates) ||
    !plan.candidates.length ||
    plan.candidates.length > 200
  )
    throw new Error("Expected 1–200 candidates.");
  const cases = [],
    reviews = [];
  for (const [index, row] of plan.candidates.entries()) {
    const label = `Candidate ${index + 1}`;
    const source = await loadBook(resolve(dirname(file), row.file));
    const chapter = source.chapters.find((c) => c.order === row.chapterOrder);
    if (!chapter) throw new Error(`${label}: chapter not found`);
    const excerpt = String(row.excerpt ?? "").trim();
    const offset = chapter.text.indexOf(excerpt);
    if (!excerpt || offset < 0 || offset !== chapter.text.lastIndexOf(excerpt))
      throw new Error(`${label}: excerpt missing or ambiguous`);
    const {
      id,
      workId,
      title,
      author,
      genre,
      quote,
      event,
      appeal,
      setup,
      payoff,
      focus
    } = row;
    const entry = FusionCaseSchema.parse({
      id,
      workId,
      title,
      author,
      genre,
      quote,
      event,
      appeal,
      setup,
      payoff,
      focus,
      excerpt,
      chapter: [chapter.volume, chapter.title].filter(Boolean).join(" · "),
      start: [...chapter.text.slice(0, offset)].length
    });
    const reviewHash = digest(
      JSON.stringify([
        plan.version,
        entry,
        chapter.order,
        digest(chapter.text),
        row.rightsReference,
        row.publicDistribution,
        row.reviewer
      ])
    );
    if (
      requireApproval &&
      (!privateField(row.rightsReference) ||
        !privateField(row.reviewer) ||
        row.publicDistribution !== true ||
        row.approval !== reviewHash)
    )
      throw new Error(`${label}: missing or stale publication approval`);
    cases.push(entry);
    reviews.push({ id, reviewHash });
  }
  const catalog = FusionCaseCatalogSchema.parse({
    schemaVersion: 1,
    version: plan.version,
    cases
  });
  const bytes = Buffer.from(json(catalog));
  if (bytes.length > 256 * 1024)
    throw new Error("Reviewed cases exceed the 256 KiB catalog budget.");
  return { catalog, bytes, reviews };
}
async function main() {
  const [action, path, ...files] = process.argv.slice(2);
  if (path && action === "--queue" && files.length === 1) {
    const { prepareQueue } = await import("./prepare-fusion-queue.mjs");
    const queue = await prepareQueue(files[0], path);
    console.log(
      `Queued ${queue.books.length} books. No model or publish requests.`
    );
    return;
  }
  if (path && action === "--prepare") return prepareCases(files, path);
  if (path && action === "--preview") {
    const { catalog, reviews } = await reviewCases(path, false);
    console.log(json({ catalog, reviews }));
    return;
  }
  if (path && action === "--pack" && files.length === 1) {
    const { bytes } = await reviewCases(path);
    await writeFile(files[0], bytes, { flag: "wx", mode: 0o600 });
    return;
  }
  throw new Error(
    "Use --queue private.queue.json txt-directory | --prepare private.json story1.txt story2.txt | --preview private.json | --pack private.json public.json"
  );
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
