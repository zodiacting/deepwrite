import { afterEach, expect, it, vi } from "vitest";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  stat,
  rm,
  symlink
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FactoryResponseSchema,
  StoryRecordSchema,
  StoryReplySchema
} from "@maomaoxiezuo/contracts";
import { FusionFactory } from "./fusion-factory";
import bundle from "../../../../resources/creative-library/ready.json";
const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0))
    await rm(dir, { recursive: true, force: true });
});
async function scan(factory: FusionFactory) {
  await factory.run({ action: "produce" });
  return vi.waitFor(async () => {
    const r = FactoryResponseSchema.parse(
      await factory.run({ action: "status" })
    );
    if (r.type !== "ready") throw new Error();
    return r;
  });
}
const shelfKey = "a".repeat(64);
async function fixture(limit = 1, books = 3) {
  const dir = await mkdtemp(join(tmpdir(), "fusion-stories-"));
  dirs.push(dir);
  const root = join(dir, "books"),
    queue = join(dir, "test.queue.json"),
    file = join(dir, "test.semantic.json"),
    ready = join(dir, "test.ready.json");
  await mkdir(root);
  const content = (n: number) =>
    `第一章 村头\n第${n}笔工钱早被别人代领了，她伸手要回凭据。转正名额给了他，他当众离席。${"这时屋里的人渐渐到齐。".repeat(20)}末班车驶出镇子时她才回到家。`;
  const path = (n: number) => join(root, `private-source-${n}.txt`);
  for (let n = 0; n < books; n++) await writeFile(path(n), content(n));
  const factory = new FusionFactory(queue, root, limit);
  const out = await scan(factory);
  const version = JSON.parse(out.catalogJson).version as string;
  const next = { action: "storyNext", version, shelfKey } as const;
  async function lease(current = version) {
    const task = FactoryResponseSchema.parse(
      await factory.run({ ...next, version: current })
    );
    if (task.type !== "storyTask") throw new Error();
    const result = StoryReplySchema.parse({
      story: { ...bundle.stories[0], route: undefined, genre: task.genre },
      sources: task.excerpts.map((text) => ({
        first: text.slice(0, 12),
        last: text.slice(-12)
      }))
    });
    return {
      action: "storySubmit",
      shelfKey,
      version: current,
      task: task.task,
      result
    } as const;
  }
  return {
    root,
    queue,
    ready,
    path,
    content,
    file,
    factory,
    lease,
    next,
    version,
    out
  };
}
it("leases three different books, checkpoints separately, recovers and rechecks each edition on demand", async () => {
  const {
    root,
    queue,
    ready,
    file,
    path,
    content,
    factory,
    lease,
    next,
    version
  } = await fixture();
  const submission = await lease();
  await expect(
    factory.run({ ...submission, shelfKey: "b".repeat(64) })
  ).rejects.toThrow();
  const done = await factory.run(submission);
  if (done.type !== "ready") throw new Error();
  expect(done.aiLimit).toBe(0);
  const data = await readFile(ready, "utf8");
  expect(data).toBe(done.catalogJson);
  expect(data).not.toMatch(/private-source|digest|sources|末班车|凭据/);
  const records = StoryRecordSchema.array().parse(
    JSON.parse(await readFile(file, "utf8"))
  );
  expect(records).toHaveLength(1);
  expect((await stat(file)).mode & 0o077).toBe(0);
  expect(JSON.parse(data).stories).toEqual([submission.result.story]);
  const again = new FusionFactory(queue, root, 3);
  const loaded = await scan(again);
  expect(loaded.aiLimit).toBe(0);
  expect(JSON.parse(loaded.catalogJson).stories).toEqual([
    submission.result.story
  ]);
  await expect(factory.run(submission)).rejects.toThrow();
  expect((await factory.run(next)).type).toBe("ready");
  const proof = { action: "proof", version, card: "story-0-1" } as const;
  expect(await factory.run(proof)).toMatchObject({
    type: "proof",
    name: "private-source-1.txt",
    hit: expect.stringContaining("第1笔")
  });
  await writeFile(path(1), content(1) + "修订。");
  await expect(factory.run(proof)).rejects.toThrow("Changed");
  const changed = await scan(again);
  expect(changed.excluded).toBe(1);
  expect(JSON.parse(changed.catalogJson).stories).toBeUndefined();
});
it.each(["missing", "reversed", "duplicate", "verbatim", "skip"])(
  "discards %s evidence and enforces the process budget across rescans",
  async (kind) => {
    const { factory, lease, next, ready } = await fixture(1, 6);
    const task = await lease();
    const anchor = task.result.sources[0]!;
    if (kind === "missing") anchor.first = "这是不存在的情节";
    if (kind === "reversed")
      [anchor.first, anchor.last] = [anchor.last, anchor.first];
    if (kind === "duplicate") anchor.first = "这时屋里的人渐渐到齐";
    if (kind === "verbatim")
      task.result.story.hook += "末班车，驶出镇子时她才回到家";
    const old = await readFile(ready, "utf8");
    expect(
      await factory.run({
        ...task,
        result: kind === "skip" ? null : task.result
      })
    ).toMatchObject({ type: "ready", excluded: 1, aiLimit: 0 });
    expect(await readFile(ready, "utf8")).toBe(old);
    expect((await factory.run(next)).type).toBe("ready");
    expect((await scan(factory)).aiLimit).toBe(0);
  }
);
it("does not start on an invalid or absent quota or without a triple", async () => {
  for (const [limit, count] of [
    [0, 3],
    [31, 3],
    [2, 2]
  ] as const) {
    const { factory, next } = await fixture(limit, count);
    expect((await factory.run(next)).type).toBe("ready");
  }
});
it("refuses stale leases and conflicting sidecars, preserving the previous complete output", async () => {
  const { factory, lease, ready, file, path } = await fixture(3);
  const task = await lease();
  const second = await scan(factory);
  await expect(factory.run(task)).rejects.toThrow();
  const fresh = await lease(JSON.parse(second.catalogJson).version);
  const old = await readFile(ready, "utf8");
  await symlink(path(0), file);
  await expect(factory.run(fresh)).rejects.toThrow();
  expect(await readFile(ready, "utf8")).toEqual(old);
});

