import type {
  BookPlotFusionNode,
  BookPlotFusionState,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
export const block = (id: string, title: string): PlotFusionBlock => ({
  blockId: id,
  sourceRef: {
    kind: "paste",
    pasteId: id,
    title,
    chapterLabel: "第一章",
    text: `${title} 原文`
  },
  title,
  summary: `${title} 摘要`,
  charCount: 10,
  estimatedTokens: 3,
  meta: { characters: [], tags: [] }
});
export const referenceBlock = (id: string, title: string): PlotFusionBlock => ({
  ...block(id, title),
  sourceRef: {
    kind: "reference",
    catalogBookId: "book-test",
    editionId: "edition-test",
    bookTitle: "参考书",
    chapterLabel: "第一章",
    ranges: [
      {
        chapterId: id,
        startCodePoint: 0,
        endCodePoint: 2,
        sha256: "a".repeat(64)
      }
    ]
  }
});
export const node = (
  nodeId: string,
  blockId: string,
  parentId: string | null,
  order: number
): BookPlotFusionNode => ({
  nodeId,
  blockId,
  parentId,
  order,
  relation: "sequence",
  enabled: true,
  rawTextOverride: "inherit",
  styleAnchor: false,
  instruction: "",
  targetLinks: []
});
export const state: BookPlotFusionState = {
  version: 1,
  revision: 1,
  includeRawText: true,
  blockedNames: [],
  mainSourceOverrides: [],
  cacheRetention: "long",
  blocks: { a: block("a", "根节点"), b: block("b", "子节点") },
  tree: [node("n-a", "a", null, 0), node("n-b", "b", "n-a", 0)],
  legacyDrafts: [],
  activeLegacyDraftId: null,
  updatedAt: "2026-12-22T00:00:00.000Z"
};
