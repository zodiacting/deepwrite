import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, expect, vi, afterEach } from "vitest";
import type {
  CommandEnvelope,
  CommandResult,
  PlotFusionSourceRef
} from "@maomaoxiezuo/contracts";
import { decompositionFixture } from "../../../utilities/long-book-decomposition/test-support";
import { LongWorkspaceService } from "../../../utilities/long-workspace-service";
import { withLongBookAnalysisSources } from "../../../utilities/long-book-analysis-sources";
import { uniqueSourceText } from "./wire-coverage";
import { PlotFusionSourceReader } from "./source-reader";
import { blockIdFor, digest } from "./block-identity";
import { resolvePlotFusionSliceTask } from "./task-resolution";
import { ExtrasAgentConfigStore } from "../config-store";
import type { PlotFusionReferenceLibrary } from "./reference-library";
vi.setConfig({ testTimeout: 30000 });
let root: string;
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});
it("pins the revision for saved and chronicle sources, validates IDs and bounds adjacent evidence", async () => {
  const f = await decompositionFixture("materials", 4);
  root = f.root;
  const { source } = f;
  const unitId = "chronicle:1";
  const next = source.chapters[3]!;
  const reading = `reading:${next.id}`;
  const chunkId = f.job.chunks.find((c) => c.chapterIds.includes(next.id))!.id;
  const job = {
    ...f.job,
    status: "completed",
    units: {
      [reading]: {
        phase: "read",
        status: "done",
        attempts: 1,
        inputRevision: "reading",
        updatedAt: f.job.updatedAt
      },
      [unitId]: {
        phase: "integrate",
        status: "done",
        attempts: 1,
        inputRevision: "input",
        updatedAt: f.job.updatedAt
      }
    }
  };
  const point = {
    title: "铜铃现身",
    summary: "从寻找到发现。",
    startOrder: 2,
    endOrder: 3
  };
  const core = vi.fn(
    withLongBookAnalysisSources(
      async (command: CommandEnvelope): Promise<CommandResult> => {
        if (command.type !== "longBookDecomposition.coreAccess")
          throw new Error("unexpected read");
        const p = command.payload;
        expect(p.jobId).toBe(job.id);
        if (p.operation === "get") {
          expect(p.recover).toBe(false);
          return { status: "accepted", requestId: command.id, payload: job };
        }
        expect(p.operation).toBe("unit");
        if (p.unitId === reading)
          return {
            status: "accepted",
            requestId: command.id,
            payload: {
              unitId: reading,
              refs: [],
              records: [
                {
                  unitId: reading,
                  data: {
                    kind: "reading",
                    card: {
                      chunkId,
                      chapters: [
                        {
                          chapterId: next.id,
                          order: 4,
                          title: next.title,
                          summary: "旅客抵达渡口。",
                          events: [],
                          characters: []
                        }
                      ],
                      characters: [],
                      world: [],
                      plot: { events: [], foreshadowing: [] },
                      style: {
                        notes: [],
                        excerpts: [
                          { chapterOrder: 4, text: next.text, why: "文风" }
                        ]
                      }
                    }
                  }
                }
              ]
            }
          };
        expect(p.unitId).toBe(unitId);
        return {
          status: "accepted",
          requestId: command.id,
          payload: {
            unitId,
            refs: [],
            records: [
              {
                unitId,
                data: {
                  kind: "asset",
                  asset: { kind: "chronicle", summary: "旅途", points: [point] }
                }
              }
            ]
          }
        };
      }
    )
  );
  const context = { core, getWorkspaceDirectory: async () => root };
  const reader = new PlotFusionSourceReader(context);
  const saved: PlotFusionSourceRef = {
    kind: "saved",
    sourceId: source.id,
    sourceName: source.name,
    revision: 1,
    fingerprint: source.fingerprint!,
    startChapterIndex: 1,
    endChapterIndex: 2,
    chapterIds: source.chapters.slice(1, 3).map((c) => c.id),
    chapterLabel: "二至三章"
  };
  const old = source.chapters
    .slice(1, 3)
    .map((c) => c.text)
    .join("\n\n");
  const chapters = source.chapters.map((c) => ({
    ...c,
    text: "新版",
    charCount: 2
  }));
  await f.sources.saveChapters({
    sourceId: source.id,
    baseRevision: 1,
    chapters
  });
  expect(
    await reader.listChapters({ kind: "saved", sourceId: source.id })
  ).toMatchObject({ revision: 2 });
  const a = await reader.previewBlock({ sourceRef: saved });
  expect(a.text).toBe(old);
  expect(a.contentHash).toBe(digest(old));
  const renamed = { ...saved, sourceName: "改名", chapterLabel: "2-3" };
  expect(blockIdFor(renamed)).toBe(a.block.blockId);
  await expect(
    reader.previewBlock({
      sourceRef: { ...saved, fingerprint: "0".repeat(64) }
    })
  ).rejects.toThrow(/指纹/);
  await expect(
    reader.previewBlock({
      sourceRef: { ...saved, chapterIds: [...saved.chapterIds].reverse() }
    })
  ).rejects.toThrow(/顺序/);
  const blocks = await reader.listDecompositionBlocks(job.id);
  expect(blocks).toHaveLength(1);
  const [b] = blocks;
  expect(b).toMatchObject({
    title: point.title,
    summary: point.summary,
    sourceRef: {
      kind: "decomposition",
      unitId,
      startOrder: 2,
      endOrder: 3,
      sourceId: source.id
    }
  });
  const ref = b!.sourceRef;
  if (ref.kind !== "decomposition") throw new Error("wrong ref");
  const decomposed = await reader.previewBlock({ sourceRef: ref });
  expect(decomposed.text).toBe(old);
  expect(decomposed.segments).toHaveLength(2);
  expect(blockIdFor({ ...ref, pointId: "another" })).not.toBe(b!.blockId);
  expect(blockIdFor({ ...ref, unitId: "other-unit" })).not.toBe(b!.blockId);
  const coverage = new Map<string, [number, number][]>();
  expect(
    uniqueSourceText(decomposed.block, decomposed, coverage).charCount
  ).toBeGreaterThan(0);
  expect(uniqueSourceText(a.block, a, coverage).charCount).toBe(0);
  expect(
    uniqueSourceText(decomposed.block, decomposed, coverage).charCount
  ).toBe(0);
  await expect(
    reader.previewBlock({ sourceRef: { ...ref, endOrder: 4 } })
  ).rejects.toThrow(/情节点/);
  await expect(
    reader.previewBlock({ sourceRef: { ...ref, sourceId: "other" } })
  ).rejects.toThrow(/来源/);
  const slice = {
    agentId: "plot-fusion-slice" as const,
    profileId: "default",
    input: {
      sourceId: source.id,
      revision: 1,
      startChapterIndex: 1,
      endChapterIndex: 2
    }
  };
  const profiles = new ExtrasAgentConfigStore(root);
  const result = await resolvePlotFusionSliceTask(reader, profiles, slice, {
    contextWindow: 16000
  });
  expect(result.task.input).toMatchObject({
    revision: 1,
    chapters: [
      { index: 1, sample: source.chapters[1]!.text },
      { index: 2, sample: source.chapters[2]!.text }
    ]
  });
  await expect(
    resolvePlotFusionSliceTask(reader, profiles, slice, { contextWindow: 50 })
  ).rejects.toThrow(/模型窗口/);
  await expect(
    reader.sliceInput({ ...slice.input, endChapterIndex: 4 })
  ).rejects.toThrow(/超出/);
  job.units[unitId]!.status = "skipped";
  expect(await reader.listDecompositionBlocks(job.id)).toEqual([]);
  const historic = await reader.previewBlock({
    sourceRef: {
      ...ref,
      unitId: reading,
      pointId: `${reading}:0`,
      startOrder: 4,
      endOrder: 4
    }
  });
  expect(historic.text).toBe(next.text);
});
it("pages the real long body, not its card, using only Core read commands and a stable version", async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "pf-long-")));
  const longs = new LongWorkspaceService({ userDataPath: join(root, "data") });
  const { book } = await longs.create(root, { title: "小城", genre: "悬疑" });
  const chapter = book.workspaceIndex.chapters[0]!;
  const text = "原稿🏮。".repeat(7800);
  await longs.writeDocument({
    bookId: book.id,
    fileId: chapter.body.id,
    content: text
  });
  const core = vi.fn(
    async (command: CommandEnvelope): Promise<CommandResult> => {
      let payload: unknown;
      if (command.type === "long.getWorkspaceIndex")
        payload = await longs.getWorkspaceIndex(command.payload);
      else if (command.type === "long.readDocument") {
        expect(command.payload.fileId).toBe(chapter.body.id);
        payload = await longs.readDocument({
          ...command.payload,
          maxCharacters: 4000
        });
      } else if (command.type === "long.list") payload = await longs.list();
      else throw new Error("unexpected core write");
      return { status: "accepted", requestId: command.id, payload };
    }
  );
  const reader = new PlotFusionSourceReader({
    core,
    getWorkspaceDirectory: async () => null
  });
  const catalog = await reader.listChapters({ kind: "long", bookId: book.id });
  expect(catalog.chapters[0]?.id).toBe(chapter.chapterCardId);
  const sourceRef: PlotFusionSourceRef = {
    kind: "long",
    bookId: book.id,
    chapterCardIds: [chapter.chapterCardId],
    bookTitle: book.title,
    bookUpdatedAt: catalog.bookUpdatedAt!,
    chapterLabel: "第一章"
  };
  expect((await reader.previewBlock({ sourceRef })).text).toBe(text);
  expect(
    core.mock.calls.filter(([c]) => c.type === "long.readDocument").length
  ).toBeGreaterThan(1);
  await expect(
    reader.previewBlock({
      sourceRef: { ...sourceRef, chapterCardIds: ["wrong"] }
    })
  ).rejects.toThrow(/顺序/);
  await expect(
    reader.previewBlock({
      sourceRef: { ...sourceRef, bookUpdatedAt: "2020-01-01T00:00:00.000Z" }
    })
  ).rejects.toThrow(/版次/);
  const sources = await reader.listSources();
  expect(sources.some((s) => s.kind === "long" && s.id === book.id)).toBe(true);
  expect(
    (await reader.listSources(book.id)).some(
      (source) => source.kind === "long" && source.id === book.id
    )
  ).toBe(false);
  expect(sources.map((source) => source.kind)).not.toContain("shelf");
  const legacyRef: PlotFusionSourceRef = {
    kind: "shelf",
    workId: "retired-local-shelf",
    episodeKey: "legacy-episode",
    title: "旧精选事件",
    chapterLabel: "第1章",
    passages: ["会话保存的历史摘句"]
  };
  const proof = await reader.previewBlock({ sourceRef: legacyRef });
  expect(proof.text).toBe("会话保存的历史摘句");
});

