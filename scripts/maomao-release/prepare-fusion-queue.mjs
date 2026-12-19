import { randomUUID } from "node:crypto";
import { lstat, readdir, writeFile, realpath } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { loadBook } from "./prepare-fusion-cases.mjs";

// Private editorial tooling only: one explicitly supplied directory, no
// recursion, no background collection or copies of entire novels.
async function load(path) {
  const entry = fileURLToPath(new URL(`../../${path}.ts`, import.meta.url));
  return (await runnerImport(entry, { configFile: false, envDir: false }))
    .module;
}
export async function prepareQueue(directory, output) {
  const root = resolve(directory);
  if (
    !(await lstat(root)).isDirectory() ||
    !output.endsWith(".queue.json") ||
    (await realpath(dirname(output))) === (await realpath(root))
  )
    throw new Error(
      "Choose an ordinary TXT directory and a separate private .queue.json output."
    );
  const names = (await readdir(root, { withFileTypes: true }))
    .filter(
      (e) => e.isFile() && !e.name.startsWith(".") && /\.txt$/iu.test(e.name)
    )
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true }));
  if (!names.length || names.length > 200)
    throw new Error("Expected 1–200 TXT manuscripts.");
  const { segmentsOf } = await load(
    "apps/desktop/src/renderer/src/utils/fusionProgress"
  );
  const { editionId } = await load("apps/desktop/src/main/fusion-desk-store");
  const { DeskQueueSchema } = await load("packages/contracts/src/fusion-desk");
  const books = [];
  for (const name of names) {
    const source = await loadBook(join(root, name));
    const id = editionId(source);
    if (books.some((b) => b.id === id)) continue;
    const segments = segmentsOf(source);
    if (!segments.length)
      throw new Error("An edition contains no eligible page.");
    const pages = segments
      .slice(0, 30)
      .map(({ index, offset, length, title }) => ({
        order: index + 1,
        chapter: title,
        offset,
        length
      }));
    const prefix =
      source.chapters[0].title === "正文前内容" &&
      source.diagnostics.some((d) => d.code === "preface_detected");
    books.push({
      id,
      name,
      chapters: source.chapters.length - Number(prefix),
      total: segments.length,
      pages,
      deep: false,
      completed: 0,
      findings: []
    });
  }
  const queue = DeskQueueSchema.parse({
    version: 1,
    head: randomUUID(),
    books
  });
  await writeFile(output, JSON.stringify(queue) + "\n", {
    flag: "wx",
    mode: 0o600,
    flush: true
  });
  return queue;
}
