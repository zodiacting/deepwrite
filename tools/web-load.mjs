import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { WritingPool } from "../dist/writing-server/pool.mjs";
const root = await mkdtemp(join(tmpdir(), "writing-load-"));
const pool = new WritingPool(root, undefined, 8);
const begin = Date.now();
let peak = 0;
const sample = setInterval(() => {
  peak = Math.max(peak, process.memoryUsage().rss);
}, 100);
try {
  const count = 50;
  const result = await Promise.allSettled(
    Array.from({ length: count }, async (_, i) => {
      const call = (method, ...args) => pool.run(`writer-${i}`, method, args);
      const book = await call("catalog.createShortBook", {
        title: `雨天${i}`,
        genre: "其他"
      });
      const query = {
        target: "document",
        projectId: book.id,
        documentId: "plot_design"
      };
      const doc = await call("catalog.readDocument", query);
      const content = `第${i}位作者的文字。`.repeat(500);
      await call("catalog.saveDocument", {
        bookId: book.id,
        documentId: query.documentId,
        content,
        baseRevision: doc.revision,
        baseProjectRevision: doc.projectRevision
      });
      assert.equal(
        (await call("catalog.readDocument", query)).content,
        content
      );
      const index = await call("catalog.index");
      assert.deepEqual(
        index.books.map((b) => b.id),
        [book.id]
      );
      return Date.now() - begin;
    })
  );
  const times = result
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value)
    .sort((a, b) => a - b);
  console.log({
    authors: count,
    completed: times.length,
    elapsedMs: Date.now() - begin,
    p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    peakMiB: Math.ceil(peak / 1048576)
  });
  for (const r of result) if (r.status !== "fulfilled") throw r.reason;
} finally {
  clearInterval(sample);
  await pool.close();
  await rm(root, { recursive: true, force: true });
}
