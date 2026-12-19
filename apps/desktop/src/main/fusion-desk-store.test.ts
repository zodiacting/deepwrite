import { randomUUID } from "node:crypto";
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
import { afterEach, expect, it } from "vitest";
import {
  DeskQueueSchema,
  DeskRequestSchema,
  type DeskSignal,
  type DeskResponse
} from "@maomaoxiezuo/contracts";
import { readLongBookAnalysisSource } from "../extras/agents/sources/long-book-source-reader";
import { FusionDeskStore, editionId } from "./fusion-desk-store";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});
const quote = "他把最后一张车票让给了对手。";
const text = `🌙${quote}他留在空站台。`;
const signal: DeskSignal = {
  start: 1,
  length: [...quote].length,
  kind: "bond",
  event: "让票",
  appeal: "他为何让路",
  setup: "只剩一个位置",
  payoff: "选择自己留下",
  focus: "主动让出稀缺资源使敌人欠债",
  follow: "对方将如何偿还？"
};
function snapshot(result: DeskResponse) {
  if (result.type !== "queue") throw new Error();
  return result.queue;
}
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "fusion-desk-"));
  roots.push(dir);
  const root = join(dir, "books"),
    file = join(dir, "desk.queue.json"),
    name = "fiction.txt",
    path = join(root, name);
  await mkdir(root);
  await writeFile(
    path,
    `第一章 桥\n${text}\n第二章 河\n守夜人从未见过他的脸。`
  );
  const source = await readLongBookAnalysisSource("txt", path),
    id = editionId(source),
    head = randomUUID();
  const pages = source.chapters.map((c) => ({
    order: c.order,
    chapter: c.title,
    offset: 0,
    length: [...c.text].length
  }));
  const queue = DeskQueueSchema.parse({
    version: 1,
    head,
    books: [
      {
        id,
        name,
        chapters: 2,
        total: 2,
        pages,
        completed: 0,
        deep: false,
        findings: [
          { ...signal, origin: "note", ordinal: 0, verdict: "pending" }
        ]
      }
    ]
  });
  await writeFile(file, JSON.stringify(queue), { mode: 0o600 });
  const store = new FusionDeskStore(file, root);
  const append = {
    action: "append",
    id,
    head,
    ordinal: 0,
    signal,
    shelfKey: "a".repeat(64)
  } as const;
  return { root, dir, file, path, id, head, store, queue, append };
}
it("keeps notes separate, resumes, rejects stale writes and requires depth approval", async () => {
  const { store, root, file, id, head, append } = await fixture();
  expect(await store.run({ action: "page", head, id, ordinal: 0 })).toEqual({
    type: "page",
    content: text
  });
  await expect(
    store.run({ action: "page", head, id, ordinal: 1 })
  ).rejects.toThrow();
  const first = snapshot(await store.run(append));
  expect(first.books[0]?.findings.map((f) => f.origin)).toEqual([
    "note",
    "model"
  ]);
  const reopened = new FusionDeskStore(file, root);
  expect(snapshot(await reopened.run({ action: "list" }))).toEqual(first);
  await expect(store.run(append)).rejects.toThrow(/Stale/);
  await expect(
    store.run({ ...append, ordinal: 1, head: first.head, signal: null })
  ).rejects.toThrow();
  const second = snapshot(
    await reopened.run({ action: "deep", id, head: first.head, enabled: true })
  );
  const last = snapshot(
    await store.run({ ...append, head: second.head, ordinal: 1, signal: null })
  );
  expect(last.books[0]?.completed).toBe(2);
  expect(await readFile(file, "utf8")).not.toContain(quote);
});
it("exports only kept passages into a new private unapproved draft and rechecks the edition", async () => {
  const { store, id, head, path, dir } = await fixture();
  await expect(store.run({ action: "export", head })).rejects.toThrow(/Empty/);
  const review = {
    action: "verdict",
    id,
    head,
    ordinal: 0,
    origin: "note",
    verdict: "keep"
  } as const;
  const q = snapshot(await store.run(review));
  const result = await store.run({ action: "export", head: q.head });
  if (result.type !== "export") throw new Error();
  const draft = join(dir, result.name);
  const { candidates } = JSON.parse(await readFile(draft, "utf8"));
  expect(candidates).toHaveLength(1);
  expect(candidates[0].workId).not.toContain(id.slice(0, 24));
  expect(candidates[0]).toMatchObject({
    file: path,
    quote,
    excerpt: text,
    chapterOrder: 1,
    title: "",
    author: "",
    approval: "",
    reviewer: "",
    rightsReference: "",
    publicDistribution: false
  });
  if (process.platform !== "win32")
    expect((await stat(draft)).mode & 0o777).toBe(0o600);
  await writeFile(path, (await readFile(path, "utf8")) + "换稿");
  await expect(store.run({ action: "export", head: q.head })).rejects.toThrow(
    /changed/
  );
  await expect(store.run({ ...review, head: q.head })).rejects.toThrow(
    /changed/
  );
  await expect(
    store.run({ action: "page", id, head: q.head, ordinal: 0 })
  ).rejects.toThrow(/changed/);
});
it("rejects injected paths, repeated cursors, out-of-page evidence and source links", async () => {
  const { dir, path, store, append, queue } = await fixture();
  expect(DeskRequestSchema.safeParse({ ...append, path }).success).toBe(false);
  expect(
    DeskRequestSchema.safeParse({
      action: "export",
      head: append.head,
      publicDistribution: true
    }).success
  ).toBe(false);
  const b = queue.books[0]!;
  for (const name of ["../abc.txt", "/abc.txt", "x\\abc.txt"])
    expect(
      DeskQueueSchema.safeParse({ ...queue, books: [{ ...b, name }] }).success
    ).toBe(false);
  expect(
    DeskQueueSchema.safeParse({
      ...queue,
      books: [{ ...b, pages: [b.pages[0], b.pages[0]] }]
    }).success
  ).toBe(false);
  await expect(
    store.run({ ...append, signal: { ...signal, start: 200 } })
  ).rejects.toThrow();
  await expect(
    store.run({ ...append, signal: { ...signal, focus: quote } })
  ).rejects.toThrow();
  if (process.platform !== "win32") {
    const alternate = join(dir, "elsewhere.txt");
    await writeFile(alternate, await readFile(path));
    await rm(path);
    await symlink(alternate, path);
    await expect(store.run(append)).rejects.toThrow();
  }
  expect(snapshot(await store.run({ action: "list" }))).toEqual(queue);
});
