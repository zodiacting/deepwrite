import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { FusionLibraryStore } from "./fusion-library-store";

const roots: string[] = [];
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "fusion-library-"));
  roots.push(root);
  const key = "OS-key-only-for-test";
  const cipher = {
    async encrypt(value: string) {
      return Buffer.from(value.split("").reverse().join("") + key);
    },
    async decrypt(value: Buffer) {
      const raw = value.toString();
      if (!raw.endsWith(key)) throw new Error("wrong test key");
      return raw.slice(0, -key.length).split("").reverse().join("");
    }
  };
  return { root, cipher };
}
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});

it("persists encrypted private and per-book shelves across store instances, isolated by account", async () => {
  const { root, cipher } = await fixture();
  const first = new FusionLibraryStore(root, "author-a", cipher);
  await Promise.all([
    first.save({
      scope: "personal",
      bookId: "longbook_one",
      text: "自己的创作机制"
    }),
    first.save({ scope: "book", bookId: "longbook_one", text: "只属于甲书" }),
    first.save({ scope: "book", bookId: "longbook_two", text: "只属于乙书" })
  ]);
  const contents = await readFile(first.filePath, "utf8");
  expect(contents).not.toContain("自己的创作机制");
  expect(contents).not.toContain("只属于甲书");

  const reopened = new FusionLibraryStore(root, "author-a", cipher);
  expect(await reopened.list()).toEqual({
    version: 1,
    personal: ["自己的创作机制"],
    books: {
      longbook_one: ["只属于甲书"],
      longbook_two: ["只属于乙书"]
    }
  });
  expect(await new FusionLibraryStore(root, "author-b", cipher).list()).toEqual(
    {
      version: 1,
      personal: [],
      books: {}
    }
  );
  await reopened.remove({
    scope: "book",
    bookId: "longbook_one",
    text: "只属于甲书"
  });
  expect((await reopened.list()).books).toEqual({
    longbook_two: ["只属于乙书"]
  });
});

it("keeps account directory storage scoped and fails closed on corrupt private data", async () => {
  const { root } = await fixture();
  const one = new FusionLibraryStore(root, "portal-user-one");
  await one.save({
    scope: "personal",
    bookId: "longbook_one",
    text: "门户私有收藏"
  });
  expect(
    (await new FusionLibraryStore(root, "portal-user-two").list()).personal
  ).toEqual([]);
  expect((await readFile(one.filePath, "utf8")).includes("门户私有收藏")).toBe(
    true
  );
  await (
    await import("node:fs/promises")
  ).writeFile(one.filePath, '{"version":1,"encrypted":false,"snapshot":{}}');
  await expect(one.list()).rejects.toThrow();
  await expect(
    one.save({ scope: "personal", bookId: "longbook_one", text: "不要覆盖" })
  ).rejects.toThrow();
});

it("enforces bounds and treats deletion as a no-op when the note is absent", async () => {
  const { root } = await fixture();
  const store = new FusionLibraryStore(root, "author");
  await expect(
    store.save({ scope: "book", bookId: "x", text: "bad id" })
  ).rejects.toThrow();
  await expect(
    store.save({
      scope: "personal",
      bookId: "longbook_one",
      text: "甲".repeat(241)
    })
  ).rejects.toThrow();
  expect(
    await store.remove({
      scope: "personal",
      bookId: "longbook_one",
      text: "不存在"
    })
  ).toEqual({
    version: 1,
    personal: [],
    books: {}
  });
});

const plan = {
  title: "我的第一本书",
  genre: "历史权谋",
  synopsis: "主角替仇家守住一个谎言。",
  hook: "每救一人就多一名证人",
  elements: "喜剧与博弈",
  relationships: "盟友是唯一证人",
  conflict: "说谎保人",
  opening: "一、救人\n二、作证\n三、改口",
  arc: "试".repeat(7500),
  questions: "谁在撒谎？"
};

