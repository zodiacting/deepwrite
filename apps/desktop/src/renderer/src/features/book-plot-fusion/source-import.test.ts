import { describe, expect, it, vi } from "vitest";
import type {
  PlotFusionBlock,
  PlotFusionResponse
} from "@maomaoxiezuo/contracts/renderer";
import {
  chapterRangePreviewRequest,
  persistSelectedFusionBlocks
} from "./source-import";

type Source = PlotFusionResponse<"listSources">[number];
type Catalog = PlotFusionResponse<"listChapters">;

const source: Source = {
  kind: "reference",
  id: "ref-book",
  title: "参考书",
  catalogBookId: "catalog-book",
  editionId: "edition-1"
};
const catalog: Catalog = {
  chapters: [
    {
      id: "chapter-1",
      index: 0,
      title: "第一章",
      charCount: 4,
      codePointLength: 4,
      textSha256: "a".repeat(64)
    },
    {
      id: "chapter-2",
      index: 1,
      title: "第二章",
      charCount: 4,
      codePointLength: 4,
      textSha256: "b".repeat(64)
    },
    {
      id: "chapter-4",
      index: 3,
      title: "第四章",
      charCount: 4,
      codePointLength: 4,
      textSha256: "c".repeat(64)
    }
  ]
};

describe("chapterRangePreviewRequest", () => {
  it("keeps every selected official chapter as a full verified range", () => {
    const request = chapterRangePreviewRequest(source, catalog, [
      "chapter-1",
      "chapter-2"
    ]);
    expect(request?.sourceRef).toEqual({
      kind: "reference",
      catalogBookId: "catalog-book",
      editionId: "edition-1",
      bookTitle: "参考书",
      chapterLabel: "第一章–第二章",
      ranges: [
        {
          chapterId: "chapter-1",
          startCodePoint: 0,
          endCodePoint: 4,
          sha256: "a".repeat(64)
        },
        {
          chapterId: "chapter-2",
          startCodePoint: 0,
          endCodePoint: 4,
          sha256: "b".repeat(64)
        }
      ]
    });
  });

  it.each(["codePointLength", "textSha256"] as const)(
    "rejects an official chapter missing %s",
    (field) => {
      const incomplete = structuredClone(catalog);
      delete incomplete.chapters[0]![field];
      expect(() =>
        chapterRangePreviewRequest(source, incomplete, ["chapter-1"])
      ).toThrow(/SHA-256/);
    }
  );

  it("does not claim a non-contiguous chapter selection is a continuous range", () => {
    const request = chapterRangePreviewRequest(source, catalog, [
      "chapter-1",
      "chapter-4"
    ]);
    expect(request?.sourceRef).toMatchObject({
      chapterLabel: "第一章、第四章"
    });
  });
});

describe("persistSelectedFusionBlocks", () => {
  const block = {
    blockId: "block-1",
    sourceRef: {
      kind: "paste" as const,
      pasteId: "paste-1",
      title: "剧情块",
      chapterLabel: "手动粘贴",
      text: "原文"
    },
    title: "剧情块",
    summary: "冲突梗概",
    charCount: 2,
    estimatedTokens: 1
  } satisfies PlotFusionBlock;

  it("acknowledges a batch only after a single successful write", async () => {
    const addBlocks = vi.fn(async () => true);
    const onAdded = vi.fn();
    const onFailure = vi.fn();
    expect(
      await persistSelectedFusionBlocks(
        [block, { ...block, blockId: "block-2" }],
        {
          addBlocks,
          onAdded,
          onFailure
        }
      )
    ).toBe(true);
    expect(addBlocks).toHaveBeenCalledExactlyOnceWith([
      block,
      { ...block, blockId: "block-2" }
    ]);
    expect(onAdded).toHaveBeenCalledExactlyOnceWith();
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("does not acknowledge a failed batch", async () => {
    const addBlocks = vi.fn(async () => false);
    const onAdded = vi.fn();
    const onFailure = vi.fn();
    expect(
      await persistSelectedFusionBlocks([block], {
        addBlocks,
        onAdded,
        onFailure
      })
    ).toBe(false);
    expect(onAdded).not.toHaveBeenCalled();
    expect(onFailure).toHaveBeenCalledExactlyOnceWith();
  });
});
