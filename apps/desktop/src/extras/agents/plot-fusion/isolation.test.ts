import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  truncate,
  writeFile,
  mkdir
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  ExtrasAgentRunRequestSchema,
  type PlotFusionSession
} from "@maomaoxiezuo/contracts";
import { PlotFusionSessionStore } from "./session-store";
import { PlotFusionReferenceCache } from "./reference-cache";
import { FusionFiles } from "./session-files";
import { ExtrasAgentConfigStore } from "../config-store";
import { PlotFusionSourceReader } from "./source-reader";
import { resolvePlotFusionTask } from "./task-resolution";
import { blockFor, digest } from "./block-identity";
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pf-isolation-"));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});
const storage = {
  isAvailable: async () => true,
  encrypt: async (value: string) => Buffer.from(value).toString("base64"),
  decrypt: async (value: string) => Buffer.from(value, "base64").toString()
};
const reader = new PlotFusionSourceReader({
  core: async () => {
    throw new Error("unexpected");
  },
  getWorkspaceDirectory: async () => null
});
function prepare(
  store: PlotFusionSessionStore,
  s: PlotFusionSession,
  draftTarget?: unknown
) {
  const { sessionId, blocks, tree, includeRawText } = s;
  return resolvePlotFusionTask(
    store,
    reader,
    new ExtrasAgentConfigStore(root),
    ExtrasAgentRunRequestSchema.parse({
      sessionId,
      task: {
        agentId: "plot-fusion",
        profileId: "default",
        input: { sessionId, blocks, tree, includeRawText, draftTarget }
      },
      conversation: { message: "继续" }
    }),
    { contextWindow: 128000 }
  );
}
function path(id: string) {
  return join(
    root,
    "plot-fusion",
    "accounts",
    "local",
    "sessions",
    `${id}.json`
  );
}
it.each([true, false])(
  "keeps official passages out of public sessions, removes private wire on revocation (safeStorage=%s)",
  async (available) => {
    const secure = { ...storage, isAvailable: async () => available };
    const store = new PlotFusionSessionStore(root, () => null, secure);
    const text = "官方原文不能进入公开会话";
    const block = blockFor(
      {
        kind: "reference",
        catalogBookId: "book",
        editionId: "one",
        chapterLabel: "第一章",
        bookTitle: "测试",
        ranges: [
          {
            chapterId: "c",
            startCodePoint: 0,
            endCodePoint: text.length,
            sha256: digest(text)
          }
        ]
      },
      "第一章",
      "梗概",
      text
    );
    vi.spyOn(reader, "previewBlock").mockResolvedValue({
      block,
      text,
      contentHash: digest(text)
    });
    const s = await store.createSession({
      blocks: { [block.blockId]: block },
      tree: [
        {
          nodeId: "n",
          blockId: block.blockId,
          parentId: null,
          order: 0,
          enabled: true,
          styleAnchor: false,
          instruction: "",
          relation: "sequence",
          rawTextOverride: "inherit"
        }
      ],
      includeRawText: true
    });
    const pending = (await prepare(store, s)).plotFusionPendingTurn!;
    expect(pending.turn.userWireBlocks.join("")).toContain(text);
    const saved = await store.commitTurn(
      s.sessionId,
      { ...pending.turn, runId: "run", assistantContent: "可见回复" },
      pending.expected,
      false,
      pending.profilePromptHash
    );
    const read = await store.getSession(s.sessionId);
    const updated = await store.updateSession(s.sessionId, { title: "改名" });
    for (const body of [
      JSON.stringify(saved),
      JSON.stringify(read),
      JSON.stringify(updated),
      await readFile(path(s.sessionId), "utf8")
    ]) {
      expect(body).not.toContain(text);
      expect(body).not.toContain("userWireBlocks");
      expect(body).toContain("可见回复");
    }
    const dir = join(
      root,
      "plot-fusion",
      "wire-cache",
      digest("local"),
      "objects"
    );
    const files = await readdir(dir);
    expect(files).toHaveLength(available ? 1 : 0);
    for (const name of files)
      expect(await readFile(join(dir, name), "utf8")).not.toContain(text);
    expect(JSON.stringify(await store.wireTurns(updated))).toContain(text);
    const reopened = new PlotFusionSessionStore(root, () => null, secure);
    expect(!!(await reopened.wireTurns(updated))).toBe(available);
    const revoked = await store.updateSession(s.sessionId, {
      includeRawText: false
    });
    expect(revoked.contextGeneration).toBe(1);
    expect(revoked.turns).toEqual(saved.turns);
    expect(await store.wireTurns(revoked)).toEqual([]);
    expect(await readdir(dir)).toEqual([]);
    expect(JSON.stringify(await prepare(store, revoked))).not.toContain(text);
  }
);
it("rejects stale account resolution and mid-read account changes before update or return", async () => {
  let release!: () => void;
  const pause = new Promise<void>((resolve) => {
    release = resolve;
  });
  let account = "A";
  const store = new PlotFusionSessionStore(root, async () => {
    const id = account;
    await pause;
    return id;
  });
  const creating = store.createSession();
  account = "B";
  await store.invalidateRuntimeCache();
  release();
  await expect(creating).rejects.toThrow(/账号已切换/);
  expect(await store.listSessions()).toEqual([]);
  const s = await store.createSession({ title: "B original" });
  const read = FusionFiles.prototype.readJson;
  for (const operation of [
    () => store.getSession(s.sessionId),
    () => store.updateSession(s.sessionId, { title: "stale" })
  ]) {
    vi.spyOn(FusionFiles.prototype, "readJson").mockImplementationOnce(
      async function (this: FusionFiles, file) {
        const value = await read.call(this, file);
        account = "C";
        await store.invalidateRuntimeCache();
        return value;
      }
    );
    await expect(operation()).rejects.toThrow(/账号已切换/);
    expect(await store.listSessions()).toEqual([]);
    account = "B";
    expect((await store.getSession(s.sessionId)).title).toBe("B original");
  }
  account = "C";
  await expect(prepare(store, s)).rejects.toMatchObject({ code: "ENOENT" });
  expect(await store.listSessions()).toEqual([]);
});
it("validates active draft and binds the exact target hash and turn before model execution, blocks turn 401", async () => {
  const store = new PlotFusionSessionStore(root, () => null, storage);
  const s = await store.createSession({
    activeDraftId: "d",
    drafts: [
      {
        draftId: "d",
        parentDraftId: null,
        content: "一二三",
        version: 7,
        createdAt: new Date().toISOString(),
        title: "V7",
        treeVersion: 0
      }
    ]
  });
  const target = {
    draftId: "d",
    start: 1,
    end: 2,
    text: "二",
    before: "一",
    after: "三"
  };
  await expect(prepare(store, s, { ...target, text: "三" })).rejects.toThrow(
    /改写目标/
  );
  const pending = (await prepare(store, s, target)).plotFusionPendingTurn!;
  const saved = await store.commitTurn(
    s.sessionId,
    { ...pending.turn, runId: "r", assistantContent: "新" },
    pending.expected
  );
  expect(saved.turns[0]!.draftTargetSnapshot).toEqual({
    sessionId: s.sessionId,
    version: 7,
    draftId: "d",
    start: 1,
    end: 2,
    targetHash: digest("二"),
    turnId: pending.turn.turnId
  });
  const turns = Array.from({ length: 400 }, (_, i) => ({
    ...saved.turns[0],
    turnId: `t-${i}`,
    runId: `r-${i}`
  }));
  await writeFile(path(s.sessionId), JSON.stringify({ ...saved, turns }));
  await expect(prepare(store, s)).rejects.toThrow(/400/);
});
it("rejects oversized reads before parsing and oversized slice writes", async () => {
  const store = new PlotFusionSessionStore(root);
  const s = await store.createSession();
  await truncate(path(s.sessionId), 24 * 1024 * 1024 + 1);
  await expect(store.getSession(s.sessionId)).rejects.toThrow(/大小限制/);
  const range = { startChapterIndex: 0, endChapterIndex: 1 };
  const item = {
    ...range,
    title: "标题",
    chapterLabel: "一",
    charCount: 1,
    summary: "甲".repeat(32000)
  };
  await expect(
    store.saveSlices({
      sourceId: "x",
      revision: 1,
      ...range,
      items: Array(90).fill(item)
    })
  ).rejects.toThrow(/大小限制/);
});
it.skipIf(process.platform === "win32")(
  "rejects symlink ancestors in both private and public storage",
  async () => {
    const outside = join(root, "outside");
    await mkdir(outside);
    await symlink(outside, join(root, "plot-fusion"));
    await expect(
      new PlotFusionSessionStore(root).listSessions()
    ).rejects.toThrow(/符号链接/);
    await expect(
      new PlotFusionReferenceCache(root, () => "test", storage).set(
        "k",
        Buffer.from("x")
      )
    ).rejects.toThrow(/符号链接/);
    expect(await readdir(outside)).toEqual([]);
  }
);
