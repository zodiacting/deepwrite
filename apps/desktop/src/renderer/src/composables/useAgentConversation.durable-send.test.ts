import { effectScope, nextTick, ref } from "vue";
import { useConversationComposer } from "./useConversationComposer";
import { describe, expect, it, vi } from "vitest";
import {
  createDeferredApi,
  document,
  runtime
} from "./useAgentConversation.test-support";
import { useAgentConversation } from "./useAgentConversation";

describe("durable user messages", () => {
  it("identifies storage failure before model dispatch and retains the unsent draft", async () => {
    const deferred = createDeferredApi();
    const controller = useAgentConversation({
      api: () => deferred.api,
      flushPersistence: async () => {
        throw {
          code: "renderer_state.command_failed",
          message: "fixture readonly",
          details: { storageCode: "permission_denied", nativeCode: "EACCES" }
        };
      }
    });
    try {
      controller.draft.value = "尚未发送的问题";
      await controller.sendMessage(document);
      expect(deferred.promptCount()).toBe(0);
      expect(controller.conversationError.value).toContain(
        "用户数据目录无法写入"
      );
      expect(controller.draft.value).toBe("尚未发送的问题");
      expect(controller.messages.value).toHaveLength(1);
    } finally {
      controller.dispose();
    }
  });

  it("waits for persistence acknowledgement before contacting the model", async () => {
    const deferred = createDeferredApi();
    let acknowledge!: () => void;
    const flushPersistence = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          acknowledge = resolve;
        })
    );
    const controller = useAgentConversation({
      api: () => deferred.api,
      flushPersistence
    });
    try {
      controller.draft.value = "等待保存的问题";
      const sending = controller.sendMessage(document);
      expect(flushPersistence).toHaveBeenCalledOnce();
      expect(controller.messages.value[0]?.content).toBe("等待保存的问题");
      expect(deferred.promptCount()).toBe(0);
      acknowledge();
      await Promise.resolve();
      expect(deferred.promptCount()).toBe(1);
      deferred.resolveAccepted(0, {
        sessionId: controller.sessionId.value,
        runId: "run-durable",
        acceptedAt: "2026-09-11T00:00:00.000Z",
        runtime
      });
      await sending;
    } finally {
      controller.dispose();
    }
  });

  it("keeps a failed user message and draft, and retries without duplicating the message", async () => {
    const deferred = createDeferredApi();
    const flushPersistence = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("模拟存储不可写"))
      .mockResolvedValue(undefined);
    const controller = useAgentConversation({
      api: () => deferred.api,
      flushPersistence
    });
    try {
      controller.draft.value = "不能丢失的问题";
      await controller.sendMessage(document);
      const messageId = controller.messages.value[0]!.id;
      expect(deferred.promptCount()).toBe(0);
      expect(controller.isBusy.value).toBe(false);
      expect(controller.conversationError.value).toBe("模拟存储不可写");
      expect(controller.draft.value).toBe("不能丢失的问题");
      expect(
        controller.messages.value.map((message) => message.content)
      ).toEqual(["不能丢失的问题"]);
      const retry = controller.sendMessage(document);
      await Promise.resolve();
      expect(controller.messages.value.map((message) => message.role)).toEqual([
        "user",
        "assistant"
      ]);
      expect(controller.messages.value[0]?.id).toBe(messageId);
      expect(deferred.prompts[0]?.conversationHistory).toBeUndefined();
      deferred.resolveAccepted(0, {
        sessionId: controller.sessionId.value,
        runId: "run-retry-save",
        acceptedAt: "2026-09-11T00:00:00.000Z",
        runtime
      });
      await retry;
    } finally {
      controller.dispose();
    }
  });

  it("does not dispatch an acknowledged pending prompt after switching sessions", async () => {
    const deferred = createDeferredApi();
    let acknowledge!: () => void;
    const controller = useAgentConversation({
      api: () => deferred.api,
      flushPersistence: () =>
        new Promise<void>((resolve) => {
          acknowledge = resolve;
        })
    });
    try {
      controller.draft.value = "旧会话问题";
      const sending = controller.sendMessage(document);
      controller.newConversation();
      acknowledge();
      await sending;
      expect(deferred.promptCount()).toBe(0);
      expect(controller.messages.value).toEqual([]);
    } finally {
      controller.dispose();
    }
  });
});

