import { nextTick } from "vue";
import type { UserPromptAttachment } from "@maomaoxiezuo/contracts";
import {
  clearBookPlotFusionFocusIntent,
  setBookPlotFusionFocusIntent
} from "../features/book-plot-fusion/focus";
import {
  createDeferredApi,
  createScriptWorkspaceDocuments,
  createEnvelope,
  describe,
  document,
  eventOptions,
  expect,
  it,
  runtime,
  useAgentConversation,
  vi
} from "./useAgentConversation.test-support";

const image: UserPromptAttachment = {
  id: "image",
  kind: "image",
  name: "cover.png",
  mediaType: "image/png",
  size: 4,
  data: "AAAA"
};

async function settle(): Promise<void> {
  // The coordinator can await a lazy module before submitting the turn.
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let index = 0; index < 4; index += 1) {
    await nextTick();
    await Promise.resolve();
  }
}

async function startRun(runId = "run_first") {
  const deferred = createDeferredApi();
  const controller = useAgentConversation({
    api: () => deferred.api,
    idleTimeoutMs: 10_000
  });
  controller.followUps.setDispatcher((attachments) =>
    controller.sendMessage(document, [], {}, attachments)
  );
  controller.draft.value = "写第三章";
  const sessionId = controller.sessionId.value;
  const sending = controller.sendMessage(document);
  deferred.resolveAccepted(0, {
    sessionId,
    runId,
    acceptedAt: new Date().toISOString(),
    runtime
  });
  await sending;
  return { controller, deferred, sessionId, runId };
}

function completed(sessionId: string, runId: string, content = "完成") {
  return createEnvelope(
    "agent.message_completed",
    {
      sessionId,
      runId,
      messageId: `${runId}_assistant`,
      role: "assistant" as const,
      content,
      runtime
    },
    eventOptions(sessionId, runId, `evt_${runId}_completed`)
  );
}

function aborted(sessionId: string, runId: string) {
  return createEnvelope(
    "agent.error",
    {
      sessionId,
      runId,
      code: "pi_agent.aborted",
      message: "智能体运行已中止。",
      runtime
    },
    eventOptions(sessionId, runId, `evt_${runId}_aborted`)
  );
}

function delivered(sessionId: string, runId: string, steerId: string) {
  return createEnvelope(
    "agent.steering_delivered",
    {
      sessionId,
      runId,
      messageId: `${runId}_assistant`,
      steerId,
      content: "主角改名林舟",
      deliveredAt: new Date().toISOString(),
      runtime
    },
    eventOptions(sessionId, runId, `evt_${steerId}_delivered`)
  );
}

