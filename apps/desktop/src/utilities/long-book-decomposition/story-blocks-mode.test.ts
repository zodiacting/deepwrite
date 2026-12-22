import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DECOMPOSITION_PROFILE,
  LongBookDecompositionJobSchema,
  isChronicleStitchUnit,
  decompositionEvidenceBudget,
  splitDecompositionChunks,
  estimateDecomposition
} from "@maomaoxiezuo/contracts";
import { cleanupDecompositionRoots } from "./fixture-cleanup.test-support";
import { runDecompositionFaux } from "./faux-run.test-support";
import { briefTokens } from "./brief-text";
import { queryDecomposition } from "./query";
import { decompositionFixture } from "./test-support";

const roots: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  return cleanupDecompositionRoots(roots);
});
const lightFixture = async () => {
  const fixture = await decompositionFixture(
    "story-blocks",
    2,
    (order) => `第 ${order} 章铜铃正文🐈。`,
    DEFAULT_DECOMPOSITION_PROFILE,
    (order) => `第 ${order} 卷`
  );
  roots.push(fixture.root);
  return fixture;
};

describe("decomposition story block targets", { timeout: 45_000 }, () => {
  it("runs read, chronicle and cross-volume stitch and saves exact full chapters", async () => {
    const fixture = await lightFixture();
    const { service, source, job } = fixture;
    expect(job.target?.kind).toBe("story-blocks");
    const result = await runDecompositionFaux(fixture, "done", (input) =>
      input.unitId === "chronicle:stitch"
        ? {
            ...input,
            data: {
              kind: "asset",
              asset: {
                kind: "chronicle-stitch",
                merges: [
                  {
                    pointRefs: [
                      { unitId: "chronicle:1", pointIndex: 0 },
                      { unitId: "chronicle:2", pointIndex: 0 }
                    ],
                    title: "铜铃过卷",
                    summary: "同一个事件延续到下一卷。"
                  }
                ]
              }
            }
          }
        : input
    );
    expect(result.status).toBe("completed");
    expect(
      new Set(Object.values(result.units).map(({ phase }) => phase))
    ).toEqual(new Set(["read", "integrate"]));
    expect(result.units["chronicle:stitch"]?.dependencies).toEqual([
      "chronicle:1",
      "chronicle:2"
    ]);
    const packId = result.storyBlockPackId!;
    expect((await service.state.load(result.id)).storyBlockPackId).toBe(packId);
    const pack = await service.storyBlocks.getPack(packId);
    expect(pack.source.decompositionJobId).toBe(result.id);
    expect(pack.blocks).toHaveLength(1);
    const block = await service.storyBlocks.readBlockText(
      packId,
      pack.blocks[0]!.blockId
    );
    expect(block.text).toBe(source.chapters.map(({ text }) => text).join("\n"));
    expect(pack.blocks[0]?.scopeKind).toBe("cross_chapter_full");
    const imported = await service.storyBlocks.createPackFromSource({
      operation: "createPackFromSource",
      source: { kind: "decomposition", jobId: result.id }
    });
    expect(imported.blocks.map(({ ranges }) => ranges)).toEqual(
      pack.blocks.map(({ ranges }) => ranges)
    );
  });

  it("syncs completed continuation into a linked pack and still loads old jobs", async () => {
    const fixture = await decompositionFixture("continuation", 2);
    roots.push(fixture.root);
    const result = await runDecompositionFaux(fixture);
    expect(result.target?.kind).toBe("long");
    if (result.target?.kind !== "long")
      throw new Error("missing continuation target");
    const pack = await fixture.service.storyBlocks.getPack(
      result.storyBlockPackId!
    );
    expect(pack.source).toMatchObject({
      decompositionJobId: result.id,
      supplementaryLongBookId: result.target.bookId
    });
    const { storyBlockPackId: _removed, ...historicalJob } = result;
    await fixture.service.state.save(
      LongBookDecompositionJobSchema.parse(historicalJob)
    );
    expect(
      (await fixture.service.state.load(result.id)).storyBlockPackId
    ).toBeUndefined();
  });

  it("binds and updates an existing pack for the same confirmed chapters", async () => {
    const fixture = await lightFixture();
    const { service, job, root } = fixture;
    if (job.target?.kind !== "story-blocks")
      throw new Error("missing story block target");
    const { packId } = job.target;
    const next = await service.create(
      {
        ...job,
        id: "ldjob_update",
        phase: "prepare_target",
        target: undefined,
        units: {},
        targetSelection: { action: "select", kind: "story-blocks", packId }
      },
      {
        book: join(root, "books"),
        materials: join(root, "materials"),
        groups: join(root, "groups")
      }
    );
    const completed = await runDecompositionFaux({ ...fixture, job: next });
    expect(completed.storyBlockPackId).toBe(packId);
    expect(await service.storyBlocks.listPacks()).toMatchObject([
      { packId, revision: 2, decompositionJobId: completed.id, blockCount: 2 }
    ]);
  });

  it("recovers an interrupted finalization without writing the pack twice", async () => {
    const fixture = await lightFixture();
    const { service, job } = fixture;
    const save = service.state.saveCompletion.bind(service.state);
    const completion = vi
      .spyOn(service.state, "saveCompletion")
      .mockImplementationOnce(async () => {
        throw new Error("synthetic interrupted completion");
      });
    await expect(runDecompositionFaux(fixture)).rejects.toThrow(
      "synthetic interrupted completion"
    );
    completion.mockImplementation(save);
    const [written] = await service.storyBlocks.listPacks();
    expect(written?.decompositionJobId).toBe(job.id);
    const recovered = await service.control({
      jobId: job.id,
      action: "advance"
    });
    expect(recovered?.storyBlockPackId).toBe(written?.packId);
    expect(await service.storyBlocks.listPacks()).toEqual([written]);
  });

  it("preserves a concurrent pack edit when a task selects an existing pack", async () => {
    const fixture = await lightFixture();
    const { service, job, root } = fixture;
    if (job.target?.kind !== "story-blocks")
      throw new Error("missing story block target");
    const { packId } = job.target;
    const next = await service.create(
      {
        ...job,
        id: "ldjob_select",
        phase: "prepare_target",
        target: undefined,
        units: {},
        targetSelection: { action: "select", kind: "story-blocks", packId }
      },
      {
        book: join(root, "books"),
        materials: join(root, "materials"),
        groups: join(root, "groups")
      }
    );
    expect(next.target).toMatchObject({ packId, baseRevision: 1 });
    await service.storyBlocks.updatePackMeta({
      operation: "updatePackMeta",
      packId,
      expectedRevision: 1,
      title: "作者刚编辑的标题"
    });
    await expect(
      runDecompositionFaux({ ...fixture, job: next })
    ).rejects.toThrow("剧情块集已被修改");
    expect(await service.storyBlocks.getPack(packId)).toMatchObject({
      title: "作者刚编辑的标题",
      revision: 2,
      blocks: []
    });
  });

  it("rejects an empty light result before it can overwrite a selected pack", async () => {
    const fixture = await lightFixture();
    const { service, root } = fixture;
    const completed = await runDecompositionFaux(fixture);
    const packId = completed.storyBlockPackId!;
    const before = await service.storyBlocks.getPack(packId);
    const job = await service.create(
      {
        ...fixture.job,
        id: "ldjob_empty",
        phase: "prepare_target",
        target: undefined,
        units: {},
        targetSelection: { action: "select", kind: "story-blocks", packId }
      },
      {
        book: join(root, "books"),
        materials: join(root, "materials"),
        groups: join(root, "groups")
      }
    );
    const write = vi.spyOn(service.storyBlocks, "upsertPack");
    await expect(
      runDecompositionFaux({ ...fixture, job }, "done", (input) =>
        input.data.kind === "asset" && input.data.asset.kind === "chronicle"
          ? {
              ...input,
              data: {
                kind: "asset",
                asset: { ...input.data.asset, points: [] }
              }
            }
          : input
      )
    ).rejects.toThrow("未产出任何有效剧情块");
    expect(write).not.toHaveBeenCalled();
    expect(await service.storyBlocks.getPack(packId)).toEqual(before);
  });

  it.each(["continuation", "materials"] as const)(
    "completes %s and preserves its primary results when optional pack sync fails",
    async (mode) => {
      const fixture = await decompositionFixture(mode, 1);
      roots.push(fixture.root);
      const { service } = fixture;
      const write = vi
        .spyOn(service.storyBlocks, "upsertPack")
        .mockRejectedValueOnce(new Error("模拟章节快照超过上限"));
      const result = await runDecompositionFaux(fixture);
      expect(write).toHaveBeenCalledTimes(1);
      expect(await service.state.load(result.id)).toMatchObject({
        phase: "done",
        status: "completed",
        target: { state: "completed" }
      });
      expect(result.storyBlockPackId).toBeUndefined();
      expect(await service.state.completion(result.id)).toMatchObject({
        finalized: true,
        storyBlockSyncError: "模拟章节快照超过上限"
      });
      if (result.target?.kind === "long") {
        const primary = await service.longs.catalog.open(result.target.bookId);
        expect(primary.book.workspaceIndex.ledger.commits).toHaveLength(1);
      } else if (result.target?.kind === "material-group") {
        const primary = await service.catalog.indexSnapshot();
        const ids = Object.values(result.target.libraryIds);
        expect(
          primary.materials
            .filter(({ id }) => ids.includes(id))
            .some(({ entries }) => entries.length > 0)
        ).toBe(true);
      } else throw new Error("missing primary target");
    }
  );

  it("completes a full mode with no effective plot blocks and skips library writes", async () => {
    const fixture = await decompositionFixture("materials", 1);
    roots.push(fixture.root);
    const write = vi.spyOn(fixture.service.storyBlocks, "upsertPack");
    const result = await runDecompositionFaux(fixture, "done", (input) =>
      input.data.kind === "asset" && input.data.asset.kind === "chronicle"
        ? {
            ...input,
            data: { kind: "asset", asset: { ...input.data.asset, points: [] } }
          }
        : input
    );
    expect(result.phase).toBe("done");
    expect(result.storyBlockPackId).toBeUndefined();
    expect(write).not.toHaveBeenCalled();
    expect(
      (await fixture.service.state.completion(result.id)).storyBlockSyncError
    ).toBeUndefined();
  });

  it("updates the same pack when a skipped reading unit is retried after interruption", async () => {
    const fixture = await lightFixture();
    const { service, job } = fixture;
    await service.control({ jobId: job.id, action: "skip", unitId: "chunk:2" });
    const partial = await service.state.load(job.id);
    const interruption = vi
      .spyOn(service.state, "saveCompletion")
      .mockRejectedValueOnce(new Error("模拟入库后完成日志中断"));
    await expect(
      runDecompositionFaux({ ...fixture, job: partial }, "done", (input) =>
        input.unitId === "chronicle:2" &&
        input.data.kind === "asset" &&
        input.data.asset.kind === "chronicle"
          ? {
              ...input,
              data: {
                kind: "asset",
                asset: { ...input.data.asset, points: [] }
              }
            }
          : input
      )
    ).rejects.toThrow("模拟入库后完成日志中断");
    interruption.mockRestore();
    if (job.target?.kind !== "story-blocks")
      throw new Error("missing pack target");
    const { packId } = job.target;
    const before = await service.storyBlocks.getPack(packId);
    expect(before.blocks).toHaveLength(1);
    expect(before.source.outputDigest).toMatch(/^[a-f0-9]{64}$/u);
    // Emulate a process exit after the library commit and before saving job.json.
    const diskJob = await service.state.load(job.id);
    if (diskJob.target?.kind !== "story-blocks")
      throw new Error("missing saved target");
    diskJob.target.baseRevision = job.target.baseRevision;
    delete diskJob.storyBlockPackId;
    await service.state.save(diskJob);
    const retry = (await service.control({
      jobId: job.id,
      action: "retry",
      unitId: "chunk:2"
    }))!;
    const result = await runDecompositionFaux({ ...fixture, job: retry });
    const after = await service.storyBlocks.getPack(packId);
    expect(result.storyBlockPackId).toBe(packId);
    expect(after.revision).toBe(before.revision + 1);
    expect(after.source.outputDigest).not.toBe(before.source.outputDigest);
    expect(after.blocks).toHaveLength(2);

    const manual = await service.storyBlocks.updatePackMeta({
      operation: "updatePackMeta",
      packId,
      expectedRevision: after.revision,
      title: "作者手改"
    });
    const chronicle = await service.reader.record(result, "chronicle:2");
    if (
      chronicle.data.kind !== "asset" ||
      chronicle.data.asset.kind !== "chronicle"
    )
      throw new Error("missing chronicle");
    await service.records.save(result, "chronicle:2", {
      kind: "asset",
      asset: { ...chronicle.data.asset, summary: "再次生成的编年摘要" }
    });
    result.phase = "finalize";
    await expect(service.advance(result)).rejects.toThrow("剧情块集已被修改");
    expect(await service.storyBlocks.getPack(packId)).toEqual(manual);
  });

  it("runs all stitch batches without sampling away any boundary", async () => {
    const fixture = await decompositionFixture(
      "story-blocks",
      5,
      (order) => `第${order}章的铜铃。`,
      DEFAULT_DECOMPOSITION_PROFILE,
      (order) => `卷${order}`
    );
    roots.push(fixture.root);
    const { job, service, root } = fixture;
    job.models.integration.contextWindow = 16000;
    await service.state.save(job);
    const result = await runDecompositionFaux(fixture, "done", (input) => {
      if (input.data.kind !== "asset" || input.data.asset.kind !== "chronicle")
        return input;
      const [original] = input.data.asset.points;
      return {
        ...input,
        data: {
          kind: "asset",
          asset: {
            ...input.data.asset,
            points: ["始", "终"].map((label) => ({
              ...original!,
              title: label + "长".repeat(79),
              summary: "测试边界".repeat(30)
            }))
          }
        }
      };
    });
    const ids = Object.keys(result.units).filter(isChronicleStitchUnit);
    expect(ids).toEqual(["chronicle:stitch:1", "chronicle:stitch:2"]);
    const orders: number[] = [];
    for (const id of ids) {
      const brief = await queryDecomposition(result, root, service.reader, {
        kind: "brief",
        unitIds: [id]
      });
      expect(briefTokens(brief.content)).toBeLessThanOrEqual(
        decompositionEvidenceBudget(result.models.integration)
      );
      for (const line of brief.content.matchAll(
        /段尾 unitId=chronicle:(\d+) pointIndex=0/gu
      ))
        orders.push(Number(line[1]));
      expect(result.units[id]?.status).toBe("done");
    }
    expect(orders).toEqual([1, 2, 3, 4]);
  });

  it("rejects a reference to another fragment of the same chapter for final submissions", async () => {
    const fixture = await decompositionFixture("story-blocks", 1, () =>
      "开场寻铃。".repeat(2500)
    );
    roots.push(fixture.root);
    const { job, service, source } = fixture;
    const model = {
      ...job.models.reading,
      contextWindow: 16000,
      maxTokens: 4096
    };
    // Set the small model before planning the reading checkpoints for this source.
    const fragmented = await service.create(
      {
        ...job,
        id: "ldjob_fragment",
        models: { reading: model, integration: model },
        chunks: splitDecompositionChunks(source.chapters, model),
        units: {},
        target: undefined,
        phase: "prepare_target"
      },
      {
        book: join(fixture.root, "books"),
        materials: join(fixture.root, "materials"),
        groups: join(fixture.root, "groups")
      }
    );
    expect(fragmented.chunks.length).toBeGreaterThan(1);
    const rejected: string[] = [];
    const submit = service.submit.bind(service);
    vi.spyOn(service, "submit").mockImplementation(async (input) => {
      if (
        input.unitId === "chronicle:1" &&
        input.data.kind === "asset" &&
        input.data.asset.kind === "chronicle"
      ) {
        const { asset } = input.data;
        for (const kind of ["asset-part", "asset"] as const) {
          try {
            await submit({ ...input, data: { kind, asset } });
          } catch (error) {
            rejected.push(String(error));
          }
        }
        throw new Error("已记录提交结果");
      }
      return submit(input);
    });
    await expect(
      runDecompositionFaux({ ...fixture, job: fragmented }, "done", (input) => {
        if (
          input.unitId !== "chronicle:1" ||
          input.data.kind !== "asset" ||
          input.data.asset.kind !== "chronicle"
        )
          return input;
        return {
          ...input,
          data: {
            kind: "asset",
            asset: {
              ...input.data.asset,
              points: input.data.asset.points.map((point) => ({
                ...point,
                sourceEventRefs: [
                  `${source.chapters[0]!.id}:event-${fragmented.chunks.length - 1}-0`
                ]
              }))
            }
          }
        };
      })
    ).rejects.toThrow("chronicle:1");
    expect(rejected).toEqual([
      expect.stringMatching(/事件引用.*不在分配/u),
      expect.stringMatching(/事件引用.*不在分配/u)
    ]);
    const saved = await service.state.load(fragmented.id);
    expect(await service.records.draft(saved, "chronicle:1")).toBeUndefined();
  });

  it("estimates only light decomposition stages and accounts for an optional stitch", () => {
    const light = estimateDecomposition(4, 4000, 2, 2, "story-blocks", 1);
    expect(
      estimateDecomposition(4, 4000, 2, 2, "story-blocks", 2).calls
    ).toBeGreaterThan(light.calls);
    expect(estimateDecomposition(4, 4000, 2, 2).inputTokens[1]).toBeGreaterThan(
      light.inputTokens[1]
    );
  });
});
