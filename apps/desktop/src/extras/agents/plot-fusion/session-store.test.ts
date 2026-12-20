import {
  mkdtemp,
  rm,
  stat,
  readdir,
  readFile,
  writeFile,
  unlink,
  symlink,
  link
} from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  ExtrasAgentRunRequestSchema,
  PlotFusionSessionSchema,
  PlotFusionCommittedTurnSchema,
  type PlotTreeNode,
  type PlotFusionBlock,
  type PlotFusionSession
} from "@maomaoxiezuo/contracts";
import {
  PlotFusionSessionStore,
  deriveSentCorpusManifest,
  baseline
} from "./session-store";
import { ExtrasAgentConfigStore } from "../config-store";
import { PlotFusionSourceReader } from "./source-reader";
import { resolvePlotFusionTask, type PendingTurn } from "./task-resolution";
import { blockFor } from "./block-identity";
import { wireHistory } from "./wire";
const secure = {
  isAvailable: async () => true,
  encrypt: async (value: string) => Buffer.from(value).toString("base64"),
  decrypt: async (value: string) => Buffer.from(value, "base64").toString()
};
let root: string, store: PlotFusionSessionStore, session: PlotFusionSession;
const context = {
  getWorkspaceDirectory: async () => null,
  core: async () => {
    throw new Error("不应调用 Core");
  }
};
const reader = new PlotFusionSourceReader(context);
const preview = vi.spyOn(reader, "previewBlock");
function paste(id: string) {
  const text = `原文${id} 🏮\r\n  脚步声。`;
  return blockFor(
    {
      kind: "paste",
      pasteId: id,
      title: `故事${id}`,
      chapterLabel: "片段",
      text
    },
    `故事${id}`,
    `概要${id}`,
    text
  );
}
function node(block: PlotFusionBlock, i: number): PlotTreeNode {
  return {
    nodeId: `n${i}`,
    blockId: block.blockId,
    order: i,
    parentId: null,
    relation: "sequence",
    enabled: true,
    rawTextOverride: "inherit",
    styleAnchor: false,
    instruction: ""
  };
}
function add(id: string) {
  const b = paste(id);
  session.blocks[b.blockId] = b;
  session.tree.push(node(b, session.tree.length));
  return b;
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pf-store-"));
  store = new PlotFusionSessionStore(root, () => null, secure);
  session = await store.createSession();
  preview.mockClear();
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(root, { recursive: true, force: true });
});
async function prepare(
  message = "请继续",
  rebuildContext = false,
  contextWindow = 128000
) {
  const { sessionId, blocks, tree, includeRawText, cacheRetention } = session;
  const result = await resolvePlotFusionTask(
    store,
    reader,
    new ExtrasAgentConfigStore(root),
    ExtrasAgentRunRequestSchema.parse({
      sessionId,
      task: {
        agentId: "plot-fusion",
        profileId: "default",
        input: {
          sessionId,
          blocks,
          tree,
          includeRawText,
          cacheRetention,
          rebuildContext
        }
      },
      conversation: { message }
    }),
    { contextWindow, maxTokens: 4096 }
  );
  if (result.task.agentId !== "plot-fusion")
    throw new Error("unexpected agent");
  return {
    pending: result.plotFusionPendingTurn!,
    input: result.task.input
  };
}
async function commit(pending: PendingTurn, runId: string) {
  session = await store.commitTurn(
    session.sessionId,
    { ...pending.turn, runId, assistantContent: `  ${runId} 答复。\r\n` },
    pending.expected,
    pending.reset,
    pending.profilePromptHash
  );
}
it("freezes sorted L1 and restores exact arrays on the next day, including user overrides and append-only upgrades", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T08:00:00Z"));
  for (const key of ["D", "C", "A", "B"]) add(key);
  session.tree[0]!.rawTextOverride = "force_on";
  session.tree[1]!.rawTextOverride = "force_off";
  const first = await prepare("请写细纲");
  expect(first.input.userWireBlocks).toHaveLength(2);
  expect(first.pending.turn.injectedBlocks.map((b) => b.blockId)).toEqual(
    Object.keys(session.blocks).sort()
  );
  const corpus = first.input.userWireBlocks[0]!;
  expect(corpus).toContain("原文D");
  expect(corpus).not.toContain("原文C");
  expect(corpus).not.toContain("原文A");
  expect(preview).toHaveBeenCalledTimes(4);
  expect(JSON.stringify(first.input)).not.toContain("原文B");
  await commit(first.pending, "one");
  session.blocks[session.tree[0]!.blockId]!.charCount = 0;
  expect(session.profilePromptHash).toBe(first.pending.profilePromptHash);
  const second = await prepare();
  expect(second.input).toMatchObject({
    contextGeneration: 0,
    historyMode: "append",
    profilePromptChanged: false,
    corpusRootHash: first.input.corpusRootHash
  });
  expect(second.pending.turn.uiBadge.rawTextChars).toBe(
    first.pending.turn.uiBadge.rawTextChars
  );
  expect(second.pending.turn.uiBadge.rawTextChars).toBeGreaterThan(0);
  expect(second.input.userWireBlocks).toEqual([
    "<user_instruction>\n请继续\n</user_instruction>"
  ]);
  await commit(second.pending, "two");
  const history = wireHistory((await store.wireTurns(session))!);
  const path = join(
    root,
    "plot-fusion",
    "accounts",
    "local",
    "sessions",
    session.sessionId + ".json"
  );
  expect(JSON.parse(await readFile(path, "utf8")).turns).toEqual(session.turns);
  if (process.platform !== "win32")
    expect((await stat(path)).mode & 0o777).toBe(0o600);
  vi.setSystemTime(new Date("2026-01-02T09:00:00Z"));
  store = new PlotFusionSessionStore(root, () => null, secure);
  session = await store.getSession(session.sessionId);
  session.tree.reverse();
  Object.assign(session.tree[0]!, {
    relation: "alt_branch",
    instruction: "保留行动",
    styleAnchor: true,
    order: 8
  });
  const third = await prepare();
  expect(JSON.stringify(third.input.wireHistory)).toBe(JSON.stringify(history));
  expect(third.input.userWireBlocks[0]).toContain("alt_branch");
  expect(third.input.userWireBlocks[0]).not.toContain("原文D");
  expect(third.pending.turn.injectedBlocks).toEqual([]);
  expect(preview).toHaveBeenCalledTimes(4);
  await commit(third.pending, "three");
  const e = add("E");
  const fourth = await prepare();
  expect(fourth.input.userWireBlocks[0]).toContain("<corpus_append>");
  expect(fourth.pending.turn.injectedBlocks).toMatchObject([
    { blockId: e.blockId, corpusTag: "B5" }
  ]);
  await commit(fourth.pending, "four");
  session.includeRawText = true;
  const fifth = await prepare();
  const delta = fifth.input.userWireBlocks.join("");
  expect(delta).toContain("fulltext_upgrade");
  expect(delta).not.toContain("原文D");
  expect(delta).not.toContain("原文C");
  expect(delta).toContain("原文E");
  expect(fifth.pending.turn.injectedBlocks).toHaveLength(3);
  expect(fifth.input.corpusRootHash).toBe(first.input.corpusRootHash);
  await commit(fifth.pending, "five");
  expect(deriveSentCorpusManifest(session.turns).sentManifest.size).toBe(5);
  expect((await store.wireTurns(session))![0]!.userWireBlocks[0]).toEqual(
    corpus
  );
  expect((await prepare()).pending.turn.injectedBlocks).toHaveLength(0);
  expect(await store.listSessions()).toMatchObject([
    { turnCount: 5, blockCount: 5 }
  ]);
});
it("does not advance a failed turn, detects conflicting commits and rebuilds without losing metadata", async () => {
  const b = add("X");
  session.includeRawText = true;
  session.cacheRetention = "short";
  const failed = await prepare();
  expect((await store.getSession(session.sessionId)).turns).toEqual([]);
  const retry = await prepare();
  expect(retry.input).toEqual(failed.input);
  await commit(retry.pending, "r");
  await expect(commit(failed.pending, "stale")).rejects.toThrow(/历史已变化/);
  const old = session.corpusRootHash;
  const reset = await prepare("重建", true);
  expect(reset.input.wireHistory).toEqual([]);
  expect(reset.input.corpusRootHash).not.toBe(old);
  expect((await store.getSession(session.sessionId)).turns).toHaveLength(1);
  session = await store.rebuildContext(session.sessionId, "作者定稿");
  expect(session.turns).toHaveLength(1);
  expect(session.contextGeneration).toBe(1);
  expect(session.corpusRootHash).toBeNull();
  expect(session.blocks[b.blockId]).toEqual(b);
  await expect(commit(reset.pending, "late")).rejects.toThrow(/历史已变化/);
  const fresh = await prepare();
  expect(fresh.input.userWireBlocks[1]).toContain("作者定稿");
  await commit(fresh.pending, "new");
  expect(session.turns).toHaveLength(2);
  expect(session.turns[0]).toMatchObject({
    runId: "r",
    contextGeneration: 0,
    rebuiltContext: false
  });
  expect(session.turns.at(-1)).toMatchObject({
    runId: "new",
    contextGeneration: 1,
    rebuiltContext: true
  });
  expect((await prepare()).input.userWireBlocks[0]).not.toContain("作者定稿");
  session = await store.updateSession(session.sessionId, { title: "改名" });
  expect(session.cacheRetention).toBe("short");
  expect(session.includeRawText).toBe(true);
});
it("uses CAS across store instances and recovers from a missing derived index", async () => {
  const { pending } = await prepare();
  expect(pending.turn.userWireBlocks).toHaveLength(1);
  const commits = await Promise.allSettled(
    ["a", "b"].map((runId) =>
      new PlotFusionSessionStore(root).commitTurn(
        session.sessionId,
        { ...pending.turn, assistantContent: "完成", runId },
        baseline(session)
      )
    )
  );
  expect(commits.filter((c) => c.status === "fulfilled")).toHaveLength(1);
  const indexPath = join(
    root,
    "plot-fusion",
    "accounts",
    "local",
    "index.json"
  );
  await unlink(indexPath);
  expect(await store.listSessions()).toMatchObject([{ turnCount: 1 }]);
  await writeFile(indexPath, "{}");
  expect(await store.listSessions()).toMatchObject([{ turnCount: 1 }]);
  await store.deleteSession(session.sessionId);
  expect(await store.listSessions()).toEqual([]);
  expect(
    await readdir(join(root, "plot-fusion", "accounts", "local", "sessions"))
  ).toEqual([]);
});
it("keeps slice revisions distinct and rejects path traversal, links and injected turns", async () => {
  const item = {
    title: "试",
    summary: "试",
    startChapterIndex: 0,
    endChapterIndex: 1,
    chapterLabel: "1-2",
    charCount: 30
  };
  const catalog = {
    sourceId: "source_one",
    revision: 1,
    startChapterIndex: 0,
    endChapterIndex: 3,
    items: [item]
  };
  await store.saveSlices(catalog);
  expect(
    await new PlotFusionSessionStore(root).getSlices(catalog.sourceId, 1, 0, 3)
  ).toEqual(catalog);
  expect(await store.getSlices(catalog.sourceId, 1, 4, 7)).toBeNull();
  await expect(store.getSlices("../other", 1, 0, 3)).rejects.toThrow();
  await expect(store.getSession("../other")).rejects.toThrow();
  await expect(
    store.updateSession(session.sessionId, JSON.parse('{"turns":[]}'))
  ).rejects.toThrow();
  if (process.platform !== "win32") {
    await symlink(
      join(root, "plot-fusion", "accounts", "local", "index.json"),
      join(root, "plot-fusion", "accounts", "local", "sessions", "link.json")
    );
    await expect(store.getSession("link")).rejects.toThrow();
    const target = join(
      root,
      "plot-fusion",
      "accounts",
      "local",
      "sessions",
      `${session.sessionId}.json`
    );
    await link(
      target,
      join(
        root,
        "plot-fusion",
        "accounts",
        "local",
        "sessions",
        "hardlink.json"
      )
    );
    await expect(store.getSession("hardlink")).rejects.toThrow(/普通/);
  }
});
it("blocks forged ids and budgets the real content, not the UI estimate", async () => {
  const b = add("Z");
  session.includeRawText = true;
  b.estimatedTokens = 0;
  await expect(prepare("超".repeat(5000), false, 8000)).rejects.toThrow(
    /模型窗口/
  );
  if (b.sourceRef.kind === "paste") b.sourceRef.text = "改源";
  await expect(prepare()).rejects.toThrow(/来源与标识/);
  expect((await store.getSession(session.sessionId)).turns).toEqual([]);
});

