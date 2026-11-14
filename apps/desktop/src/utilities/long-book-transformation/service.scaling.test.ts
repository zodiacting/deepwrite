import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CONSERVATIVE_TEXT_TOKEN_WEIGHTS,
  estimateTextTokens,
  type TransformationDecision
} from "@maomaoxiezuo/contracts";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import { FolderCatalogStore } from "../folder-catalog-store";
import { LongWorkspaceService } from "../long-workspace-service";
import { LongBookTransformationService } from "./service";

const roots = new Set<string>();
const pathsFor = (book: string) => ({ book });

async function importedFixture(chapterCount: number, targetUnits: number) {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "deepwrite-transformation-scale-"))
  );
  roots.add(root);
  const sourceId = `transformation-source-${chapterCount}`;
  const sourceStore = new LongBookAnalysisSourceStore(root);
  await sourceStore.save({
    id: sourceId,
    kind: "txt",
    name: "合成来源.txt",
    chapters: Array.from({ length: chapterCount }, (_, index) => {
      const order = index + 1;
      const text = `第${order}章，主角发现关键线索，并做出新的决定。`;
      return {
        id: `chapter-${order}`,
        order,
        title: `第${order}章`,
        sourceName: "合成来源.txt",
        text,
        charCount: text.length
      };
    }),
    diagnostics: []
  });
  const source = await sourceStore.load(sourceId);
  const confirmation = await sourceStore.confirm({
    sourceId,
    sourceRevision: source.revision!,
    fingerprint: source.fingerprint!,
    range: { start: 1, end: chapterCount }
  });
  const catalog = new FolderCatalogStore({
    userDataPath: join(root, "user-data")
  });
  const longs = new LongWorkspaceService({
    userDataPath: join(root, "user-data")
  });
  const service = new LongBookTransformationService(root, longs, catalog);
  const job = await service.create({
    source: {
      kind: "imported",
      sourceId,
      confirmationId: confirmation.id,
      sourceRevision: source.revision!
    },
    kind: "screenplay_adaptation",
    options: {
      targetTitle: "合成改编稿",
      brief: "保留主线因果",
      fidelity: "balanced",
      targetUnits,
      preserveCharacters: [],
      preservePlotLines: []
    },
    modelId: "model-test",
    thinkingLevel: "medium",
    profileId: "transformation-general"
  });
  return { root, service, job };
}

async function runThroughPlanning(
  value: Awaited<ReturnType<typeof importedFixture>>,
  decisionFor: (
    order: number
  ) => Pick<TransformationDecision, "action" | "mergeIntoOrder">
) {
  let job = await value.service.get(value.job.id);
  const diagnoseUnits = job.units.filter(({ phase }) => phase === "diagnose");
  for (const [index, unit] of diagnoseUnits.entries()) {
    const prepared = await value.service.prepareUnit({
      jobId: job.id,
      unitId: unit.id,
      attemptId: `diagnose-${index + 1}`,
      evidenceTokens: 24_000,
      outputTokens: 4_000
    });
    await value.service.submit(
      {
        jobId: job.id,
        unitId: unit.id,
        attemptId: prepared.input.attemptId,
        inputRevision: prepared.input.inputRevision,
        planVersion: prepared.input.planVersion,
        result: {
          kind: "diagnosis",
          summary: "逐章判断叙事功能。",
          chapters: prepared.input.sourceOrders.map((chapterOrder) => {
            const decision = decisionFor(chapterOrder);
            return {
              chapterOrder,
              action: decision.action,
              ...(decision.mergeIntoOrder === undefined
                ? {}
                : { mergeIntoOrder: decision.mergeIntoOrder }),
              functions: [
                decision.action === "delete" ? "repetition" : "main_plot"
              ],
              reason: "保持因果关系清楚。",
              preservedInformation: "主角获得线索并作出选择。",
              risk: "合并后确认人物知情范围。"
            };
          })
        }
      },
      pathsFor(value.root)
    );
  }

  job = await value.service.get(value.job.id);
  const structureUnits = job.units.filter(({ phase }) => phase === "structure");
  for (const [index, unit] of structureUnits.entries()) {
    const prepared = await value.service.prepareUnit({
      jobId: job.id,
      unitId: unit.id,
      attemptId: `structure-${index + 1}`,
      evidenceTokens: 8_000,
      outputTokens: 4_000
    });
    const last = index === structureUnits.length - 1;
    await value.service.submit(
      {
        jobId: job.id,
        unitId: unit.id,
        attemptId: prepared.input.attemptId,
        inputRevision: prepared.input.inputRevision,
        planVersion: prepared.input.planVersion,
        result: {
          kind: "strategy",
          strategy: {
            premise: index === 0 ? "全书前提".repeat(180) : "局部前提",
            theme: index === 0 ? "全书主题" : "局部主题",
            protagonistArc: index === 0 ? "全书人物弧" : "局部人物弧",
            ending: last ? "全书结局承诺" : "局部结尾",
            rules: `结构规则 ${index + 1}：${"保留主线因果并合并重复冲突。".repeat(35)}`,
            characterMerges: [
              {
                sourceNames: ["主角", `旁支${unit.sourceOrders[0]}`],
                targetName: `并入主线${unit.sourceOrders[0]}`,
                reason: "合并重复功能角色。".repeat(50)
              }
            ],
            arcs: [
              {
                title: `第 ${unit.sourceOrders[0]} 至 ${unit.sourceOrders.at(-1)} 章剧情弧`,
                summary: "主角循着线索前进，并因阻力作出选择。".repeat(20),
                sourceOrders: unit.sourceOrders
              }
            ]
          }
        }
      },
      pathsFor(value.root)
    );
  }
  return value.service.get(value.job.id);
}

