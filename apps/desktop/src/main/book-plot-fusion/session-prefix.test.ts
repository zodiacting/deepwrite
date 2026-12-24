import { describe, expect, it } from "vitest";
import { longFocusTargets } from "./session-prefix";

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
