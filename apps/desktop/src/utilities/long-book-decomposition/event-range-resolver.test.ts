import { describe, expect, it } from "vitest";
import type {
  DecompositionChapterEvent,
  DecompositionRecord,
  DecompositionSubmissionData,
  LongBookDecompositionJob
} from "@maomaoxiezuo/contracts";
import {
  makeRange,
  sha256Text,
  sliceCodePoints
} from "../story-block-library/ranges";
import { resolveChapterEventRanges } from "./event-range-resolver";
import { planChronicleStitchBatches } from "./chronicle-stitch";
import { materializeDecompositionStoryBlocks } from "./story-blocks-materializer";

const text =
  "🐈序章。\n她说：‘拿铃……’\n他接过铃。\n\n灯灭了，🐉飞出。\n屋里安静了。";
const event = (
  localId: string,
  startAnchor?: string,
  endAnchor?: string
): DecompositionChapterEvent => ({
  localId,
  title: localId,
  summary: "合成事件",
  startAnchor,
  endAnchor
});
const resolve = (events: DecompositionChapterEvent[]) =>
  resolveChapterEventRanges("c1", 1, text, events);

describe("resolveChapterEventRanges", () => {
  it("keeps the whole nonempty chapter for a single event", () => {
    expect(resolve([event("first")])[0]?.resolvedRange).toMatchObject({
      startCodePoint: 0,
      endCodePoint: Array.from(text).length,
      sha256: sha256Text(text),
      coverage: "full_chapter"
    });
    expect(resolve([])[0]?.resolvedRange).toMatchObject({
      coverage: "full_chapter",
      sha256: sha256Text(text)
    });
    expect(
      resolveChapterEventRanges("empty", 1, "", [event("first")])[0]
        ?.resolvedRange
    ).toBeUndefined();
  });

  it("uses source code points and preserves the exact quote across punctuation, whitespace and emoji", () => {
    const events = resolve([
      event("first", "她说: '拿铃...' 他接", "过铃。"),
      event("second", "灯灭了, 🐉飞出.", "屋里安静了。")
    ]);
    const expected = [
      "她说：‘拿铃……’\n他接过铃。",
      "灯灭了，🐉飞出。\n屋里安静了。"
    ];
    for (const [index, item] of events.entries()) {
      const range = item.resolvedRange!;
      expect(range.coverage).toBe("verified_event");
      expect(
        sliceCodePoints(text, range.startCodePoint, range.endCodePoint)
      ).toBe(expected[index]);
      expect(range.sha256).toBe(sha256Text(expected[index]!));
    }
    expect(events[0]?.resolvedRange?.startCodePoint).toBe(5);
  });

  it("falls back when anchors have multiple plausible pairs", () => {
    const repeated = "开门，猫出来，关门。开门，狗出来，关门。";
    const readings = resolveChapterEventRanges("repeat", 1, repeated, [
      event("ambiguous", "开门", "关门"),
      event("second", "狗出来", "关门")
    ]);
    expect(readings[0]?.resolvedRange).toMatchObject({
      coverage: "full_chapter",
      sha256: sha256Text(repeated)
    });
    expect(readings[1]?.resolvedRange?.coverage).toBe("verified_event");
  });

  it("finds the valid tail after an earlier backwards occurrence", () => {
    const repeatedTail = "收铃。🐈出门寻铃，找到后收铃。";
    const [result] = resolveChapterEventRanges("tail", 1, repeatedTail, [
      event("first", "🐈出门", "收铃"),
      event("second")
    ]);
    expect(result?.resolvedRange).toMatchObject({
      coverage: "verified_event",
      startCodePoint: 3,
      sha256: sha256Text("🐈出门寻铃，找到后收铃")
    });
  });

  it("falls back for missing or backward quotes and keeps earlier successful matches", () => {
    const events = resolve([
      event("first", "灯灭了", "屋里安静了"),
      event("backward", "她说", "他接过铃"),
      event("missing", "不存在", "不存在")
    ]);
    expect(events.map(({ resolvedRange }) => resolvedRange?.coverage)).toEqual([
      "verified_event",
      "full_chapter",
      "full_chapter"
    ]);
  });
});

const chapters = [
  { chapterId: "c1", order: 1, title: "第一章", text },
  { chapterId: "c2", order: 2, title: "第二章", text: "铜铃又响了。" }
];
const job = {
  id: "job",
  chunks: [{ id: "chunk:1", chapterIds: ["c1"] }],
  chronicleSegments: [
    { id: "chronicle:1", chunkIds: ["chunk:1"] },
    { id: "chronicle:2", chunkIds: ["chunk:1"] }
  ],
  units: Object.fromEntries(
    ["chronicle:1", "chronicle:2", "chronicle:stitch", "reading:c1"].map(
      (id) => [id, { status: "done" }]
    )
  )
} as unknown as LongBookDecompositionJob;
const chronicle = (
  startOrder: number,
  endOrder: number,
  sourceEventRefs?: string[]
): DecompositionSubmissionData => ({
  kind: "asset",
  asset: {
    kind: "chronicle",
    summary: "合成编年",
    points: [
      {
        startOrder,
        endOrder,
        title: "铜铃",
        summary: "得知铜铃去向",
        sourceEventRefs
      }
    ]
  }
});
const record = (data?: DecompositionSubmissionData) =>
  data ? ({ data } as DecompositionRecord) : undefined;

