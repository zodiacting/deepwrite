import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, expect, it } from "vitest";
import { FusionCaseCatalogSchema } from "../packages/contracts/src/fusion-cases.ts";
import {
  prepareCases,
  reviewCases
} from "../scripts/maomao-release/prepare-fusion-cases.mjs";
import { publicationObjects } from "../scripts/maomao-release/publish-fusion-library-cos.mjs";

const dirs = [];
const run = promisify(execFile);
const tool = "scripts/maomao-release/prepare-fusion-cases.mjs";
const quote = "他把最后一件雨衣递给了仇人。";
const excerpt = `船快开了。${quote}站台上只剩下一把伞。`;
const text = `第一章 离开\n不可公开的另一章。\n第二章 渡口\n🌧下雨了。${excerpt}未选中段落。`;
afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "case-review-"));
  dirs.push(dir);
  const file = join(dir, "private-source.txt"),
    plan = join(dir, "review.json"),
    output = join(dir, "public.json");
  await writeFile(file, text);
  await prepareCases([file], plan);
  const data = JSON.parse(await readFile(plan, "utf8"));
  const row = data.candidates[0];
  expect(row.publicDistribution).toBe(false);
  expect(row.chapters.map((c) => c.order)).toEqual([1, 2]);
  Object.assign(row, {
    chapterOrder: 2,
    title: "末班船",
    author: "虚构署名",
    genre: "悬疑",
    excerpt,
    quote,
    event: "送雨衣",
    appeal: "谁会登船",
    setup: "只剩一件",
    payoff: "自己留下",
    focus: "让对手先享受唯一的机会",
    rightsReference: "test-only-rights",
    reviewer: "test-only-editor",
    publicDistribution: true
  });
  const save = () => writeFile(plan, JSON.stringify(data));
  await save();
  return { file, plan, row, data, save, output };
}
it("packs an approved projection only, and dry runs into a separate feed by default", async () => {
  const { plan, row, save, output } = await fixture();
  const preview = JSON.parse(
    (await run(process.execPath, [tool, "--preview", plan])).stdout
  );
  expect(preview.catalog.cases[0]).toMatchObject({
    chapter: "第二章 渡口",
    start: 5,
    excerpt,
    quote
  });
  await expect(reviewCases(plan)).rejects.toThrow("approval");
  row.approval = preview.reviews[0].reviewHash;
  await save();
  await run(process.execPath, [tool, "--pack", plan, output]);
  const bytes = await readFile(output);
  expect(JSON.parse(bytes)).toEqual(preview.catalog);
  expect(bytes.toString()).not.toMatch(
    /private-source|reviewer|test-only|approval|rightsReference|publicDistribution|不可公开|未选中段落|reviewHash/
  );
  const objects = publicationObjects(
    preview.catalog,
    bytes,
    "updates/maomaoxiezuo"
  );
  expect(objects.versionKey).toBe(
    "updates/maomaoxiezuo/creative-library/official/cases/1.0.0/catalog.json"
  );
  expect(objects.manifestKey).toMatch(/official\/cases\/manifest\.json$/);
  const { stdout } = await run(process.execPath, [
    "scripts/maomao-release/publish-fusion-library-cos.mjs",
    `--cases=${plan}`
  ]);
  expect(stdout).toContain("dry run: 1 cases");
  expect(stdout).not.toMatch(/test-only|private-source|雨衣/);
}, 15000);
it("requires independent distribution permission and a nonempty rights record and reviewer even after preview", async () => {
  const { plan, row, save } = await fixture();
  for (const [name, invalid] of [
    ["reviewer", ""],
    ["rightsReference", "  "],
    ["publicDistribution", false]
  ]) {
    const previous = row[name];
    row[name] = invalid;
    await save();
    row.approval = (await reviewCases(plan, false)).reviews[0].reviewHash;
    await save();
    await expect(reviewCases(plan)).rejects.toThrow("approval");
    row[name] = previous;
  }
});
it("invalidates signoff after edits to the edition, rights, focus or selected chapter", async () => {
  const { plan, row, data, save, file } = await fixture();
  row.approval = (await reviewCases(plan, false)).reviews[0].reviewHash;
  for (const [target, key] of [
    [data, "version"],
    [row, "focus"],
    [row, "rightsReference"],
    [row, "reviewer"]
  ]) {
    const previous = target[key];
    target[key] = key === "version" ? "1.0.1" : "已更改";
    await save();
    await expect(reviewCases(plan)).rejects.toThrow("approval");
    target[key] = previous;
  }
  await save();
  await writeFile(file, text + "新增一行");
  await expect(reviewCases(plan)).rejects.toThrow("approval");
});
it("rejects invented or ambiguous evidence, out of range chapters and duplicates", async () => {
  const { plan, row, save, file } = await fixture();
  const { catalog } = await reviewCases(plan, false);
  const one = catalog.cases[0];
  for (const other of [
    one,
    { ...one, id: "second", workId: "pretend" },
    { ...one, id: "second", title: "另一本" }
  ]) {
    expect(() =>
      FusionCaseCatalogSchema.parse({ ...catalog, cases: [one, other] })
    ).toThrow();
  }
  expect(() =>
    FusionCaseCatalogSchema.parse({ ...catalog, cases: [{ ...one, file }] })
  ).toThrow();
  for (const patch of [
    { quote: "书里没有出现的这句话。" },
    { chapterOrder: 3 },
    { focus: quote },
    { excerpt: quote + quote }
  ]) {
    Object.assign(
      row,
      { quote, excerpt, chapterOrder: 2, focus: one.focus },
      patch
    );
    await save();
    await expect(reviewCases(plan, false)).rejects.toThrow();
  }
  await writeFile(file, text + quote + quote);
  await expect(reviewCases(plan, false)).rejects.toThrow("exactly once");
  row.excerpt = excerpt;
  await save();
  await writeFile(file, text + excerpt);
  await expect(reviewCases(plan, false)).rejects.toThrow("ambiguous");
});
