import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LongBookTransformationService } from "./service";
import {
  cleanupTransformationFixtures,
  diagnoseAndApprove,
  fixture,
  pathsFor,
  prepareDraft,
  targetBody
} from "./service.test-support";

afterEach(cleanupTransformationFixtures);

describe("LongBookTransformationService recovery", () => {
  it("recovers a claimed unit after restart and rejects stale results", async () => {
    const value = await fixture();
    const unit = value.job.units[0]!;
    const prepared = await value.service.prepareUnit({
      jobId: value.job.id,
      unitId: unit.id,
      attemptId: "attempt_before_restart",
      evidenceTokens: 12_000,
      outputTokens: 4_000
    });
    const restarted = new LongBookTransformationService(
      value.root,
      value.longs,
      value.catalog
    );
    const recovered = await restarted.get(value.job.id, true);
    expect(recovered.status).toBe("failed");
    expect(recovered.units[0]).toMatchObject({ status: "failed", attempts: 1 });
    expect(recovered.units[0]).not.toHaveProperty("attemptId");
    await expect(
      restarted.submit(
        {
          jobId: value.job.id,
          unitId: unit.id,
          attemptId: prepared.input.attemptId,
          inputRevision: prepared.input.inputRevision,
          planVersion: prepared.input.planVersion,
          result: { kind: "diagnosis", summary: "迟到结果。", chapters: [] }
        },
        pathsFor(value.bookDirectory)
      )
    ).rejects.toThrow(/尝试或方案版本不匹配/u);
  });

  it("recovers a saved target after the job receipt transaction fails", async () => {
    const value = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(value);
    const originalSave = value.service.store.save.bind(value.service.store);
    value.service.store.save = async (job, files = []) => {
      if (
        files.some(
          ({ path }) => path === value.service.store.recordPath(unit.id)
        )
      )
        throw new Error("simulated task-store failure");
      return originalSave(job, files);
    };
    const firstResult = {
      kind: "draft" as const,
      sectionId: unit.sectionId!,
      body: "第一轮已经写入目标的正文。",
      endState: "主角已进入旧城。"
    };
    await expect(
      value.service.submit(
        {
          jobId: value.job.id,
          unitId: unit.id,
          attemptId: prepared.input.attemptId,
          inputRevision: prepared.input.inputRevision,
          planVersion: prepared.input.planVersion,
          result: firstResult
        },
        pathsFor(value.bookDirectory)
      )
    ).rejects.toThrow("simulated task-store failure");
    const body = await targetBody(value);
    await expect(readFile(body.path, "utf8")).resolves.toBe(firstResult.body);

    const restarted = new LongBookTransformationService(
      value.root,
      value.longs,
      value.catalog
    );
    const recovered = await restarted.get(value.job.id, true);
    expect(recovered.units.find(({ id }) => id === unit.id)).toMatchObject({
      status: "done",
      outputHash: expect.any(String)
    });
    const recoveredRecord = await restarted.store.record(value.job.id, unit.id);
    expect(recoveredRecord.result).toMatchObject({
      body: firstResult.body,
      endState: firstResult.endState
    });
    const reviewUnit = recovered.units.find(
      ({ phase, status }) => phase === "review" && status === "pending"
    )!;
    const review = await restarted.prepareUnit({
      jobId: value.job.id,
      unitId: reviewUnit.id,
      attemptId: "attempt_review_after_recovery",
      evidenceTokens: 12_000,
      outputTokens: 1_000
    });
    const reviewEvidence = JSON.parse(review.input.evidence) as {
      drafts: Array<{ endState: string; body: string }>;
    };
    expect(reviewEvidence.drafts).toEqual([
      expect.objectContaining({
        body: firstResult.body,
        endState: firstResult.endState
      })
    ]);
    await expect(readFile(body.path, "utf8")).resolves.toBe(firstResult.body);
  });

  it("preserves a changed target as a conflict during automatic recovery", async () => {
    const value = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(value);
    const originalSave = value.service.store.save.bind(value.service.store);
    value.service.store.save = async (job, files = []) => {
      if (
        files.some(
          ({ path }) => path === value.service.store.recordPath(unit.id)
        )
      )
        throw new Error("simulated task-store failure");
      return originalSave(job, files);
    };
    await expect(
      value.service.submit(
        {
          jobId: value.job.id,
          unitId: unit.id,
          attemptId: prepared.input.attemptId,
          inputRevision: prepared.input.inputRevision,
          planVersion: prepared.input.planVersion,
          result: {
            kind: "draft",
            sectionId: unit.sectionId!,
            body: "已保存后被改动的正文。",
            endState: "主角进入旧城。"
          }
        },
        pathsFor(value.bookDirectory)
      )
    ).rejects.toThrow("simulated task-store failure");
    const body = await targetBody(value);
    await value.catalog.saveDocument({
      bookId: value.job.target!.bookId,
      documentId: body.section.body.id,
      content: "用户修改后的正文。",
      force: true
    });

    const restarted = new LongBookTransformationService(
      value.root,
      value.longs,
      value.catalog
    );
    const recovered = await restarted.get(value.job.id, true);
    expect(recovered.units.find(({ id }) => id === unit.id)).toMatchObject({
      status: "conflict"
    });
    await expect(readFile(body.path, "utf8")).resolves.toBe(
      "用户修改后的正文。"
    );
  });

  it("rejects malformed target receipt fields without a runtime type error", async () => {
    const value = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(value);
    const originalSave = value.service.store.save.bind(value.service.store);
    value.service.store.save = async (job, files = []) => {
      if (
        files.some(
          ({ path }) => path === value.service.store.recordPath(unit.id)
        )
      )
        throw new Error("simulated task-store failure");
      return originalSave(job, files);
    };
    await expect(
      value.service.submit(
        {
          jobId: value.job.id,
          unitId: unit.id,
          attemptId: prepared.input.attemptId,
          inputRevision: prepared.input.inputRevision,
          planVersion: prepared.input.planVersion,
          result: {
            kind: "draft",
            sectionId: unit.sectionId!,
            body: "已经写入目标的正文。",
            endState: "主角进入旧城。"
          }
        },
        pathsFor(value.bookDirectory)
      )
    ).rejects.toThrow("simulated task-store failure");

    const body = await targetBody(value);
    const receiptKey = createHash("sha256")
      .update(JSON.stringify([value.job.id, unit.id]))
      .digest("hex")
      .slice(0, 40);
    const receiptPath = join(
      body.directory,
      "transformation-receipts",
      `${receiptKey}.json`
    );
    const receipt = JSON.parse(await readFile(receiptPath, "utf8")) as Record<
      string,
      unknown
    >;
    receipt.endState = { unexpected: true };
    await writeFile(receiptPath, JSON.stringify(receipt), "utf8");

    const restarted = new LongBookTransformationService(
      value.root,
      value.longs,
      value.catalog
    );
    const savedJob = await restarted.store.load(value.job.id);
    const savedUnit = savedJob.units.find(({ id }) => id === unit.id)!;
    await expect(
      restarted.targets.recoverDraftTarget(savedJob, savedUnit)
    ).rejects.toThrow("目标作品的改编回执损坏，已停止写入。");
  });
});
