import { longProposalEventEnvelope } from "./long-proposal-event-envelope";
import {
  LongMutationProposalEventEnvelopeSchema,
  LongWorkspaceOperationError
} from "@maomaoxiezuo/contracts";
import {
  FIXED_NOW,
  createFixture,
  describe,
  expect,
  firstChapterFiles,
  it,
  projectTransactionContentSha256
} from "./long-project-store.test-support";

const sha = (text: string) => projectTransactionContentSha256(text);

describe("LongProjectStore: agent writes check the text they edited", () => {
  it("refuses to overwrite a chapter the user edited after the agent read it", async () => {
    const { projectStore, created } = await createFixture("document-base");
    const directory = created.projectDirectory;
    const { body } = firstChapterFiles(created.book);
    const agentBase = "第一章初稿。\n";
    const userEdit = "第一章初稿。\n用户在智能体运行时补写的一句。\n";
    await projectStore.writeDocument(directory, {
      fileId: body.id,
      content: agentBase
    });
    await projectStore.writeDocument(directory, {
      fileId: body.id,
      content: userEdit
    });
    const write = (expectedSha256?: string) =>
      projectStore.applyWorkspaceOperations(directory, {
        batch: {
          updatedAt: FIXED_NOW,
          operations: [],
          documentWrites: [
            {
              proposalId: "proposal_proofread",
              fileId: body.id,
              mode: "replace",
              content: "第一章校对稿。\n",
              updatedAt: FIXED_NOW,
              reason: "校对第一章",
              ...(expectedSha256 ? { expectedSha256 } : {})
            }
          ]
        }
      });

    const rejected = await write(sha(agentBase)).catch(
      (error: unknown) => error
    );
    expect(rejected).toBeInstanceOf(LongWorkspaceOperationError);
    expect(rejected).toMatchObject({
      code: "document_changed",
      details: { fileId: body.id, actualSha256: sha(userEdit) }
    });
    await expect(
      projectStore.readDocument(directory, { fileId: body.id })
    ).resolves.toMatchObject({ content: userEdit });

    // Overwrite after the user confirmed the version Core reported.
    await write(sha(userEdit));
    await expect(
      projectStore.readDocument(directory, { fileId: body.id })
    ).resolves.toMatchObject({ content: "第一章校对稿。\n" });
  });

  it("keeps writes without a base hash working for older proposals", async () => {
    const { projectStore, created } = await createFixture("document-legacy");
    const directory = created.projectDirectory;
    const { body } = firstChapterFiles(created.book);
    await projectStore.writeDocument(directory, {
      fileId: body.id,
      content: "用户正文。\n"
    });
    await projectStore.applyWorkspaceOperations(directory, {
      batch: {
        updatedAt: FIXED_NOW,
        operations: [],
        documentWrites: [
          {
            proposalId: "proposal_legacy",
            fileId: body.id,
            mode: "replace",
            content: "旧版提案正文。\n",
            updatedAt: FIXED_NOW,
            reason: "旧版提案"
          }
        ]
      }
    });
    await expect(
      projectStore.readDocument(directory, { fileId: body.id })
    ).resolves.toMatchObject({ content: "旧版提案正文。\n" });
  });
});

it("keeps chapter cards and prose readable after agent writes to preloaded blank files", async () => {
  const { projectStore, created } = await createFixture("document-receipt");
  const dir = created.projectDirectory;
  const { card, body } = firstChapterFiles(created.book);
  for (const [file, content] of [
    [card, "章卡内容。"],
    [body, "这是正文。"]
  ] as const) {
    const fileId = file.id;
    const previous = await projectStore.readDocument(dir, { fileId });
    await projectStore.applyWorkspaceOperations(dir, {
      batch: {
        updatedAt: FIXED_NOW,
        operations: [],
        documentWrites: [
          {
            proposalId: "proposal_receipt",
            mode: "replace",
            fileId,
            content,
            expectedSha256: sha(previous.content),
            updatedAt: FIXED_NOW,
            reason: "写入"
          }
        ]
      }
    });
    expect((await projectStore.readDocument(dir, { fileId })).content).toBe(
      content
    );
  }
  const opened = await projectStore.openBook(dir);
  const files = firstChapterFiles(opened.book);
  expect(
    (await projectStore.readDocument(dir, { fileId: files.card.id })).content
  ).toBe("章卡内容。");
  expect(
    (await projectStore.readDocument(dir, { fileId: files.body.id })).content
  ).toBe("这是正文。");
});

it("keeps an existing storyline intact through proposal preview and rejects later author edits", async () => {
  const { projectStore, created } = await createFixture("fusion-review");
  const directory = created.projectDirectory;
  const fileId = created.book.workspaceIndex.bookLine.id;
  const before = "母女守店。\n旧债到期。";
  const content = "母女守店。\n债主成了合伙人。";
  await projectStore.writeDocument(directory, { fileId, content: before });
  const event = longProposalEventEnvelope(
    {
      type: "long.mutation_proposal",
      sessionId: "session_fusion",
      runId: "run_fusion",
      payload: {
        agentId: "long",
        bookId: created.book.id,
        toolCallId: "tool_fusion",
        summary: "整理长线",
        runtime: { provider: "deepwrite", model: "test", mode: "local-faux" },
        bookLineBeforeText: before,
        batch: {
          updatedAt: FIXED_NOW,
          operations: [],
          documentWrites: [
            {
              proposalId: "proposal_fusion",
              fileId,
              mode: "replace",
              content,
              expectedSha256: sha(before),
              updatedAt: FIXED_NOW,
              reason: "整理长线"
            }
          ]
        }
      }
    },
    "correlation_fusion"
  );
  const { payload } = LongMutationProposalEventEnvelopeSchema.parse(event);
  expect(payload.bookLineBeforeText).toBe(before);
  const { confirmation } = await projectStore.previewWorkspaceOperations(
    directory,
    payload.batch
  );
  const apply = () =>
    projectStore.applyWorkspaceOperations(directory, {
      batch: { ...payload.batch, expectedImpact: confirmation },
      captureRestorePoint: true
    });
  const read = async () =>
    (await projectStore.readDocument(directory, { fileId })).content;
  expect(await read()).toBe(before);
  await apply();
  expect(await read()).toBe(content);
  const handEdit = "母女已还清旧债。";
  await projectStore.writeDocument(directory, { fileId, content: handEdit });
  await expect(apply()).rejects.toMatchObject({ code: "document_changed" });
  expect(await read()).toBe(handEdit);
});