it("keeps uploads and manuscript selections until a matching runtime receipt, including on retry", async () => {
  const deferred = createDeferredApi();
  const c = useAgentConversation({ api: () => deferred.api });
  const scope = effectScope();
  const pendingAttachments = c.followUps.draftAttachments;
  const upload = {
    id: "note",
    kind: "text" as const,
    mediaType: "text/plain",
    name: "note.txt",
    size: 12,
    content: "独立附件"
  };
  pendingAttachments.value = [upload];
  const selected = {
    id: "quote",
    resourceId: "one",
    documentId: "file",
    documentTitle: "A",
    documentPath: [],
    text: "只供参考",
    start: 0,
    end: 4,
    startLine: 1,
    endLine: 1,
    label: "A"
  };
  const refs = ref([selected]);
  let sent: Promise<void> | undefined;
  const composer = scope.run(() =>
    useConversationComposer({
      draft: () => c.draft.value,
      canSend: () => c.canSend.value,
      canSendAttachments: () => c.canSendAttachments.value,
      runtimeAvailable: () => true,
      libraryDomain: () => undefined,
      availableSkills: () => [],
      availableMaterials: () => [],
      availableTeamMembers: () => null,
      editorReferences: () => refs.value,
      textAttachmentMaxCharacters: () => 4000,
      textAttachmentsTotalMaxCharacters: () => 12000,
      pendingAttachments,
      readingAttachments: ref(false),
      emitDraft: vi.fn(),
      emitSend: (items) => {
        sent = c.sendMessage(document, [], {}, items);
      },
      acceptedReferences: () => c.followUps.acceptedReferences.value,
      emitClearEditorReferences: () => {
        refs.value = [];
      },
      removeReference: (id) => {
        refs.value = refs.value.filter((r) => r.id !== id);
      }
    })
  )!;
  try {
    const draft = "  保留这句原话。\n";
    c.draft.value = draft;
    composer.submitMessage();
    deferred.rejectPrompt(0, new Error("offline"));
    await sent;
    expect(c.draft.value).toBe(draft);
    expect(pendingAttachments.value).toEqual([upload]);
    expect(refs.value).toEqual([selected]);
    expect(JSON.stringify(c.capturePersistenceSnapshot())).not.toContain(
      upload.content
    );
    composer.submitMessage();
    expect(c.followUps.canQueue.value).toBe(false);
    pendingAttachments.value = [upload, { ...upload, id: "next" }];
    refs.value.push({ ...selected, id: "new" });
    deferred.resolveAccepted(1, {
      sessionId: c.sessionId.value,
      runId: "run-accepted",
      acceptedAt: new Date().toISOString(),
      runtime
    });
    await sent;
    await nextTick();
    expect(pendingAttachments.value.map((a) => a.id)).toEqual(["next"]);
    expect(refs.value.map((a) => a.id)).toEqual(["new"]);
    expect(c.messages.value.filter((m) => m.role === "user")).toHaveLength(1);
  } finally {
    scope.stop();
    c.dispose();
  }
});

it("parks attachments in the originating session, not in history or the next chat", () => {
  const deferred = createDeferredApi();
  const c = useAgentConversation({ api: () => deferred.api });
  try {
    const session = c.sessionId.value;
    const pending = c.followUps.draftAttachments;
    pending.value = [
      {
        id: "a",
        kind: "text",
        mediaType: "text/plain",
        name: "secret.txt",
        size: 1,
        content: "A"
      }
    ];
    c.draft.value = "附件说明";
    c.newConversation();
    expect(c.sessionId.value).not.toBe(session);
    expect(pending.value).toEqual([]);
    expect(c.selectConversation(session)).toBe(true);
    expect(pending.value[0]?.id).toBe("a");
  } finally {
    c.dispose();
  }
});
