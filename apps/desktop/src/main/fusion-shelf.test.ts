import { expect, it } from "vitest";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  FactoryRequestSchema,
  FusionShelfSchema,
  FusionCaseCatalogSchema
} from "@maomaoxiezuo/contracts";
import { buildShelf, saveShelf, sourceProof } from "./fusion-shelf";
import { produceLibrary } from "./fusion-factory";
import resource from "../../../../resources/creative-library/source-shelf.json";
it("has at least one real passage per stage for every bundled work", () => {
  const { cases } = FusionShelfSchema.parse(resource);
  expect(FusionCaseCatalogSchema.safeParse(resource).success).toBe(false);
  const works = new Set(cases.map((c) => c.workId));
  expect(works.size).toBe(45);
  expect(cases).toHaveLength(733);
  expect(new Set(cases.map((c) => c.focus)).size).toBe(cases.length);
  for (const key of works) {
    const rows = cases.filter((c) => c.workId === key);
    expect(rows.slice(0, 3).map((c) => c.origin?.stage)).toEqual([
      "early",
      "middle",
      "late"
    ]);
    expect(rows.length).toBeGreaterThanOrEqual(10);
    expect(new Set(rows.map((c) => c.origin?.chapterIndex)).size).toBe(
      rows.length
    );
    expect(rows.filter((c) => c.origin?.premise)).toHaveLength(1);
    for (const c of rows) {
      expect(c.origin?.keep).toBeTruthy();
      expect(c.quote).toBe(c.excerpt);
      expect(c.origin?.automatic).toBe(false);
      expect(
        FactoryRequestSchema.safeParse({
          action: "proof",
          card: c.id,
          version: "1.0.0"
        }).success
      ).toBe(true);
    }
  }
});
it("generates distinct private cues for unseen editions, preserves code points and rejects changed manuscripts", async () => {
  const root = await mkdtemp(join(tmpdir(), "source-"));
  const out = await mkdtemp(join(tmpdir(), "projection-"));
  try {
    const path = join(root, "sample.txt");
    const body =
      "第1章 出门\n🌧下乡名额只剩最后一个，他当众答应出发。\n第2章 当铺\n嫁妆换了什么？他签了字才肯答。\n第3章 来访\n我有军功，为何要我放弃机会？";
    await writeFile(path, body);
    const run = await produceLibrary(root);
    const shelf = buildShelf(run.sources, "1.0.1")!;
    expect(shelf.cases.length).toBeGreaterThanOrEqual(2);
    for (const c of shelf.cases) {
      expect(c.origin?.automatic).toBe(true);
      expect((await sourceProof(root, run.sources, c.id)).hit).toBe(c.quote);
      expect(JSON.stringify(run.catalog)).not.toContain(c.quote);
    }
    await saveShelf(join(out, "trial.queue.json"), root, shelf);
    expect(
      JSON.parse(await readFile(join(out, "trial.sources.json"), "utf8"))
    ).toEqual(shelf);
    await writeFile(path, body + "换稿");
    await expect(
      sourceProof(root, run.sources, shelf.cases[0]!.id)
    ).rejects.toThrow("Changed");
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(out, { recursive: true, force: true });
  }
});
it("preserves a chapter beyond the former 200 limit, verifies both sides and refuses cross-edition links", async () => {
  const root = await mkdtemp(join(tmpdir(), "chapters-"));
  try {
    const content = Array.from(
      { length: 205 },
      (_, i) =>
        `第${i + 1}章 场景${i + 1}\n🌊\n${i === 0 ? "必须把这份婚约还给老爷子。" : i === 204 ? "为了一份婚约，他宁可放弃自己的全部财产。" : `如今只要在这里等上${i}天，就能得到这笔钱。`}`
    ).join("\n");
    await writeFile(join(root, "fresh.txt"), content);
    const run = await produceLibrary(root);
    const shelf = run.shelf!;
    expect(shelf.cases).toHaveLength(205);
    expect(FusionCaseCatalogSchema.safeParse(shelf).success).toBe(false);
    const last = shelf.cases.at(-1)!;
    expect(last.origin?.echo?.anchor).toBe("婚约");
    for (const c of [last, shelf.cases[0]!]) {
      expect((await sourceProof(root, run.sources, c.id)).hit).toBe(c.quote);
      expect(
        FactoryRequestSchema.safeParse({
          action: "proof",
          card: c.id,
          version: shelf.version
        }).success
      ).toBe(true);
    }
    const invalid = structuredClone(shelf);
    invalid.cases.at(-1)!.origin!.echo!.prior = last.id;
    expect(FusionShelfSchema.safeParse(invalid).success).toBe(false);
    invalid.cases.at(-1)!.origin!.echo!.prior = shelf.cases[1]!.id;
    expect(FusionShelfSchema.safeParse(invalid).success).toBe(false);
    const prior = invalid.cases[0]!;
    prior.workId = "src-00000000000000000000";
    prior.id = prior.workId + "-c0-0";
    prior.title = "Other";
    invalid.cases.at(-1)!.origin!.echo!.prior = prior.id;
    expect(FusionShelfSchema.safeParse(invalid).success).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("keeps bounded devices and time direction for new editions, not private character names", async () => {
  const root = await mkdtemp(join(tmpdir(), "motif-"));
  try {
    await writeFile(
      join(root, "new.txt"),
      "第1章 意外\n沈阿九的系统迟到二十年才触发任务奖励。\n第2章 决定\n她决定把婚约还给对方。 "
    );
    const run = await produceLibrary(root);
    expect(run.shelf?.cases.map((c) => c.origin?.keep)).toEqual([
      "系统、迟到二十年",
      "婚约"
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
