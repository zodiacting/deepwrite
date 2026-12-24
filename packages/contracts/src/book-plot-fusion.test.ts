import { describe, expect, it } from "vitest";
import {
  BookPlotFusionReadSourceBlockInputSchema,
  BookPlotFusionSourceBlockPageSchema
} from "./book-plot-fusion/api";
import {
  BookPlotFusionStateSchema,
  createDefaultBookPlotFusionState
} from "./book-plot-fusion/state";
import { resolvePlotFusionMainSourceId } from "./book-plot-fusion/source";

const sourceBlock = {
  blockId: "block_1",
  sourceRef: {
    kind: "paste" as const,
    pasteId: "paste_1",
    title: "来源",
    chapterLabel: "第一章",
    text: "甲乙丙"
  },
  title: "来源",
  summary: "一段参考剧情",
  charCount: 3,
  estimatedTokens: 1
};

function stateWithLinks(targetLinks: unknown[]) {
  return BookPlotFusionStateSchema.parse({
    ...createDefaultBookPlotFusionState("2026-12-22T00:00:00.000Z"),
    blocks: { [sourceBlock.blockId]: sourceBlock },
    tree: [
      {
        nodeId: "node_1",
        blockId: sourceBlock.blockId,
        parentId: null,
        order: 0,
        relation: "reference",
        enabled: true,
        rawTextOverride: "inherit",
        styleAnchor: false,
        instruction: "",
        targetLinks
      }
    ]
  });
}

describe("BookPlotFusion contract", () => {
  it("resolves a work default and volume/season-specific original or source override", () => {
    const state = {
      ...createDefaultBookPlotFusionState("2026-12-22T00:00:00.000Z"),
      mainSourceId: "reference:main",
      mainSourceOverrides: [
        {
          scopeKind: "long_volume" as const,
          scopeId: "volume_2",
          sourceId: "reference:second"
        },
        {
          scopeKind: "script_season" as const,
          scopeId: "season_1",
          sourceId: null
        }
      ]
    };
    expect(resolvePlotFusionMainSourceId(state)).toBe("reference:main");
    expect(
      resolvePlotFusionMainSourceId(state, {
        kind: "long_volume",
        id: "volume_2"
      })
    ).toBe("reference:second");
    expect(
      resolvePlotFusionMainSourceId(state, {
        kind: "script_season",
        id: "season_1"
      })
    ).toBeNull();
    expect(
      resolvePlotFusionMainSourceId(state, {
        kind: "long_volume",
        id: "volume_1"
      })
    ).toBe("reference:main");
  });

  it("defaults the M2 fields while reading legacy plot-fusion state", () => {
    const current = createDefaultBookPlotFusionState(
      "2026-12-22T00:00:00.000Z"
    );
    const {
      includeRawText: _includeRawText,
      blockedNames: _blockedNames,
      mainSourceOverrides: _mainSourceOverrides,
      ...legacyState
    } = current;
    const parsed = BookPlotFusionStateSchema.parse(legacyState);
    expect(parsed).toMatchObject({
      includeRawText: true,
      blockedNames: [],
      mainSourceOverrides: []
    });
    expect(parsed.mainSourceId).toBeUndefined();
  });

  it("accepts distinct bidirectional target links and rejects duplicates", () => {
    expect(
      stateWithLinks([
        { kind: "catalog_plot_card", targetId: "plot_1", relation: "source" },
        { kind: "catalog_character", targetId: "character_1" }
      ]).tree[0]?.targetLinks
    ).toHaveLength(2);
    expect(() =>
      stateWithLinks([
        { kind: "catalog_plot_card", targetId: "plot_1" },
        { kind: "catalog_plot_card", targetId: "plot_1" }
      ])
    ).toThrow(/不可重复/u);
  });

  it("rejects tree nodes that reference a block absent from the state", () => {
    expect(() =>
      BookPlotFusionStateSchema.parse({
        ...createDefaultBookPlotFusionState("2026-12-22T00:00:00.000Z"),
        tree: [
          {
            nodeId: "node_1",
            blockId: "missing_block",
            parentId: null,
            order: 0,
            relation: "reference",
            enabled: true,
            rawTextOverride: "inherit",
            styleAnchor: false,
            instruction: "",
            targetLinks: []
          }
        ]
      })
    ).toThrow(/当前状态中的剧情块/u);
  });

  it("requires the active legacy draft to be present in the preserved archive", () => {
    expect(() =>
      BookPlotFusionStateSchema.parse({
        ...createDefaultBookPlotFusionState("2026-12-22T00:00:00.000Z"),
        activeLegacyDraftId: "missing-draft"
      })
    ).toThrow(/历史采纳稿必须存在/u);
  });

  it("bounds and defaults cold-read pagination input", () => {
    expect(
      BookPlotFusionReadSourceBlockInputSchema.parse({
        book: { projectType: "short", projectId: "book_1" },
        blockId: sourceBlock.blockId
      })
    ).toMatchObject({ startCodePoint: 0, limitCodePoints: 12_000 });
    expect(() =>
      BookPlotFusionReadSourceBlockInputSchema.parse({
        book: { projectType: "long", projectId: "book_1" },
        blockId: sourceBlock.blockId,
        limitCodePoints: 12_001
      })
    ).toThrow();
  });

  it("checks every cold-read page range against its Unicode code-point text", () => {
    const page = {
      block: {
        blockId: sourceBlock.blockId,
        title: sourceBlock.title,
        summary: sourceBlock.summary,
        charCount: sourceBlock.charCount,
        estimatedTokens: sourceBlock.estimatedTokens
      },
      text: "😀乙",
      contentHash: "a".repeat(64),
      startCodePoint: 1,
      endCodePoint: 3,
      totalCodePoints: 4,
      hasMore: true
    };
    expect(BookPlotFusionSourceBlockPageSchema.parse(page)).toEqual(page);
    expect(() =>
      BookPlotFusionSourceBlockPageSchema.parse({ ...page, endCodePoint: 4 })
    ).toThrow(/码点范围不一致/u);
  });
});