it("keeps visible turns while filtering wire history by context generation", async () => {
  add("visible");
  const first = await prepare();
  await commit(first.pending, "visible-run");
  const before = session.turns[0]!;
  session = await store.rebuildContext(session.sessionId, "仅保留新梗概");
  expect(session.turns).toHaveLength(1);
  expect(session.turns[0]).toEqual(before);
  expect(session.contextGeneration).toBe(1);
  expect(await store.wireTurns(session)).toEqual([]);
  expect(session.turns[0]).not.toHaveProperty("userWireBlocks");
});

it.each([
  "raw-disabled",
  "parent-disabled",
  "summary-changed",
  "profile-changed"
] as const)(
  "automatically replaces the active context when %s",
  async (change) => {
    const parent = add("parent");
    if (change === "parent-disabled") {
      const child = add("child");
      session.tree[1]!.parentId = session.tree[0]!.nodeId;
      expect(child.blockId).not.toBe(parent.blockId);
    }
    if (change === "raw-disabled") session.includeRawText = true;
    const first = await prepare("首次授权");
    await commit(first.pending, "base");

    if (change === "raw-disabled") session.includeRawText = false;
    if (change === "parent-disabled") session.tree[0]!.enabled = false;
    if (change === "summary-changed")
      session.blocks[parent.blockId]!.summary = "更新后的梗概";
    if (change === "profile-changed") {
      const profiles = new ExtrasAgentConfigStore(root);
      const current = await profiles.list("plot-fusion");
      await profiles.save({
        agentId: "plot-fusion",
        profiles: current.profiles.map(
          ({ id, name, description, systemPrompt }) => ({
            id,
            name,
            description,
            systemPrompt: `${systemPrompt} 本次档案有更新。`
          })
        )
      });
    }

    const next = await prepare("变化后继续");
    expect(next.pending.turn.rebuiltContext).toBe(true);
    expect(next.pending.turn.contextGeneration).toBe(1);
    expect(next.input.contextGeneration).toBe(1);
    expect(next.input.historyMode).toBe("replace");
    expect(next.input.wireHistory).toEqual([]);
    if (change === "profile-changed")
      expect(next.input.profilePromptChanged).toBe(true);
  }
);