it("supports semantic-only books without inventing keyword cards or overwriting the last catalog with empty material", async () => {
  const { path, ready, lease, factory } = await fixture(2);
  for (let i = 0; i < 3; i++)
    await writeFile(
      path(i),
      `第一章 小镇\n第${i}个早晨的邮筒是空的。${"路口的小店还亮着灯。".repeat(22)}店主把他的那封信压在了抽屉里。`
    );
  const old = await readFile(ready, "utf8");
  const waiting = await scan(factory);
  expect(waiting.catalogJson).toBe("");
  expect(await readFile(ready, "utf8")).toBe(old);
  const done = await factory.run(await lease(waiting.version));
  if (done.type !== "ready") throw new Error();
  expect(JSON.parse(done.catalogJson).stories).toHaveLength(1);
  expect(JSON.parse(done.catalogJson).cards).toHaveLength(0);
  expect((await scan(factory)).catalogJson).not.toBe("");
});

it("builds long routes from separate middle and late chapters, repairs broken indexes and invalidates changed editions", async () => {
  const { queue, root, path, ready, file } = await fixture();
  for (let i = 0; i < 3; i++)
    await writeFile(
      path(i),
      Array.from(
        { length: 12 },
        (_, j) =>
          `第${j + 1}章 新路\n第${i}个住户的第${j}次旅程${"远处海边有一只飞鸟。".repeat(20)}${j === 5 ? "中段才发现被调换的船票" : j === 9 ? "后段才得知当年的全部真相" : j === 11 ? "连载暂停并未完结" : "日记结尾记下了出发的时刻"}`
      ).join("\n")
    );
  const encode = vi.fn(async (texts: string[]) =>
    texts.map((text, i) => [
      i,
      0,
      [...text].length,
      i - 1,
      i ? 6500 : 0,
      ...Array.from({ length: 12 }, (_, id) =>
        (i === 5 ? 2 : i === 9 ? 5 : i) === id
          ? i === 5 || i === 9
            ? 9900
            : 7300
          : 6000
      )
    ])
  );
  const factory = new FusionFactory(queue, root, 3, encode);
  const first = await scan(factory);
  expect(first.index).toMatchObject({ books: 3, windows: 36, failed: 0 });
  expect(encode).toHaveBeenCalledTimes(3);
  expect(JSON.parse(first.catalogJson).rhythms).toHaveLength(3);
  const task = FactoryResponseSchema.parse(
    await factory.run({ action: "storyNext", version: first.version, shelfKey })
  );
  if (task.type !== "storyTask") throw new Error();
  expect(task.stages).toHaveLength(3);
  for (const row of task.stages!) {
    expect(row.middle).toContain("中段才");
    expect(row.late).toContain("后段才");
    expect(row.tail).toContain("未完结");
  }
  const result = StoryReplySchema.parse({
    story: { ...bundle.stories[0], genre: task.genre },
    sources: task.excerpts.map((t) => ({
      first: t.slice(0, 10),
      last: t.slice(-10)
    }))
  });
  const done = await factory.run({
    action: "storySubmit",
    version: first.version,
    shelfKey,
    task: task.task,
    result
  });
  expect(done).toMatchObject({ type: "ready", index: { routes: 1 } });
  const privateData = JSON.parse(await readFile(file, "utf8"));
  const source = privateData[0].sources[0];
  expect(await readFile(ready, "utf8")).not.toMatch(
    /后段才|中段才|飞鸟|私有|digest|evidence/
  );
  const again = await scan(factory);
  expect(again.aiLimit).toBe(0);
  expect(encode).toHaveBeenCalledTimes(3);
  expect(
    await factory.run({
      action: "proof",
      version: again.version,
      card: "story-0-0-late"
    })
  ).toMatchObject({ type: "proof", hit: expect.stringContaining("后段才") });
  await writeFile(
    queue.replace(".queue.json", ".index-v1/") + source.digest + ".json",
    "{}"
  );
  expect((await scan(factory)).index?.routes).toBe(1);
  expect(encode).toHaveBeenCalledTimes(4);
  delete privateData[0].story.route;
  await writeFile(file, JSON.stringify(privateData));
  expect((await scan(factory)).aiLimit).toBeGreaterThan(0);
  await writeFile(
    path(0),
    (await readFile(path(0), "utf8")).replace("后段才", "换稿后")
  );
  expect((await scan(factory)).excluded).toBe(1);
  expect(encode).toHaveBeenCalledTimes(5);
});
