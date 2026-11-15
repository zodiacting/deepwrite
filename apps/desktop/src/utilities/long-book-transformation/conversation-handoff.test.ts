import { afterEach, describe, expect, it } from "vitest";
import {
  fixture,
  diagnoseAndApprove,
  cleanupTransformationFixtures,
  targetBody
} from "./service.test-support";
import { prepareTransformationConversation } from "./conversation-handoff";

afterEach(cleanupTransformationFixtures);
describe("existing batch task to conversation", () => {
  it("carries the saved plan and keeps the existing screenplay body and user outline edits", async () => {
    const f = await fixture();
    const approved = await diagnoseAndApprove(f);
    const { job } = approved;
    if (job.target?.kind !== "script") throw new Error("fixture target");
    const target = job.target;
    const body = await targetBody(approved);
    await f.catalog.saveDocument({
      bookId: target.bookId,
      documentId: body.section.body.id,
      content: "1-1 内景\n女儿：爸，我回来了。"
    });
    await f.catalog.saveDocument({
      bookId: target.bookId,
      documentId: "outline",
      content: "作者手动调整的规划"
    });
    const result = await prepareTransformationConversation(f.service, job.id);
    expect(result.target).toEqual(target);
    const snapshot = await f.catalog.indexSnapshot();
    expect(snapshot.books.find(({ id }) => id === target.bookId)).toMatchObject(
      { adaptationSource: { bookId: f.source.book.id } }
    );
    const read = () =>
      f.catalog.readDocument({
        projectId: target.bookId,
        target: "document",
        documentId: "outline"
      });
    const once = (await read()).content;
    expect(once).toContain("作者手动调整的规划");
    expect(once).toContain(JSON.stringify(job.plan, null, 2));
    await prepareTransformationConversation(f.service, job.id);
    expect((await read()).content).toBe(once);
    expect((await f.service.store.load(job.id)).units).toEqual(job.units);
    expect(
      (
        await f.catalog.readDocument({
          projectId: target.bookId,
          target: "document",
          documentId: body.section.body.id
        })
      ).content
    ).toBe("1-1 内景\n女儿：爸，我回来了。");
  }, 60_000);
  it("adds a planning-only task to an already associated screenplay instead of losing the plan on reuse", async () => {
    const f = await fixture();
    const { job } = await diagnoseAndApprove(f);
    if (job.target?.kind !== "script") throw new Error("fixture target");
    const target = job.target;
    await f.catalog.transactManagedBook(
      target.bookId,
      async (_root, manifest) => {
        if (manifest.bookType !== "script") throw new Error("fixture script");
        manifest.adaptationSource = {
          bookId: f.source.book.id,
          title: f.source.book.title,
          sessionId: "new-plan",
          sessionIds: ["old-plan", "new-plan"]
        };
        return {
          operations: [
            {
              path: manifest.documents.find(({ id }) => id === "outline")!.path,
              content: "复用剧本已有大纲"
            }
          ],
          result: undefined
        };
      }
    );
    await f.service.store.save({
      ...job,
      phase: "plan_review",
      status: "idle",
      nextUnitId: undefined,
      approvedPlanVersion: undefined,
      target: undefined
    });
    const result = await prepareTransformationConversation(f.service, job.id);
    expect(result.target).toEqual(target);
    expect((await f.catalog.indexSnapshot()).books).toHaveLength(1);
    expect((await f.catalog.indexSnapshot()).books[0]).toMatchObject({
      adaptationSource: {
        sessionId: "new-plan",
        sessionIds: ["old-plan", "new-plan"]
      }
    });
    expect(
      (
        await f.catalog.readDocument({
          projectId: target.bookId,
          target: "document",
          documentId: "outline"
        })
      ).content
    ).toContain(JSON.stringify(job.plan, null, 2));
    expect((await f.service.store.load(job.id)).target).toBeUndefined();
  }, 60_000);
  it("requires an explicit stop when a batch unit is still active", async () => {
    const f = await fixture();
    await f.service.prepareUnit({
      jobId: f.job.id,
      unitId: f.job.units[0]!.id,
      attemptId: "live",
      evidenceTokens: 24000,
      outputTokens: 4000
    });
    await expect(
      prepareTransformationConversation(f.service, f.job.id)
    ).rejects.toThrow("请先停止批量任务");
    expect((await f.catalog.indexSnapshot()).books).toHaveLength(0);
  });
});
