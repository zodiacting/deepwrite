import {
  createDeferredApi,
  createEditProposal,
  createEnvelope,
  createScriptWorkspaceDocuments,
  eventOptions,
  expect,
  it,
  runtime,
  storedConversation,
  useAgentConversation,
  vi
} from "./useAgentConversation.test-support";
import { historyItemFor } from "./agent-conversation/conversation-history";
import { buildConversationHistory } from "./agent-conversation/history";
import { lastWritingExchange } from "./agent-conversation/writing-record";
import { prepareConversationMessageRewrite } from "./agent-conversation/history-rewrite";

const date = "2026-01-10T00:00:00.000Z";
const source = {
  ...storedConversation("plan", date, "只在规划保留的讨论"),
  conversationRole: "planning" as const
};
const target = {
  ...storedConversation("draft", date, "旧稿"),
  conversationRole: "drafting" as const,
  draft: "不要清空我",
  selectedCloudSkillIds: ["old-skill"]
};
async function setup(mode: "new" | "disk" | "error" = "new") {
  const deferred = createDeferredApi();
  const loadHistoryRecord = vi.fn(async () => {
    if (mode === "error") throw new Error();
    return target;
  });
  const controller = useAgentConversation({
    api: () => deferred.api,
    loadHistoryRecord
  });
  const sessionId = source.sessionId,
    runId = "test_run";
  await controller.restorePersistenceHistory({
    activeSessionId: sessionId,
    active: source,
    items: mode === "new" ? [] : [historyItemFor(target, sessionId)]
  });
  controller.draft.value = "照这个写三集";
  const docs = createScriptWorkspaceDocuments();
  const send = controller.sendMessage(docs[0]!, docs);
  deferred.resolveAccepted(0, {
    sessionId,
    runId,
    acceptedAt: new Date().toISOString(),
    runtime
  });
  await send;
  const base = { sessionId, runId, runtime };
  const tool = { ...base, toolName: "handoff_to_drafting", toolCallId: "call" };
  controller.handleEvent(
    createEnvelope(
      "tool.call_requested",
      { ...tool, args: { task: "写前三集" } },
      eventOptions(sessionId, runId, "request")
    )
  );
  const receipt = (isError = false) =>
    controller.handleEvent(
      createEnvelope(
        "tool.execution_completed",
        { ...tool, isError, resultSummary: "交接" },
        eventOptions(sessionId, runId, "result")
      )
    );
  let eventIndex = 0;
  const complete = () =>
    controller.handleEvent(
      createEnvelope(
        "agent.message_completed",
        {
          ...base,
          role: "assistant" as const,
          messageId: `${runId}_assistant`,
          content: "第三集：她终于打开密室。"
        },
        eventOptions(sessionId, runId, `complete-${++eventIndex}`)
      )
    );
  return { controller, loadHistoryRecord, receipt, complete, base, deferred };
}
it("keeps the author in planning and restores the sample only to the receiving role", async () => {
  const { controller, receipt, complete } = await setup();
  receipt();
  complete();
  complete();
  expect(controller.sessionId.value).toBe("plan");
  expect(controller.messages.value.at(-1)?.content).toContain("密室");
  const snapshot = controller.capturePersistenceSnapshot();
  expect(snapshot.conversations).toHaveLength(2);
  const receiver = snapshot.conversations.find(
    (item) => item.conversationRole === "drafting"
  )!;
  expect(receiver.messages.map((m) => m.content)).toEqual([
    "写前三集",
    "第三集：她终于打开密室。"
  ]);
  expect(
    prepareConversationMessageRewrite(receiver.messages, {
      messageId: receiver.messages[0]!.id,
      content: "换个开头"
    })
  ).toBeUndefined();
  const restored = useAgentConversation({
    api: () => undefined,
    initialPersistenceSnapshot: snapshot
  });
  expect(
    JSON.stringify(buildConversationHistory(restored.messages.value))
  ).not.toContain("密室");
  expect(lastWritingExchange(restored.messages.value)[1]?.content).toContain(
    "密室"
  );
  restored.selectConversation(receiver.sessionId);
  expect(restored.messages.value[0]?.writingRecord).toBe("task");
  expect(
    JSON.stringify(buildConversationHistory(restored.messages.value))
  ).not.toContain("只在规划");
});
it("appends only the approved snapshot, not duplicate action cards, over a lazy history with a draft", async () => {
  const { controller, loadHistoryRecord, receipt, complete } =
    await setup("disk");
  receipt();
  controller.messages.value.at(-1)!.editProposals = [
    createEditProposal({
      runId: "test_run",
      status: "accepted",
      userEditedText: "作者手改的最终对白"
    })
  ];
  complete();
  await vi.waitFor(() => expect(controller.isBusy.value).toBe(false));
  expect(loadHistoryRecord).toHaveBeenCalledTimes(1);
  const receiver = controller
    .capturePersistenceSnapshot()
    .conversations.find((item) => item.sessionId === "draft")!;
  expect(receiver.draft).toBe(target.draft);
  expect(receiver.selectedCloudSkillIds).toEqual(target.selectedCloudSkillIds);
  expect(receiver.messages[0]?.content).toBe("旧稿");
  expect(receiver.messages.at(-1)?.content).toContain("作者手改的最终对白");
  expect(receiver.messages.at(-1)?.editProposals).toBeUndefined();
  expect(
    JSON.stringify(buildConversationHistory(receiver.messages))
  ).not.toContain("最终对白");
  const change = controller
    .capturePersistenceChanges()
    .conversations.find((item) => item.sessionId === "draft");
  expect(change?.operations.map((op) => op.type)).toEqual([
    "putMessage",
    "putMessage"
  ]);
});
it("does not replace an unreadable conversation with an empty one", async () => {
  const { controller, receipt, complete } = await setup("error");
  receipt();
  complete();
  await vi.waitFor(() =>
    expect(controller.conversationError.value).toContain("另一栏")
  );
  expect(controller.messages.value.at(-1)?.content).toContain("密室");
  expect(
    controller
      .capturePersistenceChanges()
      .conversations.some((item) => item.sessionId === "draft")
  ).toBe(false);
});
it("does not archive a failed tool or stopped run", async () => {
  const { controller, receipt, complete } = await setup();
  receipt(true);
  complete();
  expect(controller.history.value).toHaveLength(1);
  const other = await setup();
  other.receipt();
  other.controller.handleEvent(
    createEnvelope(
      "agent.error",
      { ...other.base, code: "pi_agent.aborted", message: "已停止" },
      eventOptions("plan", "test_run", "abort")
    )
  );
  expect(other.controller.history.value).toHaveLength(1);
});
