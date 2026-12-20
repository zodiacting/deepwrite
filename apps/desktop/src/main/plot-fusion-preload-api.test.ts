import { beforeEach, expect, it, vi } from "vitest";
import {
  IPC_COMMAND_CHANNEL,
  PlotFusionSessionSchema,
  type PlotFusionMethod
} from "@maomaoxiezuo/contracts";
import { plotFusion } from "../preload/plot-fusion-api";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("electron", () => ({ ipcRenderer: { invoke } }));
beforeEach(() => {
  invoke.mockReset();
});

const key = { sessionId: "session_1" };
const stamp = "2026-01-01T00:00:00.000Z";
const session = PlotFusionSessionSchema.parse({
  ...key,
  schemaVersion: 1,
  createdAt: stamp,
  updatedAt: stamp,
  title: "方案",
  blocks: {},
  tree: [],
  treeVersion: 0,
  corpusRootHash: null,
  turns: []
});
const sliceKey = {
  sourceId: "source_1",
  revision: 1,
  startChapterIndex: 0,
  endChapterIndex: 2
};
const slices = {
  ...sliceKey,
  items: [
    {
      title: "开篇",
      summary: "出发",
      startChapterIndex: 0,
      endChapterIndex: 0,
      chapterLabel: "第一章",
      charCount: 2
    }
  ]
};
const sourceRef = {
  kind: "paste" as const,
  pasteId: "paste_1",
  title: "开篇",
  chapterLabel: "第一章",
  text: "出发"
};
const block = {
  blockId: "block_1",
  sourceRef,
  title: "开篇",
  summary: "出发",
  charCount: 2,
  estimatedTokens: 2
};
const chapters = {
  kind: "saved" as const,
  sourceId: sliceKey.sourceId,
  revision: sliceKey.revision
};
const update = { ...key, patch: { title: "方案" } };
const job = { jobId: "job_1" };
const cases = {
  listSessions: [() => plotFusion.listSessions(), {}, []],
  getSession: [() => plotFusion.getSession(key), key, session],
  createSession: [() => plotFusion.createSession(), {}, session],
  updateSession: [() => plotFusion.updateSession(update), update, session],
  deleteSession: [() => plotFusion.deleteSession(key), key, true],
  rebuildContext: [() => plotFusion.rebuildContext(key), key, session],
  listSources: [() => plotFusion.listSources(), {}, []],
  refreshReferenceCatalog: [
    () => plotFusion.refreshReferenceCatalog({}),
    {},
    { ready: false, message: "需要登录" }
  ],
  prefetchReferenceBlocks: [
    () => plotFusion.prefetchReferenceBlocks({ blocks: [] }),
    { blocks: [] },
    { readyChapters: 0, totalChapters: 0, missingChapters: [] }
  ],
  listChapters: [
    () => plotFusion.listChapters(chapters),
    chapters,
    { chapters: [] }
  ],
  listDecompositionBlocks: [
    () => plotFusion.listDecompositionBlocks(job),
    job,
    [block]
  ],
  previewBlock: [
    () => plotFusion.previewBlock({ sourceRef }),
    { sourceRef },
    { block, text: "出发", contentHash: "a".repeat(64) }
  ],
  getSlices: [() => plotFusion.getSlices(sliceKey), sliceKey, null],
  saveSlices: [() => plotFusion.saveSlices(slices), slices, slices]
} satisfies Record<
  PlotFusionMethod,
  [() => Promise<unknown>, unknown, unknown]
>;

for (const [method, [call, input, output]] of Object.entries(cases)) {
  it(`validates plotFusion.${method} in both directions`, async () => {
    invoke.mockImplementation((_channel, { id }) => ({
      status: "accepted",
      requestId: id,
      payload: output
    }));
    await expect(call()).resolves.toEqual(output);
    expect(invoke).toHaveBeenCalledTimes(1);
    const [channel, command] = invoke.mock.calls[0]!;
    expect(channel).toBe(IPC_COMMAND_CHANNEL);
    expect(command).toMatchObject({
      type: `plotFusion.${method}`,
      payload: input,
      id: expect.any(String),
      context: { correlationId: command.id }
    });
    invoke.mockImplementation((_channel, { id }) => ({
      status: "accepted",
      requestId: id,
      payload: 42
    }));
    await expect(call()).rejects.toMatchObject({ name: "ZodError" });
  });
}

it("rejects malformed input before IPC", async () => {
  await expect(
    plotFusion.getSession({ sessionId: "../bad" })
  ).rejects.toMatchObject({ name: "ZodError" });
  await expect(
    plotFusion.saveSlices({
      ...slices,
      items: [{ ...slices.items[0]!, endChapterIndex: 3 }]
    })
  ).rejects.toMatchObject({ name: "ZodError" });
  await expect(
    plotFusion.listSources({ unexpected: true } as never)
  ).rejects.toMatchObject({ name: "ZodError" });
  await expect(
    plotFusion.listChapters({ ...chapters, ...sliceKey })
  ).rejects.toMatchObject({ name: "ZodError" });
  await expect(
    plotFusion.refreshReferenceCatalog({ force: "yes" } as never)
  ).rejects.toMatchObject({ name: "ZodError" });
  await expect(
    plotFusion.prefetchReferenceBlocks({ blocks: [sourceRef] } as never)
  ).rejects.toMatchObject({ name: "ZodError" });
  expect(invoke).not.toHaveBeenCalled();
});

it("rejects a valid response for another request", async () => {
  invoke.mockResolvedValue({
    status: "accepted",
    requestId: "another_command",
    payload: []
  });
  await expect(plotFusion.listSessions()).rejects.toThrow(
    /requestId does not match/
  );
});
it("strips a legacy private prefix before exposing any session receipt", async () => {
  const hash = "a".repeat(64);
  const turn = {
    turnId: "t",
    runId: "r",
    createdAt: stamp,
    userDisplayText: "继续",
    assistantContent: "可见回复",
    userWireBlocks: ["private passage"],
    contextGeneration: 0,
    treeHash: hash,
    treeVersion: 0,
    corpusRootHash: hash,
    injectedBlocks: [],
    rebuiltContext: false,
    uiBadge: {
      blockCount: 0,
      rawTextBlockCount: 0,
      rawTextChars: 0,
      addedBlockIds: [],
      treeVersion: 0,
      treeChanged: false,
      rebuiltContext: false,
      cacheRetention: "long"
    }
  };
  invoke.mockImplementation((_channel, { id }) => ({
    status: "accepted",
    requestId: id,
    payload: { ...session, turns: [turn] }
  }));
  for (const receipt of [
    await plotFusion.getSession(key),
    await plotFusion.updateSession(update),
    await plotFusion.rebuildContext(key)
  ]) {
    expect(receipt.turns[0]).toMatchObject({ assistantContent: "可见回复" });
    expect(receipt.turns[0]).not.toHaveProperty("userWireBlocks");
    expect(JSON.stringify(receipt)).not.toContain("private passage");
  }
});
