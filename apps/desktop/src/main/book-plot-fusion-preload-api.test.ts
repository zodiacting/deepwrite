import { beforeEach, expect, it, vi } from "vitest";
import {
  BookPlotFusionStateSchema,
  IPC_COMMAND_CHANNEL
} from "@maomaoxiezuo/contracts";
import { bookPlotFusion } from "../preload/book-plot-fusion-api";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("electron", () => ({ ipcRenderer: { invoke } }));
beforeEach(() => invoke.mockReset());

const book = { projectType: "short" as const, projectId: "book_1" };
const sourceRef = {
  kind: "paste" as const,
  pasteId: "paste_1",
  title: "参考片段",
  chapterLabel: "第一章",
  text: "参考原文"
};
const block = {
  blockId: "block_1",
  sourceRef,
  title: "参考片段",
  summary: "供冷读的剧情块",
  charCount: 4,
  estimatedTokens: 2
};
const state = BookPlotFusionStateSchema.parse({
  version: 1,
  revision: 3,
  includeRawText: true,
  cacheRetention: "long",
  blocks: { [block.blockId]: block },
  tree: [],
  updatedAt: "2026-12-22T00:00:00.000Z"
});

function accepted(requestId: string, payload: unknown) {
  return { status: "accepted", requestId, payload };
}

it("reads only a block registered in the current book and paginates by code point", async () => {
  let previewCalls = 0;
  invoke.mockImplementation((_channel, command) => {
    if (!command) return accepted("unused", null);
    if (command.type === "bookPlotFusion.getState")
      return accepted(command.id, state);
    if (command.type === "plotFusion.previewBlock") {
      previewCalls += 1;
      return accepted(command.id, {
        block,
        text: "甲😀乙",
        contentHash: "a".repeat(64)
      });
    }
    throw new Error(`Unexpected command: ${command.type}`);
  });

  await expect(
    bookPlotFusion.readSourceBlock({
      book,
      blockId: block.blockId,
      startCodePoint: 1,
      limitCodePoints: 1
    })
  ).resolves.toEqual({
    block: {
      blockId: block.blockId,
      title: block.title,
      summary: block.summary,
      charCount: block.charCount,
      estimatedTokens: block.estimatedTokens
    },
    text: "😀",
    contentHash: "a".repeat(64),
    startCodePoint: 1,
    endCodePoint: 2,
    totalCodePoints: 3,
    hasMore: true
  });

  expect(previewCalls).toBe(1);
  expect(invoke.mock.calls.map((call) => call[0])).toEqual([
    IPC_COMMAND_CHANNEL,
    IPC_COMMAND_CHANNEL
  ]);
});

it("rejects an unregistered block without calling the source reader", async () => {
  const emptyState = BookPlotFusionStateSchema.parse({
    ...state,
    blocks: {},
    tree: []
  });
  invoke.mockImplementation((_channel, command) =>
    command ? accepted(command.id, emptyState) : accepted("unused", null)
  );

  await expect(
    bookPlotFusion.readSourceBlock({ book, blockId: block.blockId })
  ).rejects.toThrow("此剧情块尚未加入当前作品。");
  expect(invoke.mock.calls).toHaveLength(1);
});

it("rejects a source range beyond the end of the text", async () => {
  invoke.mockImplementation((_channel, command) => {
    if (!command) return accepted("unused", null);
    if (command.type === "bookPlotFusion.getState")
      return accepted(command.id, state);
    return accepted(command.id, {
      block,
      text: "原文",
      contentHash: "b".repeat(64)
    });
  });

  await expect(
    bookPlotFusion.readSourceBlock({
      book,
      blockId: block.blockId,
      startCodePoint: 3
    })
  ).rejects.toThrow("原文读取起点超出剧情块范围。");
});
