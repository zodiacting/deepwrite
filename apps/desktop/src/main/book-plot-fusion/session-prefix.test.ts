import { describe, expect, it } from "vitest";
import { createDefaultBookPlotFusionState } from "@maomaoxiezuo/contracts";
import {
  longFocusTargets,
  prepareBookPlotFusionPrompt
} from "./session-prefix";

type LongContext = Parameters<typeof longFocusTargets>[0];

function context(overrides: Partial<LongContext>): LongContext {
  return {
    bookId: "longbook_current",
    title: "当前作品",
    activeRoot: "plot_design",
    activeAgentId: "long_planner",
    navigation: {
      bookId: "longbook_current",
      characters: [
        {
          id: "character_hero",
          name: "主角",
          group: "protagonist",
          order: 1
        }
      ],
      volumes: [],
      arcs: [],
      chapterCards: []
    },
    ...overrides
  } as unknown as LongContext;
}

describe("long plot-fusion target identity", () => {
  it.each([0, 1])(
    "does not broaden a stale or missing event selection at revision %s",
    async (expectedRevision) => {
      const state = createDefaultBookPlotFusionState(
        "2026-12-22T00:00:00.000Z"
      );
      await expect(
        prepareBookPlotFusionPrompt({
          sessionId: "stale",
          budgetTokens: 1000,
          workspaceContext: {
            longWorkspace: context({}),
            bookPlotFusionFocus: {
              view: "fusion",
              expectedRevision,
              focusedNodeIds: ["removed"]
            }
          } as never,
          coreRequest: async () =>
            ({ status: "accepted", payload: state }) as never,
          previewBlock: async () => {
            throw new Error("Do not read material");
          }
        })
      ).rejects.toThrow("剧情树已变化");
    }
  );
  it("uses the book id for the outline target", () => {
    expect(
      longFocusTargets(context({ activeRoot: "plot_design" })).targetIds
    ).toContain("longbook_current");
  });

  it("resolves a character file id back to its character-card id", () => {
    const target = longFocusTargets(
      context({
        activeRoot: "character_design",
        activeFileId: "file_character_hero:relationships"
      })
    );
    expect(target.targetIds).toContain("character_hero");
    expect(target.targetIds).not.toContain("file_character_hero:relationships");
  });
});