describe("agent conversation controller: follow-up queue", () => {
  it("waits above the composer and follows the run without touching the draft", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    expect(controller.followUps.canQueue.value).toBe(true);
    controller.draft.value = "主角改名林舟";
    expect(controller.followUps.enqueue([])).toBe(true);
    expect(controller.draft.value).toBe("");
    controller.draft.value = "还在想的下一句";

    // Sending only queues it: nothing reaches the run until the user says so.
    expect(deferred.steers).toEqual([]);
    expect(
      controller.followUps.waitingItems.value.map((item) => item.content)
    ).toEqual(["主角改名林舟"]);
    expect(controller.followUps.sentItems.value).toEqual([]);

    controller.handleEvent(completed(sessionId, runId));
    await settle();

    expect(deferred.prompts).toHaveLength(2);
    expect(deferred.prompts[1]?.message).toBe("主角改名林舟");
    expect(controller.draft.value).toBe("还在想的下一句");
    expect(controller.followUps.items.value).toEqual([]);
    expect(
      controller.messages.value
        .filter((message) => message.role === "user")
        .map((message) => message.content)
    ).toEqual(["写第三章", "主角改名林舟"]);
  });

  it("sends queued messages one turn at a time", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    controller.draft.value = "第一条";
    controller.followUps.enqueue([]);
    controller.draft.value = "第二条";
    controller.followUps.enqueue([]);

    controller.handleEvent(completed(sessionId, runId));
    await settle();
    expect(deferred.prompts.map((prompt) => prompt.message)).toEqual([
      "写第三章",
      "第一条"
    ]);
    expect(
      controller.followUps.items.value.map((item) => item.content)
    ).toEqual(["第二条"]);

    deferred.resolveAccepted(1, {
      sessionId,
      runId: "run_second",
      acceptedAt: new Date().toISOString(),
      runtime
    });
    await settle();
    controller.handleEvent(completed(sessionId, "run_second"));
    await settle();
    expect(deferred.prompts[2]?.message).toBe("第二条");
  });

  it("pauses after a stop and sends only when asked", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    controller.draft.value = "停下后再说";
    controller.followUps.enqueue([]);

    controller.handleEvent(aborted(sessionId, runId));
    await settle();
    expect(deferred.prompts).toHaveLength(1);
    expect(controller.followUps.paused.value).toBe(true);

    const item = controller.followUps.items.value[0]!;
    controller.followUps.sendNow(item.id);
    await settle();
    expect(deferred.prompts[1]?.message).toBe("停下后再说");
  });

  it("keeps an image for the next turn when asked to send it now", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    controller.draft.value = "看这张图";
    controller.followUps.enqueue([image]);
    const item = controller.followUps.items.value[0]!;

    controller.followUps.sendNow(item.id);
    expect(controller.followUps.items.value[0]?.state).toBe("queued");
    expect(controller.followUps.waitingItems.value).toHaveLength(1);
    expect(deferred.steers).toEqual([]);

    controller.handleEvent(completed(sessionId, runId));
    await settle();
    expect(deferred.prompts[1]?.message).toBe("看这张图");
  });

  it("steers the running agent and records the delivered note", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    controller.draft.value = "主角改名林舟";
    controller.followUps.enqueue([]);
    const item = controller.followUps.items.value[0]!;

    controller.followUps.sendNow(item.id);
    expect(controller.followUps.items.value[0]?.state).toBe("steering");
    // Send now moves it from above the composer into the conversation.
    expect(controller.followUps.waitingItems.value).toEqual([]);
    expect(
      controller.followUps.sentItems.value.map((entry) => entry.content)
    ).toEqual(["主角改名林舟"]);
    expect(deferred.steers).toEqual([
      { sessionId, runId, steerId: item.id, message: "主角改名林舟" }
    ]);

    controller.handleEvent(delivered(sessionId, runId, item.id));
    expect(controller.followUps.items.value).toEqual([]);
    const reply = controller.messages.value.find(
      (message) => message.role === "assistant" && message.runId === runId
    );
    expect(reply?.processingSteps).toContainEqual(
      expect.objectContaining({
        type: "user_note",
        noteId: item.id,
        content: "主角改名林舟"
      })
    );

    controller.handleEvent(completed(sessionId, runId));
    await settle();
    expect(deferred.prompts).toHaveLength(1);
    controller.draft.value = "继续";
    void controller.sendMessage(document);
    await settle();
    expect(deferred.prompts[1]?.conversationHistory?.[0]?.content).toContain(
      "主角改名林舟"
    );
  });

  it("sends a steer that missed the run as the next turn from its bubble", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    controller.draft.value = "没赶上的补充";
    controller.followUps.enqueue([]);
    controller.followUps.sendNow(controller.followUps.items.value[0]!.id);

    controller.handleEvent(completed(sessionId, runId));
    expect(controller.followUps.waitingItems.value).toEqual([]);
    await settle();
    expect(deferred.prompts[1]?.message).toBe("没赶上的补充");
    expect(controller.followUps.items.value).toEqual([]);
  });

  it("moves an undelivered steer back above the composer after a stop", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    controller.draft.value = "停下时还没送达";
    controller.followUps.enqueue([]);
    controller.followUps.sendNow(controller.followUps.items.value[0]!.id);

    controller.handleEvent(aborted(sessionId, runId));
    await settle();
    expect(deferred.prompts).toHaveLength(1);
    expect(controller.followUps.sentItems.value).toEqual([]);
    expect(
      controller.followUps.waitingItems.value.map((item) => item.state)
    ).toEqual(["queued"]);
  });

  it("keeps a steer refused at the end of the run for the next turn", async () => {
    const { controller, deferred } = await startRun();
    vi.spyOn(deferred.api.session, "steer").mockRejectedValueOnce({
      code: "agent.steering_closed",
      message: "本轮已在收尾"
    });
    controller.draft.value = "被拒的补充";
    controller.followUps.enqueue([]);
    controller.followUps.sendNow(controller.followUps.items.value[0]!.id);
    await settle();
    expect(controller.followUps.items.value[0]?.state).toBe("queued");
    expect(controller.followUps.waitingItems.value).toEqual([]);
  });

  it("returns a steer that failed outright to the queue", async () => {
    const { controller, deferred } = await startRun();
    vi.spyOn(deferred.api.session, "steer").mockRejectedValueOnce(
      new Error("通道断开")
    );
    controller.draft.value = "发不出去的补充";
    controller.followUps.enqueue([]);
    controller.followUps.sendNow(controller.followUps.items.value[0]!.id);
    await settle();
    expect(controller.followUps.sentItems.value).toEqual([]);
    expect(
      controller.followUps.waitingItems.value.map((item) => item.state)
    ).toEqual(["queued"]);
  });

  it("gives a withdrawn message back and folds unsent ones into the draft", async () => {
    const { controller } = await startRun();
    controller.draft.value = "先撤回";
    controller.followUps.enqueue([]);
    controller.draft.value = "留在队列";
    controller.followUps.enqueue([]);
    const [first] = controller.followUps.items.value;

    expect(controller.followUps.withdraw(first!.id)?.content).toBe("先撤回");
    expect(
      controller.followUps.items.value.map((item) => item.content)
    ).toEqual(["留在队列"]);

    controller.draft.value = "正在写";
    controller.dispose();
    expect(controller.draft.value).toBe("留在队列\n正在写");
  });

  it("keeps a scoped draft and uploads out of unscoped follow-ups and steering", async () => {
    const { controller, deferred, sessionId, runId } = await startRun();
    const scope = {
      book: { projectType: "script" as const, projectId: "script-A" },
      revision: 7,
      nodeIds: ["9", "10", "11"],
      fullTree: false
    };
    controller.draft.value = "只接这三件事";
    controller.draftFusionScope.value = scope;
    controller.followUps.draftAttachments.value = [image];
    expect(controller.followUps.enqueue([image])).toBe(false);
    controller.handleEvent(completed(sessionId, runId));
    await settle();
    expect(controller.followUps.items.value).toEqual([]);
    expect(controller.draft.value).toBe("只接这三件事");
    expect(controller.draftFusionScope.value).toEqual(scope);
    expect(controller.followUps.draftAttachments.value).toEqual([image]);
    controller.draft.value = "";
    expect(
      await controller.followUps.dispatchIfIdle("写下一集", () => true)
    ).toBeUndefined();
    expect(deferred.prompts).toHaveLength(1);
    expect(deferred.steers).toEqual([]);
    controller.dispose();
  });

  it("refuses more than five queued messages", async () => {
    const { controller } = await startRun();
    for (let index = 0; index < 5; index += 1) {
      controller.draft.value = `第 ${index} 条`;
      expect(controller.followUps.enqueue([])).toBe(true);
    }
    controller.draft.value = "第六条";
    expect(controller.followUps.enqueue([])).toBe(false);
    expect(controller.draft.value).toBe("第六条");
  });
});

