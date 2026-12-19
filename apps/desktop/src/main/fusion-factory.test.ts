import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  symlink,
  stat
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { FactoryResponseSchema } from "@maomaoxiezuo/contracts";
import {
  FusionFactory,
  proofOf,
  produceLibrary,
  writeReady
} from "./fusion-factory";
import { rebuildReady } from "./fusion-projection";
const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "fusion-auto-"));
  roots.push(dir);
  const root = join(dir, "books");
  await mkdir(root);
  const put = (name: string, body: string) =>
    writeFile(join(root, name + ".txt"), body);
  const queue = join(dir, "test.queue.json"),
    ready = join(dir, "test.ready.json");
  const a = "第一章 村头\n转正名额给了明星村的薛小七，她当众离席。";
  const b = "第一章 井边\n谁要拿走嫁妆？薛小九签了字。";
  await put("private-one", a);
  await put("private-two", b);
  return { dir, root, queue, ready, a, b, put };
}
it("scans beyond the opening, rejects cross-chapter signals, ignores links and repeat editions", async () => {
  const { root, put, a } = await fixture();
  await put("duplicate", a);
  await put("split", "第一章 海\n没见到太子。\n第二章 天\n他当众笑了。");
  await put(
    "end",
    Array.from(
      { length: 42 },
      (_, i) => `第${i + 1}章 日子\n平凡的一天。\n`
    ).join("") + "第43章 终局\n最后的军功给了他，我拒绝离开。"
  );
  await symlink(join(root, "end.txt"), join(root, "ignored.txt"));
  await put(".hidden", a);
  const progress = vi.fn();
  const run = await produceLibrary(root, progress);
  expect(progress).toHaveBeenLastCalledWith(5, 5);
  expect(run).toMatchObject({
    scanned: 5,
    covered: 3,
    duplicates: 1,
    failed: 0
  });
  expect(run.picks.map((p) => p.match.chapter)).toContain(42);
  expect(run.catalog.cards).toHaveLength(3);
  expect(run.catalog.pairs.length).toBeGreaterThan(0);
  for (const pair of run.catalog.pairs)
    expect(pair.ids[0].split("-")[1]).not.toBe(pair.ids[1].split("-")[1]);
  expect(rebuildReady(run.catalog)).toEqual(run.catalog);
  const json = JSON.stringify(run.catalog);
  for (const secret of [
    root,
    "薛小",
    "private-one",
    "明星村",
    "井边",
    ...run.picks.map((p) => p.source.digest)
  ])
    expect(json).not.toContain(secret);
});
it("keeps private matches bound to their edition; never pairs an edition with itself", async () => {
  const { root, put, a } = await fixture();
  await put("private-two", a);
  const run = await produceLibrary(root);
  expect(run.catalog.pairs).toHaveLength(0);
  const id = run.catalog.cards[0]!.id;
  const p = await proofOf(root, run, id);
  expect(p.hit).toContain("薛小七");
  expect(FactoryResponseSchema.parse(p)).toEqual(p);
  await put("private-one", a + "另有一页。");
  await expect(proofOf(root, run, id)).rejects.toThrow("Changed");
  await expect(proofOf(root, run, "bad")).rejects.toThrow("Unknown");
});
it("auto-start joins an active run, writes only the anonymous projection and leaves the original and manual queue alone", async () => {
  const { queue, root, ready, a } = await fixture();
  await writeFile(queue, "old");
  const factory = new FusionFactory(queue, root);
  for (const state of await Promise.all([
    factory.run({ action: "produce" }),
    factory.run({ action: "produce" })
  ]))
    expect(state.type).toBe("working");
  await vi.waitFor(async () =>
    expect((await factory.run({ action: "status" })).type).toBe("ready")
  );
  const result = FactoryResponseSchema.parse(
    await factory.run({ action: "status" })
  );
  if (result.type !== "ready") throw new Error();
  expect(result.covered).toBe(2);
  expect(await readFile(ready, "utf8")).toBe(result.catalogJson);
  expect((await stat(ready)).mode & 0o077).toBe(0);
  expect(await readFile(queue, "utf8")).toBe("old");
  expect(await readFile(join(root, "private-one.txt"), "utf8")).toBe(a);
  await expect(
    factory.run({ action: "proof", card: "auto-b1-d0-t1", version: "0.0.0" })
  ).rejects.toThrow("Stale");
});
it("never replaces a complete catalog with a partially unreadable batch or unsupported input", async () => {
  const { queue, root, ready, put } = await fixture();
  await writeFile(ready, "previous");
  await put("blank", "");
  const result = await produceLibrary(root);
  expect(result.failed).toBe(1);
  await expect(writeReady(queue, root, result)).rejects.toThrow();
  expect(await readFile(ready, "utf8")).toBe("previous");
  await expect(produceLibrary("relative")).rejects.toThrow();
});