it.each([
  { label: "zero order", orders: [0] },
  { label: "duplicate order", orders: [1, 2, 2] }
])("rejects reference chapters with $label", async ({ orders }) => {
  const index = {
    catalogBookId: "book",
    editionId: "edition",
    title: "测试书",
    author: "测试作者",
    genre: "测试题材",
    chapters: orders.map((order, position) => ({
      chapterId: `c${position + 1}`,
      order,
      title: `第${order}章`,
      charCount: 1,
      codePointLength: 1,
      blobKey: "blob",
      blobSha256: "a".repeat(64),
      blobBytes: 1,
      textSha256: "b".repeat(64)
    })),
    cards: []
  };
  const reader = new PlotFusionSourceReader(
    {
      core: vi.fn(async (command: CommandEnvelope): Promise<CommandResult> => ({
        status: "accepted",
        requestId: command.id,
        payload: {}
      })),
      getWorkspaceDirectory: async () => null
    },
    { getBookIndex: async () => index } as unknown as PlotFusionReferenceLibrary
  );
  await expect(
    reader.listChapters({
      kind: "reference",
      catalogBookId: "book",
      editionId: "edition"
    })
  ).rejects.toThrow("参考书章节序号");
});

it("returns official reference blocks in strict chapter order without a local shelf", async () => {
  const reader = new PlotFusionSourceReader(
    {
      core: vi.fn(async (command: CommandEnvelope): Promise<CommandResult> => ({
        status: "accepted",
        requestId: command.id,
        payload: { updatedAt: "2026-12-20T00:00:00.000Z", books: [] }
      })),
      getWorkspaceDirectory: async () => null
    },
    {
      listSources: async () => [
        {
          kind: "reference" as const,
          id: "book:edition",
          title: "测试书 · 测试",
          chapterCount: 18,
          catalogBookId: "book",
          editionId: "edition"
        }
      ],
      getBookIndex: async () => ({
        catalogBookId: "book",
        editionId: "edition",
        title: "测试书",
        author: "测试",
        genre: "测试",
        chapters: [
          ...Array.from({ length: 17 }, (_, index) => ({
            chapterId: `c${index + 2}`,
            order: index + 2,
            title: `第${index + 1}章`,
            charCount: 1,
            codePointLength: 1,
            blobKey: "blob",
            blobSha256: "a".repeat(64),
            blobBytes: 1,
            textSha256: "b".repeat(64)
          })).reverse(),
          {
            chapterId: "c1",
            order: 1,
            title: "正文前内容",
            charCount: 1,
            codePointLength: 1,
            blobKey: "blob",
            blobSha256: "a".repeat(64),
            blobBytes: 1,
            textSha256: "b".repeat(64)
          }
        ],
        cards: [
          ...[4, 1, 3, 2].map((order) => ({
            blockId: `b${order}`,
            blockRevision: 1,
            title: `卡${order}`,
            summary: "摘要",
            kind: "reviewed-scene",
            chapterLabel: `第${order}章 · 共1章`,
            ranges: [
              {
                chapterId: `c${order + 1}`,
                startCodePoint: 0,
                endCodePoint: 1,
                sha256: "c".repeat(64)
              }
            ],
            charCount: 1
          })),
          ...[
            { title: "旧卡", chapterLabel: "第16–18章" },
            { title: "新卡", chapterLabel: "第15–17章 · 共3章（发布标注）" }
          ].map(({ title, chapterLabel }) => ({
            blockId: title,
            blockRevision: 1,
            title,
            summary: "摘要",
            kind: "reviewed-arc",
            chapterLabel,
            ranges: [18, 16, 17].map((order) => ({
              chapterId: `c${order}`,
              startCodePoint: 0,
              endCodePoint: 1,
              sha256: "d".repeat(64)
            })),
            charCount: 3
          }))
        ]
      }),
      refreshCatalog: async () => ({ ready: true, message: "ok" }),
      prefetch: async () => ({
        readyChapters: 0,
        totalChapters: 0,
        missingChapters: []
      }),
      readBlock: async () => ({ text: "证据", segments: [] })
    } as unknown as PlotFusionReferenceLibrary
  );
  const sources = await reader.listSources();
  expect(sources.some((source) => source.kind === "reference")).toBe(true);
  expect(sources.map((source) => source.kind)).not.toContain("shelf");
  const reference = await reader.listChapters({
    kind: "reference",
    catalogBookId: "book",
    editionId: "edition"
  });
  expect(reference.chapters.map((chapter) => chapter.title)).toEqual([
    "正文前内容",
    ...Array.from({ length: 17 }, (_, index) => `第${index + 1}章`)
  ]);
  expect(reference.blocks?.map((block) => block.title)).toEqual([
    "卡1",
    "卡2",
    "卡3",
    "卡4",
    "旧卡",
    "新卡"
  ]);
  const legacyLabel = reference.blocks?.find(
    (block) => block.title === "旧卡"
  )?.sourceRef;
  const currentLabel = reference.blocks?.find(
    (block) => block.title === "新卡"
  )?.sourceRef;
  expect(legacyLabel?.chapterLabel).toBe("第15–17章 · 共3章");
  expect(currentLabel?.chapterLabel).toBe("第15–17章 · 共3章（发布标注）");
  expect(
    currentLabel?.kind === "reference" &&
      currentLabel.ranges.map((range) => range.chapterId)
  ).toEqual(["c16", "c17", "c18"]);
});
