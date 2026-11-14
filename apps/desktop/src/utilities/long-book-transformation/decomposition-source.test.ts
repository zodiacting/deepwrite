import { afterEach, describe, expect, it } from "vitest";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import {
  DEFAULT_TRANSFORMATION_PROFILE,
  ExtrasAgentResolvedTaskSchema
} from "@maomaoxiezuo/contracts";
import { PiAgentRuntimeAdapter } from "@maomaoxiezuo/pi-runtime-adapter";
import { decompositionFixture } from "../long-book-decomposition/test-support";
import { runDecompositionFaux } from "../long-book-decomposition/faux-run.test-support";
import { cleanupDecompositionRoots } from "../long-book-decomposition/fixture-cleanup.test-support";
import { LongBookTransformationService } from "./service";

const roots: string[] = [];

afterEach(async () => {
  await cleanupDecompositionRoots(roots);
  roots.length = 0;
});

describe("decomposition transformation source", () => {
  it.each(["screenplay_adaptation", "condensation"] as const)(
    "completes %s from a decomposition after service reload",
    async (kind) => {
      const decomposition = await decompositionFixture(
        "continuation",
        3,
        (order) =>
          `主角与人物1继续寻找铜铃。伏笔1${order === 3 ? "回收" : "埋设"}。`
      );
      roots.push(decomposition.root);
      const completed = await runDecompositionFaux(decomposition);
      expect(completed).toMatchObject({ phase: "done", status: "completed" });

      const transformations = new LongBookTransformationService(
        decomposition.root,
        decomposition.longs,
        decomposition.catalog
      );
      const selected = (await transformations.listSources()).find(
        ({ source }) =>
          source.kind === "decomposition" && source.jobId === completed.id
      );
      expect(selected?.source).toEqual({
        kind: "decomposition",
        jobId: completed.id
      });
      if (!selected)
        throw new Error("completed decomposition is not selectable");

      const firstSnapshot = await transformations.sources.snapshot(
        selected.source
      );
      const secondSnapshot = await transformations.sources.snapshot(
        selected.source
      );
      expect(secondSnapshot.fingerprint).toBe(firstSnapshot.fingerprint);
      expect(firstSnapshot.chapters).toHaveLength(3);
      expect(firstSnapshot.chapters.every(({ card }) => card.length > 0)).toBe(
        true
      );

      const job = await transformations.create({
        source: selected.source,
        kind,
        options: {
          targetTitle: "拆解成果改编验证",
          brief: "验证拆解名册、阅读卡和原文进入改编证据。",
          screenplayFormat: "short_drama",
          fidelity: "balanced",
          targetUnits: 1,
          targetCharacters: 1_200,
          episodeMinutes: 2,
          preserveCharacters: [],
          preservePlotLines: []
        },
        modelId: "model-test",
        thinkingLevel: "off",
        profileId: "transformation-general"
      });
      const restarted = new LongBookTransformationService(
        decomposition.root,
        decomposition.longs,
        decomposition.catalog
      );
      const reloadedJob = await restarted.get(job.id);
      const prepared = await restarted.prepareUnit({
        jobId: reloadedJob.id,
        unitId: reloadedJob.units[0]!.id,
        attemptId: "decomposition-transform-diagnose",
        evidenceTokens: 24_000,
        outputTokens: 4_000
      });
      const evidence = JSON.parse(prepared.input.evidence) as {
        context: string;
        chapters: Array<{ card: string; text: string }>;
      };
      expect(evidence.context).toContain("主角");
      expect(evidence.chapters).toHaveLength(3);
      expect(evidence.chapters.every(({ card, text }) => card && text)).toBe(
        true
      );

      const paths = { book: join(decomposition.root, "books") };
      const adapter = new PiAgentRuntimeAdapter({
        evaluationMode: true,
        tokensPerSecond: 0
      });
      let runIndex = 0;
      const runPreparedUnit = async (input: typeof prepared) => {
        const runId = `decomposition-transform-${runIndex++}`;
        const errors: string[] = [];
        for await (const event of adapter.startExtras({
          runId,
          spec: {
            sessionId: runId,
            task: ExtrasAgentResolvedTaskSchema.parse({
              agentId: "long-book-transformation",
              profile: DEFAULT_TRANSFORMATION_PROFILE,
              input: input.input
            })
          },
          longBookTransformationSubmit: (submission) =>
            restarted.submit(submission, paths)
        }))
          if (event.type === "agent.error") errors.push(event.payload.message);
        expect(errors).toEqual([]);
      };
      await runPreparedUnit(prepared);

      let current = await restarted.get(job.id);
      for (let step = 0; current.phase !== "completed" && step < 20; step++) {
        if (current.phase === "plan_review") {
          current = await restarted.approvePlan(
            { jobId: current.id, baseRevision: current.revision },
            paths
          );
          continue;
        }
        const unitId = current.nextUnitId;
        expect(unitId).toBeTruthy();
        const next = await restarted.prepareUnit({
          jobId: current.id,
          unitId: unitId!,
          attemptId: `decomposition-transform-${step}`,
          evidenceTokens: 24_000,
          outputTokens: 4_000
        });
        await runPreparedUnit(next);
        current = await restarted.get(job.id);
      }
      expect(current).toMatchObject({
        phase: "completed",
        status: "completed"
      });
      expect(current.target?.kind).toBe(
        kind === "condensation" ? "long" : "script"
      );
      const draftUnit = current.units.find(({ phase }) => phase === "draft");
      expect(draftUnit).toBeTruthy();
      const draftRecord = await restarted.readUnit(current.id, draftUnit!.id);
      expect(draftRecord.result?.kind).toBe("draft");
      if (draftRecord.result?.kind !== "draft" || !current.target)
        throw new Error("completed transformation draft is missing");
      if (current.target.kind === "long") {
        const opened = await decomposition.longs.catalog.open(
          current.target.bookId
        );
        const chapter = opened.book.workspaceIndex.chapters[0]!;
        expect(
          await readFile(
            join(opened.projectDirectory, chapter.body.path),
            "utf8"
          )
        ).toBe(draftRecord.result.body);
      } else {
        const targetDirectory =
          await decomposition.catalog.managedProjectDirectory(
            current.target.bookId
          );
        const target =
          await decomposition.catalog.openBookProject(targetDirectory);
        const section = target.resource.draft.sections.find(
          ({ title }) => title === current.plan?.sections[0]?.title
        )!;
        const body = await decomposition.catalog.readDocument({
          projectId: current.target.bookId,
          target: "document",
          documentId: section.body.id
        });
        expect(body.content).toBe(draftRecord.result.body);
      }
    },
    120_000
  );
});
