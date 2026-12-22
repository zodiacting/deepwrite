import { describe, expect, it } from "vitest";
import {
  StoryBlockPackSchema,
  StoryBlockPackIdSchema,
  StoryBlockRangeSchema,
  StoryBlockScopeKindSchema
} from "./schema";
import {
  StoryBlockCreatePackFromSourceInputSchema,
  StoryBlockDeletePackInputSchema,
  StoryBlockListPacksInputSchema,
  StoryBlockMetaPatchSchema
} from "./commands";

describe("story block contracts", () => {
  it("accepts a complete pack and rejects invalid ranges", () => {
    const now = "2026-12-21T00:00:00.000Z";
    const range = {
      chapterId: "c1",
      chapterOrder: 1,
      startCodePoint: 0,
      endCodePoint: 2,
      sha256: "a".repeat(64),
      coverage: "verified_event" as const
    };
    const parsed = StoryBlockPackSchema.parse({
      schemaVersion: 1,
      packId: "pack1",
      revision: 1,
      title: "测试",
      tags: [],
      source: {
        kind: "analysis_source",
        sourceId: "source1",
        fingerprint: "b".repeat(64),
        range: { start: 1, end: 1 },
        chapterCount: 1
      },
      chapters: [
        {
          chapterId: "c1",
          order: 1,
          title: "第一章",
          charCount: 2,
          codePointLength: 2,
          textSha256: "c".repeat(64)
        }
      ],
      blocks: [
        {
          blockId: "block1",
          revision: 1,
          order: 1,
          title: "事件",
          summary: "摘要",
          scopeKind: "single_chapter_segment",
          chapterLabel: "第1章 · 事件片段",
          ranges: [range],
          charCount: 2,
          estimatedTokens: 1,
          meta: { characters: [], tags: [] },
          origin: "manual",
          createdAt: now,
          updatedAt: now
        }
      ],
      createdAt: now,
      updatedAt: now
    });
    expect(parsed.blocks).toHaveLength(1);
    expect(() =>
      StoryBlockRangeSchema.parse({ ...range, endCodePoint: 0 })
    ).toThrow();
    expect(StoryBlockScopeKindSchema.parse("cross_chapter_full")).toBe(
      "cross_chapter_full"
    );
    expect(StoryBlockListPacksInputSchema.parse({})).toEqual({});
    expect(StoryBlockPackIdSchema.parse("safe-pack_1")).toBe("safe-pack_1");
    for (const unsafe of ["../outside", "a/b", "a\\b", ".", ".."])
      expect(StoryBlockPackIdSchema.safeParse(unsafe).success).toBe(false);
    expect(
      StoryBlockDeletePackInputSchema.safeParse({
        packId: "pack1",
        expectedRevision: 1
      }).success
    ).toBe(true);
    expect(
      StoryBlockDeletePackInputSchema.safeParse({ packId: "pack1" }).success
    ).toBe(false);
    expect(
      StoryBlockCreatePackFromSourceInputSchema.safeParse({
        source: {
          kind: "analysis_source",
          sourceId: "source1",
          range: { start: 3, end: 2 }
        }
      }).success
    ).toBe(false);
    expect(StoryBlockMetaPatchSchema.parse({ conflict: "转折" })).toEqual({
      conflict: "转折"
    });
  });
});
