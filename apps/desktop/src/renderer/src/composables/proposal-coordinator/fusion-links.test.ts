import { describe, expect, it, vi } from "vitest";
import type {
  BookPlotFusionBookRef,
  BookPlotFusionState,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts";
import { linkApprovedFusionTargets } from "./fusion-links";

const book: BookPlotFusionBookRef = {
  projectType: "short",
  projectId: "book_fusion"
};

function state(
  revision: number,
  links: BookPlotFusionState["tree"][number]["targetLinks"] = []
) {
  return {
    version: 1 as const,
    revision,
    includeRawText: true,
    blockedNames: [],
    mainSourceOverrides: [],
    cacheRetention: "long" as const,
    blocks: {
      block_one: {
        blockId: "block_one",
        sourceRef: {
          kind: "paste" as const,
          pasteId: "paste_one",
          title: "来源",
          chapterLabel: "第一章",
          text: "原文"
        },
        title: "事件",
        summary: "梗概",
        charCount: 2,
        estimatedTokens: 2
      }
    },
    tree: [
      {
        nodeId: "node_one",
        blockId: "block_one",
        parentId: null,
        order: 0,
        relation: "sequence" as const,
        enabled: true,
        rawTextOverride: "inherit" as const,
        styleAnchor: true,
        instruction: "",
        targetLinks: links
      }
    ],
    legacyDrafts: [],
    activeLegacyDraftId: null,
    updatedAt: "2026-12-22T00:00:00.000Z"
  } satisfies BookPlotFusionState;
}

describe("approved fusion target links", () => {
  it("links only after the caller has received the accepted write receipt and keeps existing links", async () => {
    const initial = state(3, [
      { kind: "long_arc", targetId: "arc_one", relation: "source" }
    ]);
    const updated = state(4, [
      ...initial.tree[0]!.targetLinks,
      {
        kind: "catalog_plot_card",
        targetId: "plot_one",
        relation: "style"
      }
    ]);
    const getState = vi.fn().mockResolvedValueOnce(initial);
    const linkTargets = vi.fn().mockResolvedValue(updated);
    const api = {
      bookPlotFusion: { getState, linkTargets }
    } as unknown as MaomaoxiezuoApi;

    await expect(
      linkApprovedFusionTargets(
        api,
        book,
        ["node_one"],
        [{ kind: "catalog_plot_card", targetId: "plot_one" }]
      )
    ).resolves.toEqual(updated);

    expect(linkTargets).toHaveBeenCalledExactlyOnceWith({
      book,
      expectedRevision: 3,
      nodeId: "node_one",
      links: [
        { kind: "long_arc", targetId: "arc_one", relation: "source" },
        { kind: "catalog_plot_card", targetId: "plot_one", relation: "style" }
      ]
    });
  });

  it("reloads and merges after a CAS race rather than replacing a concurrent association", async () => {
    const initial = state(3);
    const raced = state(4, [
      { kind: "long_character", targetId: "character_one", relation: "source" }
    ]);
    const updated = state(5, [
      ...raced.tree[0]!.targetLinks,
      { kind: "catalog_character", targetId: "person_one", relation: "source" }
    ]);
    const getState = vi
      .fn()
      .mockResolvedValueOnce(initial)
      .mockResolvedValueOnce(raced);
    const linkTargets = vi
      .fn()
      .mockRejectedValueOnce(new Error("CAS conflict"))
      .mockResolvedValueOnce(updated);
    const api = {
      bookPlotFusion: { getState, linkTargets }
    } as unknown as MaomaoxiezuoApi;

    await expect(
      linkApprovedFusionTargets(
        api,
        book,
        ["node_one"],
        [{ kind: "catalog_character", targetId: "person_one" }]
      )
    ).resolves.toEqual(updated);

    expect(linkTargets).toHaveBeenNthCalledWith(2, {
      book,
      expectedRevision: 4,
      nodeId: "node_one",
      links: [
        {
          kind: "long_character",
          targetId: "character_one",
          relation: "source"
        },
        { kind: "catalog_character", targetId: "person_one", relation: "style" }
      ]
    });
  });
});