it("persists immutable branches apart from legacy notes and refuses cross-account changes", async () => {
  const { root, cipher } = await fixture();
  const first = new FusionLibraryStore(root, "a", cipher);
  await first.save({ scope: "personal", bookId: "book-old", text: "旧笔记" });
  const before = await readFile(first.filePath, "utf8");
  const { shelfKey } = await first.listIdeas();
  const input = { action: "create", shelfKey, draft: plan };
  const [one, duplicate] = await Promise.all([
    first.changeIdea(input),
    first.changeIdea(input)
  ]);
  expect([one.status, duplicate.status].sort()).toEqual(["duplicate", "saved"]);
  const idea = one.shelf.ideas[0]!;
  const base = idea.versions[0]!.id;
  const append = {
    action: "append",
    shelfKey,
    ideaId: idea.id,
    parentId: base,
    expectedHead: base,
    draft: { ...plan, title: "第二版" }
  };
  const result = await first.changeIdea(append);
  const head = result.shelf.ideas[0]!.versions[1]!.id;
  const fork = await first.changeIdea({
    ...append,
    expectedHead: head,
    draft: { ...plan, title: "第三版" }
  });
  expect(fork.shelf.ideas[0]!.versions.map((v) => v.parentId)).toEqual([
    null,
    base,
    base
  ]);
  expect(await new FusionLibraryStore(root, "a", cipher).listIdeas()).toEqual(
    fork.shelf
  );
  expect(await readFile(first.ideasPath, "utf8")).not.toContain(plan.title);
  expect(await readFile(first.filePath, "utf8")).toEqual(before);
  const other = new FusionLibraryStore(root, "b", cipher);
  expect((await other.listIdeas()).ideas).toEqual([]);
  await expect(other.changeIdea(input)).rejects.toThrow("账号");
  expect((await other.listIdeas()).ideas).toEqual([]);
  await expect(
    first.changeIdea({ ...input, draft: { ...plan, rawChat: "secret" } })
  ).rejects.toThrow();
  await expect(
    first.changeIdea({ ...input, draft: { ...plan, arc: "x".repeat(12001) } })
  ).rejects.toThrow();
});

it("serializes competing edits and rejects stale deletes, unknown parents, and resurrection", async () => {
  const { root } = await fixture();
  const first = new FusionLibraryStore(root, "author");
  const second = new FusionLibraryStore(root, "author");
  const { shelfKey } = await first.listIdeas();
  const { shelf } = await first.changeIdea({
    action: "create",
    shelfKey,
    draft: plan
  });
  const idea = shelf.ideas[0]!;
  const expectedHead = idea.versions[0]!.id;
  const append = {
    action: "append",
    shelfKey,
    ideaId: idea.id,
    parentId: expectedHead,
    expectedHead,
    draft: { ...plan, hook: "一起破案" }
  };
  expect(
    (await first.changeIdea({ ...append, parentId: idea.id })).status
  ).toBe("conflict");
  const results = await Promise.all([
    first.changeIdea(append),
    second.changeIdea({ ...append, draft: { ...plan, hook: "另一个方向" } })
  ]);
  expect(results.map((r) => r.status).sort()).toEqual(["conflict", "saved"]);
  const remove = { action: "delete", shelfKey, ideaId: idea.id, expectedHead };
  expect((await second.changeIdea(remove)).status).toBe("conflict");
  const versions = (await first.listIdeas()).ideas[0]!.versions;
  expect(versions).toHaveLength(2);
  expect(versions[0]!.draft).toEqual(plan);
  expect(
    (await second.changeIdea({ ...remove, expectedHead: versions[1]!.id }))
      .status
  ).toBe("deleted");
  expect((await first.changeIdea(append)).status).toBe("conflict");
  expect((await first.listIdeas()).ideas).toEqual([]);
});

