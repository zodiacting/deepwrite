import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import type { CommandEnvelope, CommandResult } from "@maomaoxiezuo/contracts";
import { LongWorkspaceService } from "../../../utilities/long-workspace-service";
import { withStoryBlockLibraryCommands } from "../../../utilities/story-block-library/commands";
import { StoryBlockLibraryService } from "../../../utilities/story-block-library/service";
import { LongBookAnalysisSourceStore } from "../sources/long-book-source-store";
import { blockIdFor, digest } from "./block-identity";
import { FusionCore } from "./source-core";
import { PlotFusionSourceReader } from "./source-reader";
import { uniqueSourceText } from "./wire-coverage";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});
const updatedAt = "2026-12-21T00:00:00.000Z";

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "fusion-story-pack-"));
  roots.push(root);
  const analysisSources = new LongBookAnalysisSourceStore(root);
  await analysisSources.save({
    id: "original",
    kind: "txt",
    name: "Fixture",
    chapters: ["甲🐉乙丙", "丁戊"].map((text, index) => ({
      id: `c${index + 1}`,
      title: `Test chapter ${index + 1}`,
      sourceName: "fixture",
      order: index + 1,
      text,
      charCount: Array.from(text).length
    })),
    diagnostics: []
  });
  const service = new StoryBlockLibraryService({
    workspaceDirectory: root,
    analysisSources
  });
  const imported = await service.createPackFromSource({
    operation: "createPackFromSource",
    title: "Local events",
    source: { kind: "analysis_source", sourceId: "original" }
  });
  const first = await service.createManualBlock({
    operation: "createManualBlock",
    packId: imported.packId,
    expectedRevision: imported.revision,
    title: "First event",
    summary: "A dragon appears",
    meta: { tags: ["arrival"], characters: ["Dragon"], conflict: "Blocked" },
    selection: {
      mode: "segment",
      chapterId: "c1",
      startCodePoint: 1,
      endCodePoint: 3
    }
  });
  const pack = await service.createManualBlock({
    operation: "createManualBlock",
    packId: first.packId,
    expectedRevision: first.revision,
    title: "Both chapters",
    summary: "New paths",
    selection: { mode: "chapters", chapterIds: ["c1", "c2"] }
  });
  const dispatch = withStoryBlockLibraryCommands(
    new LongWorkspaceService({ userDataPath: root }),
    async (command) => {
      const payload =
        command.type === "long.list"
          ? { updatedAt, books: [] }
          : command.type === "longBookAnalysis.coreSource"
            ? command.payload.operation === "load" && command.payload.sourceId
              ? await analysisSources.load(
                  command.payload.sourceId,
                  command.payload.sourceRevision
                )
              : { sources: [] }
            : [];
      return { status: "accepted", requestId: command.id, payload };
    }
  );
  const core = vi.fn(
    async (command: CommandEnvelope): Promise<CommandResult> => {
      return dispatch(command, () => {});
    }
  );
  const context = { core, getWorkspaceDirectory: async () => root };
  return {
    service,
    pack,
    context,
    reader: new PlotFusionSourceReader(context)
  };
}

it("uses the existing Core read operations and projects versioned catalog blocks and metadata", async () => {
  const { reader, context, pack } = await fixture();
  const core = new FusionCore(context);
  expect(await core.storyBlockPacks()).toHaveLength(1);
  expect(await core.storyBlockPack(pack.packId)).toEqual(pack);
  expect(await reader.listSources()).toContainEqual({
    kind: "story_block_pack",
    id: pack.packId,
    title: pack.title,
    chapterCount: 2
  });
  const { blocks } = await reader.listChapters({
    kind: "story_block_pack",
    packId: pack.packId
  });
  expect(blocks).toHaveLength(2);
  expect(blocks?.[0]).toMatchObject({
    title: "First event",
    summary: "A dragon appears",
    charCount: 2,
    estimatedTokens: pack.blocks[0]!.estimatedTokens,
    meta: { characters: ["Dragon"], conflict: "Blocked", tags: ["arrival"] },
    sourceRef: {
      packRevision: pack.revision,
      blockRevision: 1,
      scopeKind: "single_chapter_segment"
    }
  });
  const ref = blocks![0]!.sourceRef;
  if (ref.kind !== "story_block_pack")
    throw new Error("Expected pack reference");
  expect(
    blockIdFor({ ...ref, chapterLabel: "New label", packTitle: "New title" })
  ).toBe(blocks![0]!.blockId);
  expect(blockIdFor({ ...ref, blockRevision: 2 })).not.toBe(
    blocks![0]!.blockId
  );
  const preview = await reader.previewBlock({ sourceRef: ref });
  expect(preview.text).toBe("🐉乙");
  expect(preview.contentHash).toBe(digest("🐉乙"));
  expect(preview.sourceEdition).toEqual([
    "saved",
    pack.source.sourceId,
    pack.source.sourceRevision,
    pack.source.fingerprint
  ]);
  expect(preview.segments).toEqual([
    { chapterId: "c1", startCodePoint: 1, endCodePoint: 3, text: "🐉乙" }
  ]);
});

