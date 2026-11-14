import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTransformationFixtures,
  diagnoseAndApprove,
  fixture,
  pathsFor,
  prepareDraft,
  targetBody
} from "./service.test-support";
import { LongBookTransformationService } from "./service";

afterEach(cleanupTransformationFixtures);

describe("LongBookTransformationService", () => {
  it("resumes an unchanged long-book source after reloading the task service", async () => {
    const value = await fixture();
    const restartedService = new LongBookTransformationService(
      value.root,
      value.longs,
      value.catalog
    );
    const reloadedJob = await restartedService.get(value.job.id);
    const firstUnit = reloadedJob.units[0]!;

    await expect(
      restartedService.prepareUnit({
        jobId: reloadedJob.id,
        unitId: firstUnit.id,
        attemptId: "restart-long-diagnosis",
        evidenceTokens: 24_000,
        outputTokens: 4_000
      })
    ).resolves.toMatchObject({
      job: { sourceFingerprint: reloadedJob.sourceFingerprint },
      input: { phase: "diagnose", sourceOrders: firstUnit.sourceOrders }
    });
  });

  it("blocks a stale source task and starts a new job from the changed source", async () => {
    const value = await fixture();
    const sourceChapter = value.source.book.workspaceIndex.chapters[0]!;
    await value.longs.writeDocument({
      bookId: value.source.book.id,
      fileId: sourceChapter.body.id,
      content: "正文已更新，主角收到新的线索。"
    });

    await expect(
      value.service.prepareUnit({
        jobId: value.job.id,
        unitId: value.job.units[0]!.id,
        attemptId: "stale-source-diagnosis",
        evidenceTokens: 24_000,
        outputTokens: 4_000
      })
    ).rejects.toThrow(/来源正文或结构已改变/u);

    const freshJob = await value.service.create({
      source: value.job.source,
      kind: value.job.kind,
      options: value.job.options,
      modelId: value.job.modelId,
      thinkingLevel: value.job.thinkingLevel,
      profileId: value.job.profileId
    });
    await expect(
      value.service.prepareUnit({
        jobId: freshJob.id,
        unitId: freshJob.units[0]!.id,
        attemptId: "fresh-source-diagnosis",
        evidenceTokens: 24_000,
        outputTokens: 4_000
      })
    ).resolves.toMatchObject({
      job: { sourceFingerprint: freshJob.sourceFingerprint },
      input: { phase: "diagnose" }
    });
  });

  it("allocates enough diagnosis output and keeps full source prose out of global structure evidence", async () => {
    const value = await fixture("章内情节。".repeat(3_000));
    const { service, job } = value;
    const unit = job.units[0]!;
    const prepared = await service.prepareUnit({
      jobId: job.id,
      unitId: unit.id,
      attemptId: "attempt_diagnose_quota",
      evidenceTokens: 50_000,
      outputTokens: 4_000
    });
    expect(prepared.input.sourceOrders).toHaveLength(2);
    expect(prepared.input.itemLimit).toBe(2);
    await service.submit(
      {
        jobId: job.id,
        unitId: unit.id,
        attemptId: prepared.input.attemptId,
        inputRevision: prepared.input.inputRevision,
        planVersion: prepared.input.planVersion,
        result: {
          kind: "diagnosis",
          summary: "两章都推动主线。",
          chapters: prepared.input.sourceOrders.map((chapterOrder) => ({
            chapterOrder,
            action: "keep",
            functions: ["main_plot"],
            reason: "推动主角目标。",
            preservedInformation: "来信推动追查。",
            risk: "保留因果。"
          }))
        }
      },
      pathsFor(value.bookDirectory)
    );
    const current = await service.get(job.id);
    const structure = current.units.find(({ phase }) => phase === "structure")!;
    const compact = await service.prepareUnit({
      jobId: job.id,
      unitId: structure.id,
      attemptId: "attempt_structure_compact",
      evidenceTokens: 8_000,
      outputTokens: 4_000
    });
    const evidence = JSON.parse(compact.input.evidence) as {
      chapters: Array<{ text?: string; decision?: unknown }>;
      decisions: unknown[];
    };
    expect(compact.input.itemLimit).toBe(2);
    expect(evidence.chapters).toHaveLength(2);
    expect(evidence.chapters.every((chapter) => chapter.text === "")).toBe(
      true
    );
    expect(
      evidence.chapters.every((chapter) => chapter.decision === undefined)
    ).toBe(true);
    expect(evidence.decisions).toHaveLength(2);
  });

  it("replays the same durable receipt and rejects a different duplicate result", async () => {
    const value = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(value);
    const result = {
      kind: "draft" as const,
      sectionId: unit.sectionId!,
      body: "雨夜里，主角握紧信封，独自走进旧城。",
      endState: "主角进入旧城，决定继续追查。"
    };
    const submission = {
      jobId: value.job.id,
      unitId: unit.id,
      attemptId: prepared.input.attemptId,
      inputRevision: prepared.input.inputRevision,
      planVersion: prepared.input.planVersion,
      result
    };
    const firstReceipt = await value.service.submit(
      submission,
      pathsFor(value.bookDirectory)
    );
    await expect(
      value.service.submit(submission, pathsFor(value.bookDirectory))
    ).resolves.toEqual(firstReceipt);
    await expect(
      value.service.submit(
        {
          ...submission,
          result: { ...result, body: "被篡改的重复正文。" }
        },
        pathsFor(value.bookDirectory)
      )
    ).rejects.toThrow(/拒绝重复提交不同结果/u);
    const body = await targetBody(value);
    await expect(readFile(body.path, "utf8")).resolves.toBe(result.body);
  });

  it("keeps a user-edited target after a write conflict and records the decision", async () => {
    const value = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(value);
    const body = await targetBody(value);
    const userVersion = "用户先完成的剧集正文。";
    await value.catalog.saveDocument({
      bookId: value.job.target!.bookId,
      documentId: body.section.body.id,
      content: userVersion,
      force: true
    });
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
            body: "模型生成的正文。",
            endState: "主角进入旧城。"
          }
        },
        pathsFor(value.bookDirectory)
      )
    ).rejects.toThrow(/已有正文/u);
    const conflict = await value.service.get(value.job.id);
    expect(conflict.units.find(({ id }) => id === unit.id)).toMatchObject({
      status: "conflict"
    });

    const kept = await value.service.control(
      { jobId: value.job.id, action: "keep-user", unitId: unit.id },
      pathsFor(value.bookDirectory)
    );
    if (!kept) throw new Error("保留用户版本时任务意外被删除。");
    expect(kept.units.find(({ id }) => id === unit.id)).toMatchObject({
      status: "done",
      outputHash: "kept-user"
    });
    expect(kept.units.find(({ id }) => id === unit.id)).not.toHaveProperty(
      "attemptId"
    );
    await expect(readFile(body.path, "utf8")).resolves.toBe(userVersion);
    const record = await value.service.store.record(value.job.id, unit.id);
    expect(record.unit.outputHash).toBe("kept-user");
    const receiptName = createHash("sha256")
      .update(JSON.stringify([value.job.id, unit.id]))
      .digest("hex")
      .slice(0, 40);
    const receipt = JSON.parse(
      await readFile(
        join(
          await value.catalog.managedProjectDirectory(value.job.target!.bookId),
          "transformation-receipts",
          `${receiptName}.json`
        ),
        "utf8"
      )
    ) as { keptUserVersion?: boolean; outputHash?: string };
    expect(receipt).toMatchObject({
      keptUserVersion: true,
      outputHash: expect.any(String)
    });
  });

  it("caps draft length by section, global, and model budgets, then sizes review issues from output tokens", async () => {
    const sectionLimited = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(sectionLimited);
    expect(prepared.input.outputCharacters).toBe(3_000);
    await sectionLimited.service.submit(
      {
        jobId: sectionLimited.job.id,
        unitId: unit.id,
        attemptId: prepared.input.attemptId,
        inputRevision: prepared.input.inputRevision,
        planVersion: prepared.input.planVersion,
        result: {
          kind: "draft",
          sectionId: unit.sectionId!,
          body: "完成改编正文。",
          endState: "主角进入旧城。"
        }
      },
      pathsFor(sectionLimited.bookDirectory)
    );
    const reviewJob = await sectionLimited.service.get(sectionLimited.job.id);
    const reviewUnit = reviewJob.units.find(
      ({ phase, status }) => phase === "review" && status === "pending"
    )!;
    const review = await sectionLimited.service.prepareUnit({
      jobId: reviewJob.id,
      unitId: reviewUnit.id,
      attemptId: "attempt_review_budget",
      evidenceTokens: 8_000,
      outputTokens: 640
    });
    expect(review.input.itemLimit).toBe(10);

    const globalLimited = await diagnoseAndApprove(
      await fixture(undefined, 1_200)
    );
    const globalDraft = await prepareDraft(globalLimited);
    expect(globalDraft.prepared.input.outputCharacters).toBe(1_200);

    const modelLimited = await diagnoseAndApprove(
      await fixture(undefined, 1_200)
    );
    const modelUnit = modelLimited.job.units.find(
      ({ phase, status }) => phase === "draft" && status === "pending"
    )!;
    const modelPrepared = await modelLimited.service.prepareUnit({
      jobId: modelLimited.job.id,
      unitId: modelUnit.id,
      attemptId: "attempt_model_cap",
      evidenceTokens: 8_000,
      outputTokens: 100
    });
    expect(modelPrepared.input.outputCharacters).toBe(200);
  }, 60_000);

  it("continues from the preceding saved section and reviews both neighboring sections", async () => {
    const value = await diagnoseAndApprove(await fixture(), [
      {
        id: "section_1",
        title: "来信",
        sourceOrders: [1],
        summary: "主角收到来信。",
        goal: "确认寄信人。",
        conflict: "线索中断。",
        turn: "主角决定追查。",
        hook: "信封留下旧城印记。",
        scene: "雨夜，主角家中。"
      },
      {
        id: "section_2",
        title: "旧城门",
        sourceOrders: [2],
        summary: "主角追查旧城印记。",
        goal: "进入旧城。",
        conflict: "守门人拒绝放行。",
        turn: "主角选择独自入城。",
        hook: "有人认出信封。",
        scene: "夜，旧城门外。"
      }
    ]);
    const first = value.job.units.find(
      ({ phase, sectionId }) => phase === "draft" && sectionId === "section_1"
    )!;
    const firstInput = await value.service.prepareUnit({
      jobId: value.job.id,
      unitId: first.id,
      attemptId: "attempt_first_section",
      evidenceTokens: 12_000,
      outputTokens: 4_000
    });
    await value.service.submit(
      {
        jobId: value.job.id,
        unitId: first.id,
        attemptId: firstInput.input.attemptId,
        inputRevision: firstInput.input.inputRevision,
        planVersion: firstInput.input.planVersion,
        result: {
          kind: "draft",
          sectionId: "section_1",
          body: "雨夜里，主角拆开来信，记下旧城的地址。",
          endState: "主角掌握旧城地址，决定次日出发。"
        }
      },
      pathsFor(value.bookDirectory)
    );

    const second = (await value.service.get(value.job.id)).units.find(
      ({ phase, sectionId }) => phase === "draft" && sectionId === "section_2"
    )!;
    const secondInput = await value.service.prepareUnit({
      jobId: value.job.id,
      unitId: second.id,
      attemptId: "attempt_second_section",
      evidenceTokens: 12_000,
      outputTokens: 4_000
    });
    const continuation = JSON.parse(secondInput.input.evidence) as {
      drafts: Array<{
        sectionId: string;
        relation: string;
        body: string;
        endState: string;
      }>;
    };
    expect(continuation.drafts).toEqual([
      expect.objectContaining({
        sectionId: "section_1",
        relation: "previous",
        body: "雨夜里，主角拆开来信，记下旧城的地址。",
        endState: "主角掌握旧城地址，决定次日出发。"
      })
    ]);
    await value.service.submit(
      {
        jobId: value.job.id,
        unitId: second.id,
        attemptId: secondInput.input.attemptId,
        inputRevision: secondInput.input.inputRevision,
        planVersion: secondInput.input.planVersion,
        result: {
          kind: "draft",
          sectionId: "section_2",
          body: "主角抵达旧城，守门人挡住去路。",
          endState: "主角进入旧城，守门人认出信封。"
        }
      },
      pathsFor(value.bookDirectory)
    );

    const reviewJob = await value.service.get(value.job.id);
    const firstReview = reviewJob.units.find(
      ({ phase, sectionId }) => phase === "review" && sectionId === "section_1"
    )!;
    const firstReviewInput = await value.service.prepareUnit({
      jobId: value.job.id,
      unitId: firstReview.id,
      attemptId: "attempt_first_review",
      evidenceTokens: 12_000,
      outputTokens: 1_000
    });
    const firstReviewDrafts = (
      JSON.parse(firstReviewInput.input.evidence) as {
        drafts: Array<{ sectionId: string; relation: string; body: string }>;
      }
    ).drafts;
    expect(firstReviewDrafts).toEqual([
      expect.objectContaining({
        sectionId: "section_1",
        relation: "current",
        body: "雨夜里，主角拆开来信，记下旧城的地址。"
      }),
      expect.objectContaining({
        sectionId: "section_2",
        relation: "next",
        body: "主角抵达旧城，守门人挡住去路。"
      })
    ]);
    await value.service.releaseUnit({
      jobId: value.job.id,
      unitId: firstReview.id,
      attemptId: firstReviewInput.input.attemptId,
      outcome: "stopped"
    });

    const nextReview = (await value.service.get(value.job.id)).units.find(
      ({ phase, sectionId }) => phase === "review" && sectionId === "section_2"
    )!;
    const nextReviewInput = await value.service.prepareUnit({
      jobId: value.job.id,
      unitId: nextReview.id,
      attemptId: "attempt_next_review",
      evidenceTokens: 12_000,
      outputTokens: 1_000
    });
    const nextReviewDrafts = (
      JSON.parse(nextReviewInput.input.evidence) as {
        drafts: Array<{ sectionId: string; relation: string }>;
      }
    ).drafts;
    expect(
      nextReviewDrafts.map(({ sectionId, relation }) => [sectionId, relation])
    ).toEqual([
      ["section_1", "previous"],
      ["section_2", "current"]
    ]);
  });

  it("creates and reopens a long-book target, writes its chapter, and preserves an edited chapter on conflict", async () => {
    const value = await diagnoseAndApprove(
      await fixture(undefined, undefined, "condensation")
    );
    expect(value.job.target?.kind).toBe("long");
    const { unit, prepared } = await prepareDraft(value);
    const target = await value.longs.catalog.open(value.job.target!.bookId);
    const chapter = target.book.workspaceIndex.chapters.find(
      ({ chapterCardId }) =>
        chapterCardId === target.book.workspaceIndex.plot.chapterCards[0]?.id
    )!;
    await value.service.submit(
      {
        jobId: value.job.id,
        unitId: unit.id,
        attemptId: prepared.input.attemptId,
        inputRevision: prepared.input.inputRevision,
        planVersion: prepared.input.planVersion,
        result: {
          kind: "draft",
          sectionId: unit.sectionId!,
          body: "主角握住来信，决定进入旧城。",
          endState: "主角进入旧城，继续追查寄信人。"
        }
      },
      pathsFor(value.bookDirectory)
    );

    const reopened = await value.longs.catalog.open(value.job.target!.bookId);
    const reopenedChapter = reopened.book.workspaceIndex.chapters.find(
      ({ chapterCardId }) => chapterCardId === chapter.chapterCardId
    )!;
    await expect(
      readFile(
        join(reopened.projectDirectory, reopenedChapter.body.path),
        "utf8"
      )
    ).resolves.toBe("主角握住来信，决定进入旧城。");

    const conflictValue = await diagnoseAndApprove(
      await fixture(undefined, undefined, "condensation")
    );
    const conflictDraft = await prepareDraft(conflictValue);
    const conflictTarget = await conflictValue.longs.catalog.open(
      conflictValue.job.target!.bookId
    );
    const conflictChapter = conflictTarget.book.workspaceIndex.chapters.find(
      ({ chapterCardId }) =>
        chapterCardId ===
        conflictTarget.book.workspaceIndex.plot.chapterCards[0]?.id
    )!;
    await conflictValue.longs.writeDocument({
      bookId: conflictValue.job.target!.bookId,
      fileId: conflictChapter.body.id,
      content: "用户先写好的精编正文。"
    });
    await expect(
      conflictValue.service.submit(
        {
          jobId: conflictValue.job.id,
          unitId: conflictDraft.unit.id,
          attemptId: conflictDraft.prepared.input.attemptId,
          inputRevision: conflictDraft.prepared.input.inputRevision,
          planVersion: conflictDraft.prepared.input.planVersion,
          result: {
            kind: "draft",
            sectionId: conflictDraft.unit.sectionId!,
            body: "不能覆盖的模型正文。",
            endState: "主角进入旧城。"
          }
        },
        pathsFor(conflictValue.bookDirectory)
      )
    ).rejects.toThrow(/已有正文/u);
    const unchanged = await conflictValue.longs.catalog.open(
      conflictValue.job.target!.bookId
    );
    const unchangedChapter = unchanged.book.workspaceIndex.chapters.find(
      ({ chapterCardId }) => chapterCardId === conflictChapter.chapterCardId
    )!;
    await expect(
      readFile(
        join(unchanged.projectDirectory, unchangedChapter.body.path),
        "utf8"
      )
    ).resolves.toBe("用户先写好的精编正文。");
  }, 60_000);

  it("rejects late submissions after stop and refuses writes after the source fingerprint changes", async () => {
    const stopped = await fixture();
    const stoppedUnit = stopped.job.units[0]!;
    const stoppedInput = await stopped.service.prepareUnit({
      jobId: stopped.job.id,
      unitId: stoppedUnit.id,
      attemptId: "attempt_stopped",
      evidenceTokens: 12_000,
      outputTokens: 4_000
    });
    await stopped.service.control(
      { jobId: stopped.job.id, action: "stop" },
      pathsFor(stopped.bookDirectory)
    );
    await expect(
      stopped.service.submit(
        {
          jobId: stopped.job.id,
          unitId: stoppedUnit.id,
          attemptId: stoppedInput.input.attemptId,
          inputRevision: stoppedInput.input.inputRevision,
          planVersion: stoppedInput.input.planVersion,
          result: { kind: "diagnosis", summary: "迟到提交。", chapters: [] }
        },
        pathsFor(stopped.bookDirectory)
      )
    ).rejects.toThrow(/尝试或方案版本不匹配/u);

    const changed = await diagnoseAndApprove(await fixture());
    const { unit, prepared } = await prepareDraft(changed);
    await changed.longs.writeDocument({
      bookId: changed.source.book.id,
      fileId: changed.source.book.workspaceIndex.chapters[0]!.body.id,
      content: "来源在模型生成后被修改。"
    });
    await expect(
      changed.service.submit(
        {
          jobId: changed.job.id,
          unitId: unit.id,
          attemptId: prepared.input.attemptId,
          inputRevision: prepared.input.inputRevision,
          planVersion: prepared.input.planVersion,
          result: {
            kind: "draft",
            sectionId: unit.sectionId!,
            body: "不应写入的新正文。",
            endState: "主角进入旧城。"
          }
        },
        pathsFor(changed.bookDirectory)
      )
    ).rejects.toThrow(/来源正文或结构已改变/u);
  });

  it("changes the run model only while idle and preserves phase progress", async () => {
    const value = await fixture();
    const unit = value.job.units[0]!;
    const prepared = await value.service.prepareUnit({
      jobId: value.job.id,
      unitId: unit.id,
      attemptId: "attempt_model_lock",
      evidenceTokens: 12_000,
      outputTokens: 4_000
    });
    await expect(
      value.service.updateModel({
        jobId: value.job.id,
        baseRevision: prepared.job.revision,
        modelId: "model-next",
        thinkingLevel: "high"
      })
    ).rejects.toThrow(/运行期间/u);
    await value.service.releaseUnit({
      jobId: value.job.id,
      unitId: unit.id,
      attemptId: prepared.input.attemptId,
      outcome: "failed"
    });
    const failed = await value.service.get(value.job.id);
    const updated = await value.service.updateModel({
      jobId: value.job.id,
      baseRevision: failed.revision,
      modelId: "model-next",
      thinkingLevel: "high"
    });
    expect(updated).toMatchObject({
      modelId: "model-next",
      thinkingLevel: "high",
      phase: "diagnose"
    });
    expect(updated.units.find(({ id }) => id === unit.id)).toMatchObject({
      status: "failed",
      attempts: 1
    });
    await expect(
      value.service.updateModel({
        jobId: value.job.id,
        baseRevision: failed.revision,
        modelId: "model-stale",
        thinkingLevel: "medium"
      })
    ).rejects.toThrow(/其他操作更新/u);
  });
});