afterEach(async () => {
  await Promise.all(
    [...roots].map((root) => rm(root, { recursive: true, force: true }))
  );
  roots.clear();
});

describe("LongBookTransformationService scaling", () => {
  it("resumes an unchanged imported source after reloading the task service", async () => {
    const value = await importedFixture(72, 1);
    const catalog = new FolderCatalogStore({
      userDataPath: join(value.root, "user-data")
    });
    const longs = new LongWorkspaceService({
      userDataPath: join(value.root, "user-data")
    });
    const restartedService = new LongBookTransformationService(
      value.root,
      longs,
      catalog
    );
    const reloadedJob = await restartedService.get(value.job.id);
    const firstUnit = reloadedJob.units[0]!;

    await expect(
      restartedService.prepareUnit({
        jobId: reloadedJob.id,
        unitId: firstUnit.id,
        attemptId: "restart-imported-diagnosis",
        evidenceTokens: 24_000,
        outputTokens: 4_000
      })
    ).resolves.toMatchObject({
      job: { sourceFingerprint: reloadedJob.sourceFingerprint },
      input: { phase: "diagnose", sourceOrders: firstUnit.sourceOrders }
    });
  }, 60_000);

  it("preserves merged chapters across structure batches and skips deleted chapters", async () => {
    const value = await importedFixture(25, 4);
    const job = await runThroughPlanning(value, (order) => {
      if (order === 25) return { action: "delete" };
      if (order === 12) return { action: "merge", mergeIntoOrder: 13 };
      return { action: "keep" };
    });

    expect(job.phase).toBe("plan");
    expect(job.structureStrategy).toMatchObject({
      premise: "全书前提".repeat(180),
      theme: "全书主题",
      protagonistArc: "全书人物弧",
      ending: "全书结局承诺"
    });
    expect(
      job
        .structureStrategy!.arcs.flatMap(({ sourceOrders }) => sourceOrders)
        .sort((a, b) => a - b)
    ).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
    expect(
      job.planningSlots!.some(
        ({ sourceOrders }) =>
          sourceOrders.includes(12) && sourceOrders.includes(13)
      )
    ).toBe(true);
    expect(
      job
        .planningSlots!.flatMap(({ sourceOrders }) => sourceOrders)
        .sort((a, b) => a - b)
    ).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
    expect(
      job.planningSlots!.flatMap(({ sourceOrders }) => sourceOrders)
    ).not.toContain(25);
    expect(
      job.units
        .filter(({ phase }) => phase === "plan")
        .flatMap(({ sourceOrders }) => sourceOrders)
        .sort((a, b) => a - b)
    ).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
  }, 120_000);

  it("plans 1200 chapters in bounded batches with localized strategy evidence", async () => {
    const value = await importedFixture(1_200, 30);
    const job = await runThroughPlanning(value, () => ({ action: "keep" }));

    expect(job.phase).toBe("plan");
    expect(job.planningSlots).toHaveLength(30);
    expect(job.units.filter(({ phase }) => phase === "plan")).toHaveLength(60);
    expect(
      job
        .planningSlots!.flatMap(({ sourceOrders }) => sourceOrders)
        .sort((a, b) => a - b)
    ).toEqual(Array.from({ length: 1_200 }, (_, index) => index + 1));

    const unit = job.units.find(({ phase }) => phase === "plan")!;
    const prepared = await value.service.prepareUnit({
      jobId: job.id,
      unitId: unit.id,
      attemptId: "large-plan-evidence",
      evidenceTokens: 24_000,
      outputTokens: 4_000
    });
    const evidence = JSON.parse(prepared.input.evidence) as {
      decisions: Array<{ chapterOrder: number }>;
      chapters: Array<{ order: number; text: string }>;
      planningSlots: Array<{ id: string; sourceOrders: number[] }>;
      strategy: {
        premise: string;
        ending: string;
        rules: string;
        characterMerges: Array<{ reason: string }>;
        arcs: Array<{ sourceOrders: number[]; summary: string }>;
      };
    };
    expect(evidence.decisions.map(({ chapterOrder }) => chapterOrder)).toEqual(
      prepared.input.sourceOrders
    );
    expect(evidence.chapters.map(({ order }) => order)).toEqual(
      prepared.input.sourceOrders
    );
    expect(
      evidence.chapters.filter(({ text }) => text.length > 0)
    ).toHaveLength(3);
    expect(evidence.planningSlots).toHaveLength(1);
    expect(evidence.strategy.premise.length).toBeLessThanOrEqual(500);
    expect(evidence.strategy.ending.length).toBeLessThanOrEqual(600);
    expect(evidence.strategy.rules.length).toBeLessThanOrEqual(1_200);
    expect(evidence.strategy.characterMerges.length).toBeLessThanOrEqual(12);
    expect(
      evidence.strategy.characterMerges.every(
        ({ reason }) => reason.length <= 240
      )
    ).toBe(true);
    expect(evidence.strategy.arcs.length).toBeLessThanOrEqual(24);
    expect(
      evidence.strategy.arcs.every(({ sourceOrders }) =>
        sourceOrders.every((order) =>
          prepared.input.sourceOrders.includes(order)
        )
      )
    ).toBe(true);
    expect(
      estimateTextTokens(
        prepared.input.evidence,
        CONSERVATIVE_TEXT_TOKEN_WEIGHTS
      )
    ).toBeLessThanOrEqual(24_000);
  }, 180_000);
});
