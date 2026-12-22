import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  STORY_BLOCK_TEXT_MAX_LENGTH,
  StoryBlockReadResultSchema
} from "@maomaoxiezuo/contracts";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import { createDecompositionImportFixture } from "./source-import.test-support";
import { StoryBlockLibraryService } from "./service";

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "story-block-library-"));
  const sourceStore = new LongBookAnalysisSourceStore(root);
  await sourceStore.save({
    id: "source1",
    kind: "txt",
    name: "测试原书",
    chapters: [
      {
        id: "c1",
        order: 1,
        title: "第一章",
        sourceName: "fixture",
        text: "甲乙丙丁",
        charCount: 4
      },
      {
        id: "c2",
        order: 2,
        title: "第二章",
        sourceName: "fixture",
        text: "戊己庚辛",
        charCount: 4
      },
      {
        id: "c3",
        order: 3,
        title: "第三章",
        sourceName: "fixture",
        text: "壬癸子丑",
        charCount: 4
      }
    ],
    diagnostics: []
  });
  return {
    root,
    sourceStore,
    service: new StoryBlockLibraryService({
      workspaceDirectory: root,
      analysisSources: sourceStore
    })
  };
}

describe("StoryBlockLibraryService", () => {
  it("splits disjoint ranges in one chapter without filling the omitted source text", async () => {
    const { root, service } = await fixture();
    try {
      let pack = await service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      for (const [startCodePoint, endCodePoint] of [
        [0, 1],
        [2, 4]
      ] as const) {
        pack = await service.createManualBlock({
          operation: "createManualBlock",
          packId: pack.packId,
          expectedRevision: pack.revision,
          title: "同章范围",
          summary: "摘要",
          selection: {
            mode: "segment",
            chapterId: "c1",
            startCodePoint,
            endCodePoint
          }
        });
      }
      pack = await service.mergeBlocks({
        operation: "mergeBlocks",
        packId: pack.packId,
        expectedRevision: pack.revision,
        blockIds: pack.blocks.map(({ blockId }) => blockId),
        title: "同章合并"
      });
      const block = pack.blocks[0]!;
      expect(block.scopeKind).toBe("single_chapter_segment");
      expect(block.ranges).toHaveLength(2);
      const split = await service.splitBlock({
        operation: "splitBlock",
        packId: pack.packId,
        expectedRevision: pack.revision,
        blockId: block.blockId,
        split: { mode: "within_chapter", chapterId: "c1", splitCodePoint: 3 }
      });
      const texts = await Promise.all(
        split.blocks.map(({ blockId }) =>
          service.readBlockText(split.packId, blockId)
        )
      );
      expect(texts.map(({ text }) => text)).toEqual(["甲\n丙", "丁"]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("checks exact joined UTF-16 length, including the cross-chapter separator", async () => {
    const { root, sourceStore, service } = await fixture();
    try {
      const text = "🐉".repeat(STORY_BLOCK_TEXT_MAX_LENGTH / 2 - 1);
      await sourceStore.save({
        id: "large",
        kind: "txt",
        name: "正文上限",
        diagnostics: [],
        chapters: [text, "乙", "丙"].map((text, i) => ({
          id: `large-${i}`,
          order: i + 1,
          title: `第${i + 1}章`,
          sourceName: "fixture",
          text,
          charCount: text.length
        }))
      });
      const pack = await service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "large" }
      });
      const create = (chapterIds: string[]) =>
        service.createManualBlock({
          operation: "createManualBlock",
          packId: pack.packId,
          expectedRevision: pack.revision,
          title: "跨章",
          summary: "摘要",
          selection: { mode: "chapters", chapterIds }
        });
      await expect(create(["large-0", "large-1", "large-2"])).rejects.toThrow(
        /回读上限/
      );
      expect(await service.getPack(pack.packId)).toEqual(pack);
      const saved = await create(["large-0", "large-1"]);
      const read = StoryBlockReadResultSchema.parse(
        await service.readBlockText(saved.packId, saved.blocks[0]!.blockId)
      );
      expect(read.text).toHaveLength(STORY_BLOCK_TEXT_MAX_LENGTH);
      expect(
        StoryBlockReadResultSchema.safeParse({
          ...read,
          text: read.text + "丙"
        }).success
      ).toBe(false);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 15_000);
  it("creates an indexed self-contained pack and reads after source deletion", async () => {
    const f = await fixture();
    try {
      const pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" },
        title: "库存"
      });
      const [summary] = await f.service.listPacks();
      expect(summary).toMatchObject({
        packId: pack.packId,
        sourceId: pack.source.sourceId,
        sourceRevision: pack.source.sourceRevision,
        fingerprint: pack.source.fingerprint,
        range: { start: 1, end: 3 }
      });
      const indexPath = join(f.service.store.root, "index.json");
      const index = JSON.parse(await readFile(indexPath, "utf8"));
      for (const key of ["sourceId", "sourceRevision", "fingerprint", "range"])
        delete index.packs[0][key];
      await writeFile(indexPath, JSON.stringify(index));
      expect(await f.service.listPacks()).toEqual([summary]);
      await f.sourceStore.remove("source1");
      expect((await f.service.readPackChapter(pack.packId, "c1")).text).toBe(
        "甲乙丙丁"
      );
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("reads exact ranges, returns context and detects tampering", async () => {
    const f = await fixture();
    try {
      let pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      pack = await f.service.createManualBlock({
        operation: "createManualBlock",
        packId: pack.packId,
        expectedRevision: 1,
        title: "片段",
        summary: "摘要",
        selection: {
          mode: "segment",
          chapterId: "c1",
          startCodePoint: 1,
          endCodePoint: 3
        }
      });
      const block = pack.blocks[0]!;
      expect(
        (await f.service.readBlockText(pack.packId, block.blockId))
          .chapterContext?.fullText
      ).toBe("甲乙丙丁");
      const chapterPath = join(
        f.root,
        "story-block-library",
        "packs",
        pack.packId,
        "chapters.json"
      );
      const raw = await (
        await import("node:fs/promises")
      ).readFile(chapterPath, "utf8");
      await (
        await import("node:fs/promises")
      ).writeFile(chapterPath, raw.replace("甲乙丙丁", "X乙丙丁"));
      await expect(
        f.service.readBlockText(pack.packId, block.blockId)
      ).rejects.toThrow(/快照校验失败/);
      await expect(
        f.service.readPackChapter(pack.packId, "c1")
      ).rejects.toThrow(/快照校验失败/);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("promotes cross-chapter blocks, merges, splits, reorders, deletes and checks revisions", async () => {
    const f = await fixture();
    try {
      let pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      pack = await f.service.createManualBlock({
        operation: "createManualBlock",
        packId: pack.packId,
        expectedRevision: 1,
        title: "一",
        summary: "一",
        selection: {
          mode: "segment",
          chapterId: "c1",
          startCodePoint: 0,
          endCodePoint: 2
        }
      });
      pack = await f.service.createManualBlock({
        operation: "createManualBlock",
        packId: pack.packId,
        expectedRevision: 2,
        title: "二",
        summary: "二",
        selection: {
          mode: "segment",
          chapterId: "c2",
          startCodePoint: 1,
          endCodePoint: 3
        }
      });
      pack = await f.service.mergeBlocks({
        operation: "mergeBlocks",
        packId: pack.packId,
        expectedRevision: 3,
        blockIds: pack.blocks.map((block) => block.blockId)
      });
      expect(pack.blocks[0]!.scopeKind).toBe("cross_chapter_full");
      expect(
        pack.blocks[0]!.ranges.map((range) => [
          range.chapterId,
          range.startCodePoint,
          range.endCodePoint
        ])
      ).toEqual([
        ["c1", 0, 4],
        ["c2", 0, 4]
      ]);
      await expect(
        f.service.splitBlock({
          operation: "splitBlock",
          packId: pack.packId,
          expectedRevision: 4,
          blockId: pack.blocks[0]!.blockId,
          split: {
            mode: "within_chapter",
            chapterId: "c1",
            splitCodePoint: 2
          }
        })
      ).rejects.toThrow(/跨章剧情块只能按章节切分/);
      pack = await f.service.splitBlock({
        operation: "splitBlock",
        packId: pack.packId,
        expectedRevision: 4,
        blockId: pack.blocks[0]!.blockId,
        split: { mode: "by_chapter", afterChapterOrder: 1 }
      });
      expect(pack.blocks).toHaveLength(2);
      const reordered = await f.service.reorderBlocks({
        operation: "reorderBlocks",
        packId: pack.packId,
        expectedRevision: 5,
        blockIds: pack.blocks.map((block) => block.blockId).reverse()
      });
      expect(reordered.blocks[0]!.order).toBe(1);
      await expect(
        f.service.deleteBlock({
          operation: "deleteBlock",
          packId: pack.packId,
          expectedRevision: 4,
          blockId: reordered.blocks[0]!.blockId
        })
      ).rejects.toThrow(/版本冲突/);
      const deleted = await f.service.deleteBlock({
        operation: "deleteBlock",
        packId: pack.packId,
        expectedRevision: 6,
        blockId: reordered.blocks[0]!.blockId
      });
      expect(deleted.blocks).toHaveLength(1);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("checks pack deletion revisions and rejects traversal IDs", async () => {
    const f = await fixture();
    try {
      const pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      await expect(f.service.getPack("../outside")).rejects.toThrow();
      await expect(
        f.service.deletePack({ packId: pack.packId, expectedRevision: 2 })
      ).rejects.toThrow(/版本冲突/);
      await expect(
        f.service.deletePack({ packId: pack.packId, expectedRevision: 1 })
      ).resolves.toEqual({ deleted: true });
      await expect(f.service.getPack(pack.packId)).rejects.toThrow(/不存在/);
      await expect(
        f.service.readPackChapter(pack.packId, "c1")
      ).rejects.toThrow(/不存在/);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("preserves metadata fields omitted from a patch and allows explicit clearing", async () => {
    const f = await fixture();
    try {
      let pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      pack = await f.service.createManualBlock({
        operation: "createManualBlock",
        packId: pack.packId,
        expectedRevision: 1,
        title: "元信息块",
        summary: "摘要",
        meta: { characters: ["阿青"], tags: ["伏笔"] },
        selection: {
          mode: "segment",
          chapterId: "c1",
          startCodePoint: 0,
          endCodePoint: 2
        }
      });
      pack = await f.service.updateBlock({
        operation: "updateBlock",
        packId: pack.packId,
        expectedRevision: 2,
        blockId: pack.blocks[0]!.blockId,
        meta: { conflict: "身份暴露" }
      });
      expect(pack.blocks[0]!.meta).toMatchObject({
        characters: ["阿青"],
        tags: ["伏笔"],
        conflict: "身份暴露"
      });
      pack = await f.service.updateBlock({
        operation: "updateBlock",
        packId: pack.packId,
        expectedRevision: 3,
        blockId: pack.blocks[0]!.blockId,
        meta: { tags: [] }
      });
      expect(pack.blocks[0]!.meta.tags).toEqual([]);
      expect(pack.blocks[0]!.meta.characters).toEqual(["阿青"]);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("imports only the selected analysis-source chapter range", async () => {
    const f = await fixture();
    try {
      const pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: {
          kind: "analysis_source",
          sourceId: "source1",
          range: { start: 2, end: 3 }
        }
      });
      expect(pack.chapters.map((chapter) => chapter.chapterId)).toEqual([
        "c2",
        "c3"
      ]);
      expect(pack.chapters.map((chapter) => chapter.order)).toEqual([2, 3]);
      expect(pack.source.range).toEqual({ start: 2, end: 3 });
      expect(pack.source.chapterCount).toBe(2);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("rejects source ranges outside the loaded chapter boundaries", async () => {
    const f = await fixture();
    try {
      await expect(
        f.service.createPackFromSource({
          operation: "createPackFromSource",
          source: {
            kind: "analysis_source",
            sourceId: "source1",
            range: { start: 2, end: 4 }
          }
        })
      ).rejects.toThrow(/来源章节范围无效/);
      expect(await f.service.listPacks()).toHaveLength(0);
      expect(
        await readdir(join(f.root, "story-block-library", "packs"))
      ).toHaveLength(0);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("merges overlapping same-chapter ranges without duplicating text", async () => {
    const f = await fixture();
    try {
      let pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      for (const [startCodePoint, endCodePoint] of [
        [0, 2],
        [1, 3]
      ]) {
        pack = await f.service.createManualBlock({
          operation: "createManualBlock",
          packId: pack.packId,
          expectedRevision: pack.revision,
          title: "片段",
          summary: "重叠选区",
          selection: {
            mode: "segment",
            chapterId: "c1",
            startCodePoint: startCodePoint!,
            endCodePoint: endCodePoint!
          }
        });
      }
      pack = await f.service.mergeBlocks({
        operation: "mergeBlocks",
        packId: pack.packId,
        expectedRevision: pack.revision,
        blockIds: pack.blocks.map((block) => block.blockId)
      });
      expect(pack.blocks[0]!.ranges).toHaveLength(1);
      expect(pack.blocks[0]!.ranges[0]).toMatchObject({
        startCodePoint: 0,
        endCodePoint: 3
      });
      expect(
        (await f.service.readBlockText(pack.packId, pack.blocks[0]!.blockId))
          .text
      ).toBe("甲乙丙");
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("serializes writes across service instances sharing a normalized workspace", async () => {
    const f = await fixture();
    try {
      const pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      const second = new StoryBlockLibraryService({
        workspaceDirectory: join(f.root, "."),
        analysisSources: f.sourceStore
      });
      const results = await Promise.allSettled([
        f.service.updatePackMeta({
          operation: "updatePackMeta",
          packId: pack.packId,
          expectedRevision: 1,
          title: "写入一"
        }),
        second.updatePackMeta({
          operation: "updatePackMeta",
          packId: pack.packId,
          expectedRevision: 1,
          title: "写入二"
        })
      ]);
      expect(
        results.filter((result) => result.status === "fulfilled")
      ).toHaveLength(1);
      expect(
        results.filter((result) => result.status === "rejected")
      ).toHaveLength(1);
      expect((await f.service.getPack(pack.packId)).revision).toBe(2);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("counts emoji as one non-whitespace code point in chapter metadata", async () => {
    const f = await fixture();
    try {
      await f.sourceStore.save({
        id: "emoji_source",
        kind: "txt",
        name: "码点统计",
        chapters: [
          {
            id: "emoji_chapter",
            order: 1,
            title: "emoji",
            sourceName: "fixture",
            text: "A😀 B",
            charCount: 3
          }
        ],
        diagnostics: []
      });
      const pack = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "emoji_source" }
      });
      expect(pack.chapters[0]).toMatchObject({
        charCount: 3,
        codePointLength: 4
      });
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("rejects oversized snapshots before creating a pack directory", async () => {
    const f = await fixture();
    try {
      const original = await f.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "analysis_source", sourceId: "source1" }
      });
      const text = "😀".repeat(1_000_000);
      const chapters = Array.from({ length: 17 }, (_, index) => ({
        chapterId: `large${index + 1}`,
        order: index + 1,
        title: `大章${index + 1}`,
        charCount: 2_000_000,
        codePointLength: 1_000_000,
        textSha256: "a".repeat(64),
        text
      }));
      const oversized = {
        ...original,
        packId: "oversized_pack",
        chapters: chapters.map(({ text: _text, ...chapter }) => chapter),
        source: {
          ...original.source,
          range: { start: 1, end: chapters.length },
          chapterCount: chapters.length
        }
      };
      await expect(f.service.upsertPack(oversized, chapters)).rejects.toThrow(
        /单文件上限/
      );
      expect(await f.service.listPacks()).toHaveLength(1);
      expect(
        await readdir(join(f.root, "story-block-library", "packs"))
      ).toHaveLength(1);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
  it("imports decomposition points across empty chapters without orphan packs", async () => {
    const f = await fixture();
    try {
      const setup = await createDecompositionImportFixture(f.root);
      const pack = await setup.service.createPackFromSource({
        operation: "createPackFromSource",
        source: { kind: "decomposition", jobId: setup.job.id }
      });
      expect(pack.blocks).toHaveLength(1);
      expect(pack.blocks[0]!.ranges.map((range) => range.chapterId)).toEqual([
        "e3"
      ]);
      expect(pack.blocks[0]!.ranges[0]!.chapterOrder).toBe(3);
      expect(pack.chapters.map((chapter) => chapter.chapterId)).toEqual([
        "e2",
        "e3"
      ]);
      expect(pack.source.range).toEqual({ start: 2, end: 3 });
      expect(
        (await setup.service.listPacks()).some(
          (item) => item.packId === pack.packId
        )
      ).toBe(true);

      const incompleteJob = {
        ...setup.job,
        id: "decomp_incomplete",
        status: "stopped" as const
      };
      await setup.state.initialize(incompleteJob, setup.preparation);
      await expect(
        setup.service.createPackFromSource({
          operation: "createPackFromSource",
          source: { kind: "decomposition", jobId: incompleteJob.id }
        })
      ).rejects.toThrow(/只能导入已完成/);

      const missingRecordJob = { ...setup.job, id: "decomp_missing_record" };
      await setup.state.initialize(missingRecordJob, setup.preparation);
      await expect(
        setup.service.createPackFromSource({
          operation: "createPackFromSource",
          source: { kind: "decomposition", jobId: missingRecordJob.id }
        })
      ).rejects.toThrow(/记录缺失/);

      const emptyPointJob = { ...setup.job, id: "decomp_empty_points" };
      await setup.state.initialize(emptyPointJob, setup.preparation);
      await setup.records.save(emptyPointJob, "chronicle:1", {
        kind: "asset",
        asset: {
          kind: "chronicle",
          summary: "空章事件",
          points: [
            {
              title: "无正文",
              summary: "覆盖范围为空",
              startOrder: 2,
              endOrder: 2
            }
          ]
        }
      });
      await expect(
        setup.service.createPackFromSource({
          operation: "createPackFromSource",
          source: { kind: "decomposition", jobId: emptyPointJob.id }
        })
      ).rejects.toThrow(/没有可导入的非空剧情块/);
      expect(await setup.service.listPacks()).toHaveLength(1);
      const packIds = await readdir(
        join(f.root, "story-block-library", "packs")
      );
      expect(packIds).toHaveLength(1);
    } finally {
      await rm(f.root, { recursive: true, force: true });
    }
  });
});