it("sends a toolbar selection without the composer's text, upload or plot-tree focus", async () => {
  const deferred = createDeferredApi();
  const controller = useAgentConversation({ api: () => deferred.api });
  const documents = createScriptWorkspaceDocuments();
  const body = documents.find((doc) => doc.draftFileKind === "body")!;
  const book = { projectType: "script" as const, projectId: body.workspaceId! };
  const scope = { book, nodeIds: ["event-9"], revision: 9, fullTree: false };
  setBookPlotFusionFocusIntent(book, {
    fullTree: true,
    enabledNodeIds: scope.nodeIds
  });
  const selection = {
    kind: "text" as const,
    id: "editor_reference_excerpt",
    name: "episode",
    mediaType: "text/plain; source=editor-selection" as const,
    size: 4,
    content: "Rain"
  };
  try {
    controller.followUps.setDispatcher((files) =>
      controller.sendMessage(body, documents, {}, files)
    );
    controller.conversationRole.value = "drafting";
    controller.draft.value = "稍后再发的内容";
    controller.draftFusionScope.value = scope;
    controller.followUps.draftAttachments.value = [image];
    deferred.resolveAccepted(0, {
      sessionId: controller.sessionId.value,
      runId: "polish",
      acceptedAt: new Date().toISOString(),
      runtime
    });
    const run = await controller.followUps.dispatchEditorSelection(
      "精修对白",
      selection,
      () => true
    );
    expect(run).toBe("polish");
    expect(deferred.prompts[0]).toMatchObject({
      message: "精修对白",
      attachments: [selection],
      conversationRole: "drafting"
    });
    expect(
      deferred.prompts[0]?.workspaceContext?.bookPlotFusionFocus
    ).toBeUndefined();
    expect(controller.draft.value).toBe("稍后再发的内容");
    expect(controller.draftFusionScope.value).toEqual(scope);
    expect(controller.followUps.draftAttachments.value).toEqual([image]);
    expect(controller.followUps.acceptedReferences.value).toEqual([]);
    expect(controller.followUps.items.value).toEqual([]);
  } finally {
    clearBookPlotFusionFocusIntent(book);
    controller.dispose();
  }
});

it("sends one guarded turn through normal approval, without scheduling retries or clearing user text", async () => {
  const { controller, deferred, sessionId, runId } = await startRun();
  controller.handleEvent(completed(sessionId, runId));
  await settle();
  controller.draft.value = "保留";
  expect(
    await controller.followUps.dispatchIfIdle("第四集", () => true)
  ).toBeUndefined();
  expect(controller.draft.value).toBe("保留");
  controller.draft.value = "";
  const guard = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
  expect(
    await controller.followUps.dispatchIfIdle("第四集", guard)
  ).toBeUndefined();
  expect(deferred.prompts).toHaveLength(1);
  const pending = controller.followUps.dispatchIfIdle("第四集", () => true);
  await settle();
  expect(deferred.prompts[1]?.message).toBe("第四集");
  deferred.resolveAccepted(1, {
    sessionId,
    runId: "next",
    acceptedAt: new Date().toISOString(),
    runtime
  });
  expect(await pending).toBe("next");
  expect(controller.followUps.items.value).toEqual([]);
  controller.handleEvent(completed(sessionId, "next"));
  controller.dispose();
});
