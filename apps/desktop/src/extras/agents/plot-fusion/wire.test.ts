import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import {
  PlotFusionSessionSchema,
  type PlotFusionReferenceRange,
  type PlotFusionSourceRef
} from "@maomaoxiezuo/contracts";
import { blockFor, blockIdFor } from "./block-identity";
import { buildFusionWire } from "./wire";

const sha = (value: string) =>
  createHash("sha256").update(value, "utf8").digest("hex");

it("deduplicates overlapping reference chapter ranges but retains each selected block mapping", async () => {
  const firstRange: PlotFusionReferenceRange = {
    chapterId: "chapter-one",
    startCodePoint: 0,
    endCodePoint: 4,
    sha256: sha("ABCD")
  };
  const secondRange: PlotFusionReferenceRange = {
    chapterId: "chapter-one",
    startCodePoint: 2,
    endCodePoint: 6,
    sha256: sha("CDEF")
  };
  const firstRef: PlotFusionSourceRef = {
    kind: "reference",
    catalogBookId: "book-one",
    editionId: "edition-one",
    bookTitle: "测试书",
    chapterLabel: "第一章 0–4",
    ranges: [firstRange]
  };
  const secondRef: PlotFusionSourceRef = {
    ...firstRef,
    chapterLabel: "第一章 2–6",
    ranges: [secondRange]
  };
  const first = blockFor(firstRef, "第一块", "第一梗概", "ABCD");
  const second = blockFor(secondRef, "第二块", "第二梗概", "CDEF");
  const blocks = { [first.blockId]: first, [second.blockId]: second };
  const session = PlotFusionSessionSchema.parse({
    schemaVersion: 1,
    sessionId: "overlap-session",
    title: "重叠范围",
    createdAt: "2026-12-18T00:00:00.000Z",
    updatedAt: "2026-12-18T00:00:00.000Z",
    blocks,
    tree: [first, second].map((block, order) => ({
      nodeId: `node-${order}`,
      blockId: block.blockId,
      order,
      parentId: null,
      relation: "sequence",
      enabled: true,
      styleAnchor: false,
      rawTextOverride: "force_on",
      instruction: ""
    })),
    includeRawText: true,
    treeVersion: 0,
    turns: [],
    corpusRootHash: null
  });
  const previewBlock = vi.fn(
    async ({ sourceRef }: { sourceRef: PlotFusionSourceRef }) => {
      const blockId = blockIdFor(sourceRef);
      const block = blocks[blockId]!;
      const range =
        sourceRef.kind === "reference" ? sourceRef.ranges[0]! : undefined;
      const text =
        sourceRef === firstRef ? "ABCD" : block === first ? "ABCD" : "CDEF";
      return {
        block,
        text,
        contentHash: sha(text),
        segments: range
          ? [
              {
                chapterId: range.chapterId,
                startCodePoint: range.startCodePoint,
                endCodePoint: range.endCodePoint,
                text
              }
            ]
          : undefined
      };
    }
  );
  const result = await buildFusionWire(session, "合并但不重复原文", {
    previewBlock
  } as never);
  const corpus = result.fields.userWireBlocks[0]!;
  expect(corpus.match(/ABCD/gu)).toHaveLength(1);
  expect(corpus.match(/EF/gu)).toHaveLength(1);
  expect(corpus).not.toContain("CDEF");
  expect(
    result.fields.injectedBlocks.map((block) => block.blockId).sort()
  ).toEqual([first.blockId, second.blockId].sort());
  expect(result.fields.uiBadge.rawTextChars).toBe(6);
});
