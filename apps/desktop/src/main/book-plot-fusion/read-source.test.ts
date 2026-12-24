import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  CommandEnvelopeSchema,
  BookPlotFusionStateSchema,
  createDefaultBookPlotFusionState,
  createEnvelope,
  type PlotFusionBlock,
  type UtilityInternalCommandRequestMessage
} from "@maomaoxiezuo/contracts";
import { handleBookPlotFusionRunSourceRead } from "./read-source";
import type { UtilityInternalCommandAuthorizationContext } from "../supervisor";
import type { MainInternalCommandActiveRun } from "../internal-command-authorizer";

const sessionId = "session_fusion_read";
const runId = "run_fusion_read";
const book = { projectType: "short" as const, projectId: "book_fusion_read" };
const sourceText = "甲😀乙";
const block: PlotFusionBlock = {
  blockId: "block_read_1",
  sourceRef: {
    kind: "paste",
    pasteId: "paste_read_1",
    title: "参考",
    chapterLabel: "第一章",
    text: sourceText
  },
  title: "参考事件",
  summary: "角色争取筹码并承担代价",
  charCount: Array.from(sourceText).length,
  estimatedTokens: 8
};
const state = BookPlotFusionStateSchema.parse({
  ...createDefaultBookPlotFusionState("2026-12-22T00:00:00.000Z"),
  blocks: { [block.blockId]: block },
  tree: [
    {
      nodeId: "node_read_1",
      blockId: block.blockId,
      parentId: null,
      order: 0,
      relation: "sequence",
      enabled: true,
      rawTextOverride: "inherit",
      styleAnchor: false,
      instruction: "",
      targetLinks: []
    }
  ]
});

function command(blockId = block.blockId, commandSessionId = sessionId) {
  return CommandEnvelopeSchema.parse(
    createEnvelope(
      "bookPlotFusion.readRunSourceBlock",
      { blockId, startCodePoint: 1, limitCodePoints: 1 },
      {
        id: "cold-read-command",
        context: {
          sessionId: commandSessionId,
          runId,
          resourceId: book.projectId
        }
      }
    )
  );
}

function bridgeContext(
  commandValue: ReturnType<typeof command>
): UtilityInternalCommandAuthorizationContext {
  const message: UtilityInternalCommandRequestMessage = {
    kind: "utility.internal.command.request",
    worker: "agent",
    target: "core",
    requestId: "bridge-read",
    parentRequestId: "prompt-request",
    timeoutMs: 60_000,
    command: commandValue
  };
  return { source: "agent", target: "core", message };
}

function activeRuns(
  accepted = true
): ReadonlyMap<string, MainInternalCommandActiveRun> {
  return new Map([
    [
      runId,
      {
        sessionId,
        promptRequestId: "prompt-request",
        accepted,
        bookPlotFusionBook: book
      }
    ]
  ]);
}

function preview(text = sourceText) {
  return {
    block,
    text,
    contentHash: createHash("sha256").update(text, "utf8").digest("hex")
  };
}

function coreRequest() {
  return vi.fn(async (input) => ({
    status: "accepted" as const,
    requestId: input.id,
    payload: state
  }));
}

describe("Main-authorized fusion cold reads", () => {
  it("checks book membership and paginates by Unicode code point", async () => {
    const core = coreRequest();
    const read = vi.fn(async () => preview());
    const result = await handleBookPlotFusionRunSourceRead(
      bridgeContext(command()),
      activeRuns(),
      core,
      read
    );
    expect(result).toMatchObject({
      status: "accepted",
      payload: {
        block: { blockId: block.blockId, summary: block.summary },
        text: "😀",
        startCodePoint: 1,
        endCodePoint: 2,
        totalCodePoints: 3,
        hasMore: true
      }
    });
    expect(read).toHaveBeenCalledExactlyOnceWith(block);
  });

  it("rejects blocks absent from the current plot-fusion state before reading", async () => {
    const read = vi.fn(async () => preview());
    const result = await handleBookPlotFusionRunSourceRead(
      bridgeContext(command("block_other")),
      activeRuns(),
      coreRequest(),
      read
    );
    expect(result).toMatchObject({
      status: "rejected",
      error: { code: "book_plot_fusion.block_not_in_book" }
    });
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ["unknown run", new Map<string, MainInternalCommandActiveRun>()],
    ["unaccepted run", activeRuns(false)]
  ])("rejects a cold read for an %s", async (_case, runs) => {
    const core = coreRequest();
    const read = vi.fn(async () => preview());
    const result = await handleBookPlotFusionRunSourceRead(
      bridgeContext(command()),
      runs,
      core,
      read
    );

    expect(result).toMatchObject({
      status: "rejected",
      error: { code: "book_plot_fusion.run_not_authorized" }
    });
    expect(core).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects a different session even when the caller knows the active run id", async () => {
    const core = coreRequest();
    const read = vi.fn(async () => preview());
    const result = await handleBookPlotFusionRunSourceRead(
      bridgeContext(command(block.blockId, "other-session")),
      activeRuns(),
      core,
      read
    );

    expect(result).toMatchObject({
      status: "rejected",
      error: { code: "book_plot_fusion.run_not_authorized" }
    });
    expect(core).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects a source hash mismatch instead of returning unverified text", async () => {
    const result = await handleBookPlotFusionRunSourceRead(
      bridgeContext(command()),
      activeRuns(),
      coreRequest(),
      async () => ({
        ...preview("changed source"),
        contentHash: "a".repeat(64)
      })
    );
    expect(result).toMatchObject({
      status: "rejected",
      error: { code: "book_plot_fusion.source_hash_mismatch" }
    });
  });
});