it("isolates persisted sessions by account and invalidates stale runtime work", async () => {
  let accountId: string | null = "account-a";
  const isolated = new PlotFusionSessionStore(root, () => accountId);
  const first = await isolated.createSession({ title: "A 私有会话" });
  accountId = "account-b";
  expect(await isolated.listSessions()).toEqual([]);
  const second = await isolated.createSession({ title: "B 私有会话" });
  expect(second.sessionId).not.toBe(first.sessionId);
  await expect(isolated.getSession(first.sessionId)).rejects.toMatchObject({
    code: "ENOENT"
  });
  for (const [account, owned] of [
    ["account-a", first],
    ["account-b", second]
  ] as const) {
    const partition = createHash("sha256").update(account).digest("hex");
    const dir = join(root, "plot-fusion", "accounts", partition);
    expect(await readdir(join(dir, "sessions"))).toEqual([
      `${owned.sessionId}.json`
    ]);
    expect(
      JSON.parse(await readFile(join(dir, "index.json"), "utf8"))
    ).toMatchObject([{ sessionId: owned.sessionId }]);
  }
  accountId = "account-a";
  expect(await isolated.getSession(first.sessionId)).toMatchObject({
    title: "A 私有会话"
  });
  const accountFolder = createHash("sha256").update("account-a").digest("hex");
  expect(
    await readdir(
      join(root, "plot-fusion", "accounts", accountFolder, "sessions")
    )
  ).toContain(`${first.sessionId}.json`);
  isolated.invalidateRuntimeCache();
  expect(await isolated.getSession(first.sessionId)).toMatchObject({
    title: "A 私有会话"
  });
});