it("deduplicates overlapping ranges by chapter and Unicode code point", async () => {
  const { reader, pack } = await fixture();
  const { blocks } = await reader.listChapters({
    kind: "story_block_pack",
    packId: pack.packId
  });
  const [first, second] = blocks!;
  const coverage = new Map<string, [number, number][]>();
  const preview = await reader.previewBlock({ sourceRef: first!.sourceRef });
  expect(uniqueSourceText(first!, preview, coverage).charCount).toBe(2);
  const whole = await reader.previewBlock({ sourceRef: second!.sourceRef });
  expect(whole.text).toBe("甲🐉乙丙\n丁戊");
  const uncovered = uniqueSourceText(second!, whole, coverage);
  expect(uncovered.charCount).toBe(4);
  expect(uncovered.text).toContain("码点 0–1]\n甲");
  expect(uncovered.text).toContain("码点 3–4]\n丙");
  expect(uncovered.text).toContain("丁戊");
  expect(uncovered.text).not.toContain("🐉乙");
});

it("deduplicates pack text against the same saved analysis source edition", async () => {
  const { reader, pack } = await fixture();
  const { blocks } = await reader.listChapters({
    kind: "story_block_pack",
    packId: pack.packId
  });
  const [block] = blocks!;
  const fromPack = await reader.previewBlock({ sourceRef: block!.sourceRef });
  const fromSaved = await reader.previewBlock({
    sourceRef: {
      kind: "saved",
      sourceId: pack.source.sourceId!,
      revision: pack.source.sourceRevision!,
      fingerprint: pack.source.fingerprint,
      chapterIds: ["c1"],
      startChapterIndex: 0,
      endChapterIndex: 0,
      sourceName: "Fixture",
      chapterLabel: "Chapter 1"
    }
  });
  expect(fromSaved.sourceEdition).toEqual(fromPack.sourceEdition);
  const coverage = new Map<string, [number, number][]>();
  expect(uniqueSourceText(fromSaved.block, fromSaved, coverage).charCount).toBe(
    4
  );
  const duplicate = uniqueSourceText(block!, fromPack, coverage);
  expect(duplicate.charCount).toBe(0);
  expect(duplicate.text).not.toContain(fromPack.text);
});

it("rejects pack drift, block drift, mismatched ranges and altered bytes", async () => {
  const { reader, pack, service, context } = await fixture();
  const { blocks } = await reader.listChapters({
    kind: "story_block_pack",
    packId: pack.packId
  });
  const ref = blocks![0]!.sourceRef;
  if (ref.kind !== "story_block_pack")
    throw new Error("Expected pack reference");
  await expect(
    reader.previewBlock({
      sourceRef: { ...ref, blockRevision: ref.blockRevision + 1 }
    })
  ).rejects.toThrow(/版次/u);
  const other = { ...ref.ranges[0]!, sha256: "a".repeat(64) };
  await expect(
    reader.previewBlock({ sourceRef: { ...ref, ranges: [other] } })
  ).rejects.toThrow(/范围/u);
  const actual = await service.readBlockText(ref.packId, ref.blockId);
  context.core.mockImplementationOnce(async (command) => ({
    status: "accepted",
    requestId: command.id,
    payload: {
      ...actual,
      text: "🐲乙",
      contentHash: digest("🐲乙"),
      segments: actual.segments.map((segment) => ({ ...segment, text: "🐲乙" }))
    }
  }));
  await expect(reader.previewBlock({ sourceRef: ref })).rejects.toThrow(
    /完整性/u
  );
  await service.updatePackMeta({
    operation: "updatePackMeta",
    packId: ref.packId,
    expectedRevision: ref.packRevision,
    title: "Renamed"
  });
  await expect(reader.previewBlock({ sourceRef: ref })).rejects.toThrow(
    /版次/u
  );
});