describe("materializeDecompositionStoryBlocks", () => {
  it("uses verified event slices only for single-chapter points", async () => {
    const chapterEvents = resolve([
      event("first", "她说", "他接过铃。"),
      event("second", "灯灭了", "屋里安静了。")
    ]);
    const records = new Map([
      [
        "reading:c1",
        record({
          kind: "reading",
          card: {
            chunkId: "chunk:1",
            chapters: [
              {
                chapterId: "c1",
                order: 1,
                title: "第一章",
                summary: "测试",
                chapterEvents,
                events: [],
                characters: []
              }
            ],
            characters: [],
            world: [],
            plot: { events: [], foreshadowing: [] },
            style: { notes: [], excerpts: [] }
          }
        })
      ],
      ["chronicle:1", record(chronicle(1, 1, ["c1:first"]))],
      ["chronicle:2", record(chronicle(1, 2, ["c1:first"]))]
    ]);
    const blocks = await materializeDecompositionStoryBlocks(
      job,
      chapters,
      async (id) => records.get(id)
    );
    expect(blocks[0]).toMatchObject({
      scopeKind: "single_chapter_segment",
      ranges: [chapterEvents[0]!.resolvedRange]
    });
    expect(blocks[1]).toMatchObject({
      scopeKind: "cross_chapter_full",
      ranges: chapters.map((chapter) =>
        makeRange(chapter, 0, Array.from(chapter.text).length, "full_chapter")
      )
    });
  });

  it("unites boundary points with combined metadata and ordered full chapters", async () => {
    const records = new Map([
      ["chronicle:1", record(chronicle(1, 1))],
      ["chronicle:2", record(chronicle(2, 2))],
      [
        "chronicle:stitch",
        record({
          kind: "asset",
          asset: {
            kind: "chronicle-stitch",
            merges: [
              {
                pointRefs: [
                  { unitId: "chronicle:2", pointIndex: 0 },
                  { unitId: "chronicle:1", pointIndex: 0 }
                ],
                title: "铜铃的回响",
                summary: "铜铃先被接过，后来再次响起。",
                meta: { characters: ["铃主"], tags: ["转折"] }
              }
            ]
          }
        })
      ]
    ]);
    const [block, ...rest] = await materializeDecompositionStoryBlocks(
      job,
      chapters,
      async (id) => records.get(id)
    );
    expect(rest).toEqual([]);
    expect(block).toMatchObject({
      title: "铜铃的回响",
      scopeKind: "cross_chapter_full",
      chapterLabel: "第1–2章 · 整章全文",
      meta: { characters: ["铃主"], tags: ["转折"] },
      ranges: chapters.map(({ order, text }) => ({
        chapterOrder: order,
        sha256: sha256Text(text),
        coverage: "full_chapter"
      }))
    });
  });
});

it("rejects a point shared by two otherwise valid boundary batches", async () => {
  const third = {
    chapterId: "c3",
    order: 3,
    title: "第三章",
    text: "铃声停了。"
  };
  const unitIds = ["chronicle:1", "chronicle:2", "chronicle:3"];
  const split = {
    ...job,
    chronicleSegments: unitIds.map((id) => ({ id, chunkIds: [] })),
    units: {
      ...Object.fromEntries(unitIds.map((id) => [id, { status: "done" }])),
      "chronicle:stitch:1": {
        status: "done",
        stitchBatch: { startBoundary: 0, endBoundary: 1 }
      },
      "chronicle:stitch:2": {
        status: "done",
        stitchBatch: { startBoundary: 1, endBoundary: 2 }
      }
    }
  } as unknown as LongBookDecompositionJob;
  const records = new Map(
    unitIds.map((id, index) => [id, record(chronicle(index + 1, index + 1))])
  );
  for (const index of [0, 1])
    records.set(
      `chronicle:stitch:${index + 1}`,
      record({
        kind: "asset",
        asset: {
          kind: "chronicle-stitch",
          merges: [
            {
              title: "铃声",
              summary: "持续的铃声。",
              pointRefs: unitIds
                .slice(index, index + 2)
                .map((unitId) => ({ unitId, pointIndex: 0 }))
            }
          ]
        }
      })
    );
  await expect(
    materializeDecompositionStoryBlocks(
      split,
      [...chapters, third],
      async (id) => records.get(id)
    )
  ).rejects.toThrow("不能重复引用同一剧情点");

  records.delete("chronicle:stitch:2");
  const blocks = await materializeDecompositionStoryBlocks(
    split,
    [...chapters, third],
    async (id) => records.get(id)
  );
  expect(blocks.map(({ chapterLabel }) => chapterLabel)).toEqual([
    "第1–2章 · 整章全文",
    "第3章 · 整章全文"
  ]);
});

it("keeps one stitch batch when the exact boundary brief fits", () => {
  const modelJob = {
    ...job,
    models: { integration: { contextWindow: 16000, maxTokens: 4096 } }
  } as LongBookDecompositionJob;
  const segments = Array.from({ length: 9 }, (_, index) => ({
    unitId: `chronicle:${index + 1}`,
    points: [
      {
        title: "铜铃",
        summary: "还在找铜铃。",
        startOrder: index + 1,
        endOrder: index + 1
      }
    ]
  }));
  expect(planChronicleStitchBatches(modelJob, segments)).toEqual([
    { startBoundary: 0, endBoundary: 8 }
  ]);
});