it("rejects all requested session size ceilings before persistence", () => {
  const empty: PlotFusionSession = {
    ...session,
    sessionId: "limits",
    blocks: {},
    tree: [],
    turns: [],
    drafts: [],
    activeDraftId: null
  };
  const fullTurn = PlotFusionCommittedTurnSchema.parse({
    contextGeneration: 0,
    turnId: "turn_limit",
    runId: "run_limit",
    createdAt: new Date().toISOString(),
    userDisplayText: "写作请求",
    userWireBlocks: ["<user_instruction>写作请求</user_instruction>"],
    assistantContent: "正常回复",
    injectedBlocks: [],
    treeHash: "a".repeat(64),
    treeVersion: 0,
    corpusRootHash: "b".repeat(64),
    rebuiltContext: false,
    uiBadge: {
      blockCount: 0,
      rawTextBlockCount: 0,
      rawTextChars: 0,
      addedBlockIds: [],
      treeVersion: 0,
      treeChanged: false,
      rebuiltContext: false,
      profilePromptChanged: false,
      cacheRetention: "long"
    }
  });
  expect(() =>
    PlotFusionSessionSchema.parse({
      ...empty,
      turns: Array.from({ length: 401 }, () => fullTurn)
    })
  ).toThrow(/400 轮/);
  const many = Array.from({ length: 257 }, (_, index) =>
    paste(`many-${index}`)
  );
  expect(() =>
    PlotFusionSessionSchema.parse({
      ...empty,
      blocks: Object.fromEntries(many.map((item) => [item.blockId, item]))
    })
  ).toThrow(/256 个/);
  const long = "字".repeat(1_000_001);
  const pasteA = blockFor(
    {
      kind: "paste",
      pasteId: "paste-a",
      title: "甲",
      chapterLabel: "一",
      text: long
    },
    "甲",
    "概要",
    long
  );
  const pasteB = blockFor(
    {
      kind: "paste",
      pasteId: "paste-b",
      title: "乙",
      chapterLabel: "一",
      text: long
    },
    "乙",
    "概要",
    long
  );
  expect(() =>
    PlotFusionSessionSchema.parse({
      ...empty,
      blocks: { [pasteA.blockId]: pasteA, [pasteB.blockId]: pasteB }
    })
  ).toThrow(/2,000,000 字符/);
  expect(
    PlotFusionCommittedTurnSchema.parse({
      ...fullTurn,
      userWireBlocks: ["private"]
    })
  ).not.toHaveProperty("userWireBlocks");
  expect(() =>
    PlotFusionCommittedTurnSchema.parse({
      ...fullTurn,
      assistantContent: "x".repeat(2_000_001)
    })
  ).toThrow();
  const tooLarge = Array.from({ length: 13 }, (_, index) => ({
    ...fullTurn,
    turnId: `large-${index}`,
    assistantContent: "x".repeat(1_950_000)
  }));
  expect(() =>
    PlotFusionSessionSchema.parse({ ...empty, turns: tooLarge })
  ).toThrow(/24 MiB/);
});

