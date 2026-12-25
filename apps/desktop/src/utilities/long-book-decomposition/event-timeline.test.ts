import { afterEach, describe, expect, it } from "vitest";
import {
  decompositionEvidenceBudget,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import { PlotFusionSourceReader } from "../../extras/agents/plot-fusion/source-reader";
import { briefTokens } from "./brief-text";
import {
  chronicleBoundaries,
  planChronicleStitchBatches,
  stitchBoundaryLines,
  stitchBriefTitle,
  stitchSegmentSlice,
  validateChronicleStitch
} from "./chronicle-stitch";
import { runDecompositionFaux } from "./faux-run.test-support";
import { cleanupDecompositionRoots } from "./fixture-cleanup.test-support";
import { decompositionFixture } from "./test-support";
import { addDecompositionUnit } from "./workflow";
import { queryDecomposition } from "./query";

const roots: string[] = [];
afterEach(() => cleanupDecompositionRoots(roots));
const unitId = "chronicle:1";
const stitchId = "chronicle:stitch";
const rescue = [
  "小满失足落水。",
  "船夫扔下救生绳，小满抓住绳头。",
  "船夫拉小满上岸。🐈"
];
const independent = [
  "小满去还书。小满按时归还了所有借书。",
  "小满跑完全程。小满赢得短跑金牌。",
  "小满拆开旧钟。小满修好了母亲的钟。"
];
const point = (summary: string, index: number) => ({
  title: summary,
  summary,
  startOrder: index + 1,
  endOrder: index + 1
});
const merge = (...indices: number[]) => ({
  title: "船夫救起小满",
  summary: rescue.join(""),
  pointRefs: indices.map((pointIndex) => ({ unitId, pointIndex }))
});

describe("event-based light decomposition", { timeout: 45_000 }, () => {
  it.each([true, false])(
    "reviews a chapter-by-chapter chronicle, merging only on a positive decision: %s",
    async (sameEvent) => {
      const texts = sameEvent ? rescue : independent;
      const f = await decompositionFixture(
        "story-blocks",
        texts.length,
        (n) => texts[n - 1]!
      );
      roots.push(f.root);
      const completed = await runDecompositionFaux(f, "done", (input) => {
        if (input.data.kind === "reading") {
          const c = input.data.card.chapters[0]!;
          c.chapterEvents = [
            {
              localId: "e1",
              characters: ["小满"],
              eventThread: sameEvent ? "落水救援" : texts[c.order - 1]!,
              title: texts[c.order - 1]!,
              summary: c.summary
            }
          ];
        }
        if (input.unitId === unitId)
          return {
            ...input,
            data: {
              kind: "asset",
              asset: {
                kind: "chronicle",
                summary: "三个进展",
                points: texts.map(point)
              }
            }
          };
        if (input.unitId === stitchId)
          return {
            ...input,
            data: {
              kind: "asset",
              asset: {
                kind: "chronicle-stitch",
                merges: sameEvent ? [merge(0, 1, 2)] : []
              }
            }
          };
        return input;
      });
      const job = await f.service.state.load(completed.id);
      const brief = await queryDecomposition(job, f.root, f.service.reader, {
        kind: "brief",
        unitIds: [unitId]
      });
      expect(brief.content.includes("↳ 第2章")).toBe(sameEvent);
      if (!sameEvent) {
        expect(brief.content).toContain("人物：小满");
        expect(brief.content).not.toContain("原文衔接参考");
      }
      expect(job.status).toBe("completed");
      expect(job.units[stitchId]).toMatchObject({
        status: "done",
        stitchBatch: { pointWindow: [0, 2] }
      });
      const packId = job.storyBlockPackId!;
      const pack = await f.service.storyBlocks.getPack(packId);
      expect(pack.blocks).toHaveLength(sameEvent ? 1 : 3);
      if (!sameEvent) {
        expect(pack.blocks.map((b) => b.title)).toEqual(independent);
        return;
      }
      expect(pack.blocks[0]?.ranges.map((r) => r.chapterOrder)).toEqual([
        1, 2, 3
      ]);
      expect(pack.blocks[0]?.derivedFromBlockIds).toHaveLength(3);
      // A decomposition pick must not bypass stitching by reading raw unit records.
      const core = async (command: CommandEnvelope): Promise<CommandResult> => {
        const accepted = (payload: unknown): CommandResult => ({
          status: "accepted",
          requestId: command.id,
          payload
        });
        if (
          command.type === "longBookDecomposition.coreAccess" &&
          command.payload.operation === "get"
        )
          return accepted(job);
        if (command.type === "storyBlockLibrary.core") {
          const req = command.payload.request;
          if (req.operation === "getPack") return accepted(pack);
          if (req.operation === "readBlockText")
            return accepted(
              await f.service.storyBlocks.readBlockText(req.packId, req.blockId)
            );
        }
        throw new Error("unexpected read: " + command.type);
      };
      const reader = new PlotFusionSourceReader({
        core,
        getWorkspaceDirectory: async () => f.root
      });
      const picked = await reader.listDecompositionBlocks(job.id);
      expect(picked).toEqual(
        (await reader.listChapters({ kind: "story_block_pack", packId })).blocks
      );
      expect(picked).toHaveLength(1);
      const preview = await reader.previewBlock({
        sourceRef: picked[0]!.sourceRef
      });
      expect(preview.text).toBe(rescue.join("\n"));
      expect(preview.segments?.map((s) => s.text)).toEqual(rescue);
      pack.source.decompositionJobId = "ldjob_another";
      await expect(reader.listDecompositionBlocks(job.id)).rejects.toThrow(
        "更换来源"
      );
    }
  );

  it("keeps two separately anchored events in one chapter, without a merge call", async () => {
    const events = [
      {
        localId: "e1",
        title: "修表",
        summary: "修好手表",
        startAnchor: "拆下表盘",
        endAnchor: "秒针重新走动。"
      },
      {
        localId: "e2",
        title: "投信",
        summary: "寄出书信",
        startAnchor: "她写好信",
        endAnchor: "塞进邮筒。"
      }
    ];
    const parts = events.map((e) => e.startAnchor + "，" + e.endAnchor);
    const f = await decompositionFixture("story-blocks", 1, () =>
      parts.join("\n\n")
    );
    roots.push(f.root);
    const job = await runDecompositionFaux(f, "done", (input) => {
      if (input.data.kind === "reading")
        input.data.card.chapters[0]!.chapterEvents = events;
      if (input.data.kind === "asset" && input.data.asset.kind === "chronicle")
        input.data.asset.points = events.map((e) => ({
          ...point(e.summary, 0),
          sourceEventRefs: [`${f.source.chapters[0]!.id}:${e.localId}`]
        }));
      return input;
    });
    expect(job.units[stitchId]).toBeUndefined();
    const pack = await f.service.storyBlocks.getPack(job.storyBlockPackId!);
    expect(
      await Promise.all(
        pack.blocks.map(
          async (b) =>
            (await f.service.storyBlocks.readBlockText(pack.packId, b.blockId))
              .text
        )
      )
    ).toEqual(parts);
  });

  it("keeps every eligible edge exactly once across budgets, without authorizing other batches, gaps or legacy internal merges", async () => {
    const { job, root } = await decompositionFixture("story-blocks", 1);
    roots.push(root);
    job.models.integration.contextWindow = 16_000;
    addDecompositionUnit(job, stitchId, "integrate");
    const points = Array.from({ length: 24 }, (_, i) => ({
      ...point("事".repeat(120), i),
      title: "章".repeat(80),
      meta: {
        characters: [],
        tags: [],
        conflict: "涨潮",
        hookOrPayoff: "绳断了"
      }
    }));
    const segments = [{ unitId, points }];
    const batches = planChronicleStitchBatches(job, segments);
    expect(batches.length).toBeGreaterThan(1);
    const indices = batches.flatMap((batch) => {
      job.units[stitchId]!.stitchBatch = batch;
      const windows = stitchSegmentSlice(job, stitchId, segments);
      expect(stitchBoundaryLines(windows)[0]).toContain(
        "冲突：涨潮｜结果或悬念：绳断了"
      );
      expect(
        briefTokens(
          [stitchBriefTitle, ...stitchBoundaryLines(windows)].join("\n")
        )
      ).toBeLessThanOrEqual(
        decompositionEvidenceBudget(job.models.integration)
      );
      return chronicleBoundaries(windows).map((b) => b.left[0]!.pointIndex);
    });
    expect(indices).toEqual(points.slice(1).map((_, i) => i));
    const last = stitchSegmentSlice(job, stitchId, segments);
    const check = (...indices: number[]) =>
      validateChronicleStitch(last, {
        kind: "chronicle-stitch",
        merges: [merge(...indices)]
      });
    expect(() => check(0, 1)).toThrow("缝合只能");
    expect(() => check(22, 23)).not.toThrow();
    expect(() => check(23, 23)).toThrow("重复");
    expect(
      planChronicleStitchBatches(job, [
        { unitId, points: [points[0]!, points[2]!] }
      ])
    ).toEqual([]);
    job.units[stitchId]!.stitchBatch = { startBoundary: 0, endBoundary: 1 };
    const old = stitchSegmentSlice(job, stitchId, [
      ...segments,
      { unitId: "chronicle:2", points: [point("归来", 24)] }
    ]);
    expect(chronicleBoundaries(old)).toHaveLength(1);
    expect(() =>
      validateChronicleStitch(old, {
        kind: "chronicle-stitch",
        merges: [merge(0, 1)]
      })
    ).toThrow("缝合只能");
  });
});