const decisions = [
  { topic: "女主", text: "精于账目的小掌柜", status: "confirmed" },
  { topic: "来历", text: "原生古人", status: "confirmed" },
  { topic: "来历", text: "重生", status: "alternative" },
  { topic: "能力", text: "读心术", status: "rejected" },
  { topic: "婚约", text: "是否退婚", status: "pending" }
];
it("writes both routes atomically from one old version and inherits reviewed decisions on a normal edit", async () => {
  const { root, cipher } = await fixture();
  const store = new FusionLibraryStore(root, "a", cipher);
  const { shelfKey } = await store.listIdeas();
  const draft = { ...plan, synopsis: "小掌柜重生了" };
  const original = (
    await store.changeIdea({ action: "create", shelfKey, draft })
  ).shelf.ideas[0]!;
  const parent = original.versions[0]!;
  const append = {
    action: "append",
    shelfKey,
    ideaId: original.id,
    parentId: parent.id,
    expectedHead: parent.id,
    decisions,
    draft: { ...draft, synopsis: "小掌柜是原生古人" },
    branchIndex: 2
  };
  const { shelf } = await store.changeIdea(append);
  const versions = shelf.ideas[0]!.versions;
  expect(versions).toHaveLength(3);
  expect(versions[0]).toEqual(parent);
  expect(versions[1]).toMatchObject({
    parentId: parent.id,
    draft,
    decisions: decisions.map((d, i) =>
      i === 2
        ? { ...d, status: "confirmed" }
        : i === 1
          ? { ...d, status: "alternative" }
          : d
    )
  });
  expect(versions[2]).toMatchObject({
    parentId: parent.id,
    draft: append.draft,
    decisions
  });
  expect((await store.changeIdea(append)).status).toBe("conflict");
  expect(await new FusionLibraryStore(root, "a", cipher).listIdeas()).toEqual(
    shelf
  );
  expect(
    (await new FusionLibraryStore(root, "b", cipher).listIdeas()).ideas
  ).toEqual([]);
  expect(await readFile(store.ideasPath, "utf8")).not.toContain(
    "精于账目的小掌柜"
  );
  const next = {
    action: "append",
    shelfKey,
    ideaId: original.id,
    parentId: versions[2]!.id,
    expectedHead: versions[2]!.id,
    draft: { ...append.draft, hook: "新的开篇" }
  };
  const updated = (await store.changeIdea(next)).shelf.ideas[0]!.versions.at(
    -1
  )!;
  expect(updated.decisions).toEqual(decisions);
  const memoryOnly = {
    ...next,
    parentId: updated.id,
    expectedHead: updated.id,
    decisions: decisions.slice(0, 4)
  };
  const result = await store.changeIdea(memoryOnly);
  expect(result.status).toBe("saved");
  const head = result.shelf.ideas[0]!.versions.at(-1)!.id;
  expect(
    (await store.changeIdea({ ...memoryOnly, expectedHead: head })).status
  ).toBe("duplicate");
  expect(
    (
      await store.changeIdea({
        ...memoryOnly,
        decisions: [],
        expectedHead: head
      })
    ).shelf.ideas[0]!.versions.at(-1)?.decisions
  ).toBeUndefined();
});
it("rejects invalid alternatives, contradictory confirmations, unreviewed metadata and over-capacity forks with no partial write", async () => {
  const { root, cipher } = await fixture();
  const store = new FusionLibraryStore(root, "a", cipher);
  const { shelfKey } = await store.listIdeas();
  const { shelf } = await store.changeIdea({
    action: "create",
    shelfKey,
    draft: plan
  });
  const idea = shelf.ideas[0]!;
  const parentId = idea.versions[0]!.id;
  const append = {
    action: "append",
    shelfKey,
    ideaId: idea.id,
    parentId,
    expectedHead: parentId,
    draft: plan,
    decisions,
    branchIndex: 2
  };
  for (const bad of [
    { branchIndex: 0 },
    { branchIndex: 7 },
    { decisions: [...decisions, { ...decisions[0], quote: "完整聊天" }] },
    {
      decisions: [
        ...decisions,
        { topic: "来 历", text: "穿越", status: "confirmed" }
      ]
    },
    { decisions: [...decisions, { ...decisions[2], status: "rejected" }] }
  ]) {
    await expect(store.changeIdea({ ...append, ...bad })).rejects.toThrow();
  }
  expect(await store.listIdeas()).toEqual(shelf);
  for (let i = 0; i < 98; i++)
    idea.versions.push({
      id: crypto.randomUUID(),
      parentId,
      savedAt: i + 10,
      draft: { ...plan, title: `测试${i}` }
    });
  vi.spyOn(
    store as unknown as { readIdeas: () => Promise<typeof shelf> },
    "readIdeas"
  ).mockResolvedValueOnce(shelf);
  expect(
    (
      await store.changeIdea({
        ...append,
        expectedHead: idea.versions.at(-1)!.id
      })
    ).status
  ).toBe("full");
  expect(idea.versions).toHaveLength(99);
  expect((await store.listIdeas()).ideas[0]!.versions).toHaveLength(1);
});