it("anchors the first L1 as a standalone corpus after an empty-tree conversation", async () => {
  const empty = await prepare("先讨论空树");
  expect(empty.input.userWireBlocks.join("\n")).not.toContain(
    "<fusion_source_corpus"
  );
  await commit(empty.pending, "empty-first");
  add("first-source");
  const firstCorpus = await prepare("现在加入第一份授权资料");
  expect(firstCorpus.input.userWireBlocks[0]).toContain(
    "<fusion_source_corpus pack_hash="
  );
  expect(firstCorpus.input.userWireBlocks[0]).not.toContain("<corpus_append");
  expect(firstCorpus.pending.turn.injectedBlocks).toHaveLength(1);
});
it("projects one effective alternative to the model, never its disabled sibling's child or style", async () => {
  const active = add("A");
  add("B");
  add("C");
  session.includeRawText = true;
  session.tree[0]!.relation = "alt_branch";
  session.tree[1]!.relation = "alt_branch";
  session.tree[2]!.parentId = "n1";
  session.tree[2]!.styleAnchor = true;
  const result = await prepare();
  expect(result.pending.turn.uiBadge.addedBlockIds).toEqual([active.blockId]);
  expect(result.pending.turn.uiBadge.styleAnchorTitle).toBeUndefined();
  expect(result.input.userWireBlocks.join("")).not.toMatch(/原文B|原文C/u);
});
it("cannot commit a first-turn prefix after authorization changed in flight", async () => {
  add("withdrawn");
  session.includeRawText = true;
  const { pending } = await prepare();
  await store.updateSession(session.sessionId, { includeRawText: false });
  await expect(commit(pending, "late")).rejects.toThrow(/历史已变化/);
  expect((await store.getSession(session.sessionId)).turns).toEqual([]);
});