it("saves only versioned private progress, rejects stale writers and never revives a cleared checkpoint", async () => {
  const { root, cipher } = await fixture();
  const store = new FusionLibraryStore(root, "author-a", cipher);
  const shelfKey = (await store.listIdeas()).shelfKey;
  const read = {
    shelfKey,
    action: "read",
    sourceId: "saved_1",
    fingerprint: "f".repeat(64),
    revision: "V1"
  };
  const empty = await store.progress(read);
  const append = {
    ...read,
    action: "append",
    ordinal: 0,
    expectedHead: null,
    finding: {
      kind: "stakes",
      event: "甲书选择",
      appeal: "押上未来",
      focus: "救人必须放弃退路",
      start: 5,
      length: 14
    }
  };
  await expect(
    store.progress({
      ...append,
      finding: { ...append.finding, quote: "不应持久化引文" }
    })
  ).rejects.toThrow();
  await expect(store.progress({ ...append, ordinal: 1 })).rejects.toThrow();
  const results = await Promise.allSettled([
    store.progress(append),
    store.progress(append)
  ]);
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const reopened = new FusionLibraryStore(root, "author-a", cipher);
  const saved = await reopened.progress(read);
  expect(saved.completed).toBe(1);
  expect(saved.findings).toEqual([{ ...append.finding, ordinal: 0 }]);
  const { readdir } = await import("node:fs/promises");
  const { dirname } = await import("node:path");
  const dir = dirname(store.ideasPath);
  const path = join(
    dir,
    (await readdir(dir)).find((s) => s.endsWith(".progress.json"))!
  );
  const disk = await readFile(path, "utf8");
  expect(disk).not.toContain("押上未来");
  expect(JSON.parse(disk).encrypted).toBe(true);
  for (const change of [
    { revision: "V2" },
    { fingerprint: "b".repeat(64) },
    { sourceId: "saved_2" }
  ])
    expect(await store.progress({ ...read, ...change })).toEqual(empty);
  const other = new FusionLibraryStore(root, "author-b", cipher);
  await expect(other.progress(read)).rejects.toThrow();
  const next = await reopened.progress({
    ...append,
    ordinal: 1,
    finding: null,
    expectedHead: saved.head
  });
  expect(next.completed).toBe(2);
  expect(next.findings).toHaveLength(1);
  await expect(
    store.progress({ ...read, action: "clear", expectedHead: saved.head })
  ).rejects.toThrow();
  const cleared = await store.progress({
    ...read,
    action: "clear",
    expectedHead: next.head
  });
  expect(cleared.completed).toBe(0);
  expect(cleared.head).not.toBeNull();
  await expect(reopened.progress(append)).rejects.toThrow();
});
