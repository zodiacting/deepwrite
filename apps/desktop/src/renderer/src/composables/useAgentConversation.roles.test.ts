import { describe, expect, it, vi } from "vitest";
import {
  createDeferredApi,
  runtime
} from "./useAgentConversation.test-support";
import { longWorkspaceScaleFixture } from "../utils/longWorkspaceScale.test-support";
import { guidePrompt, writingGuide } from "../utils/longWritingGuide";
import { watch } from "vue";
import { useAgentConversation } from "./useAgentConversation";
import { submitConversationTurn } from "./agent-conversation/send-transport";
import { conversationHistoryItem } from "../utils/conversationHistoryIndex";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts";

const message = {
  id: "user-role",
  role: "user" as const,
  content: "先做本章规划",
  createdAt: "2026-12-09T00:00:00.000Z"
};
describe("long conversation role persistence and transport", () => {
  it("persists role in journal and snapshot and restores it when switching histories", () => {
    const first = useAgentConversation({
      api: () => undefined,
      initialMessages: [message]
    });
    first.conversationRole.value = "planning";
    expect(
      first.capturePersistenceChanges().conversations[0]?.metadata
        .conversationRole
    ).toBe("planning");
    const snapshot = first.capturePersistenceSnapshot();
    const restored = useAgentConversation({
      api: () => undefined,
      initialPersistenceSnapshot: snapshot
    });
    expect(restored.conversationRole.value).toBe("planning");
    const old = restored.sessionId.value;
    restored.newConversation();
    restored.conversationRole.value = "drafting";
    restored.messages.value.push({ ...message, id: "new-role" });
    expect(restored.selectConversation(old)).toBe(true);
    expect(restored.conversationRole.value).toBe("planning");
    expect(
      restored.history.value.find((item) => item.sessionId === old)
        ?.conversationRole
    ).toBe("planning");
    first.dispose();
    restored.dispose();
  });
  it("applies role preferences after asynchronous history fields are restored", async () => {
    const record = {
      sessionId: "remote-draft",
      conversationRole: "drafting" as const,
      messages: [message],
      draft: "",
      temperature: 0.7,
      approvalMode: "request-approval" as const,
      createdAt: message.createdAt,
      updatedAt: message.createdAt
    };
    const controller = useAgentConversation({
      api: () => undefined,
      initialMessages: [message],
      loadHistoryRecord: async () => record
    });
    controller.conversationRole.value = "planning";
    const stop = watch(
      controller.conversationRole,
      (role) => {
        if (role === "drafting") controller.temperature.value = 0.2;
      },
      { flush: "sync" }
    );
    expect(await controller.openConversation(record.sessionId)).toBe(true);
    expect(controller.temperature.value).toBe(0.2);
    stop();
    controller.dispose();
  });
  it("restores summary-only badges and defaults legacy records to auto", () => {
    const base = {
      sessionId: "s",
      messageCount: 1,
      metadata: {
        createdAt: message.createdAt,
        updatedAt: message.createdAt,
        conversationRole: "review"
      }
    };
    expect(conversationHistoryItem(base as never, null).conversationRole).toBe(
      "review"
    );
    expect(
      conversationHistoryItem(
        {
          ...base,
          metadata: { ...base.metadata, conversationRole: undefined }
        } as never,
        null
      ).conversationRole
    ).toBe("auto");
  });
  it("carries explicit roles to book sessions only, retaining the legacy auto defaults", async () => {
    let payload: unknown;
    const api = {
      session: {
        prompt: async (value: unknown) => {
          payload = value;
          return {};
        }
      }
    } as unknown as MaomaoxiezuoApi;
    const turn = {
      sessionId: "s",
      conversationRole: "review" as const,
      message: "检查这一章",
      history: [],
      replaceHistory: false,
      attachments: [],
      model: {}
    };
    await submitConversationTurn(api, turn, {
      workspace: {
        workspaceContext: { longWorkspace: { bookId: "book" } } as never
      }
    });
    expect(payload).toMatchObject({ conversationRole: "review" });
    for (const kind of ["shortWorkspace", "scriptWorkspace"]) {
      const workspace = {
        workspaceContext: { [kind]: { bookId: "book" } } as never
      };
      await submitConversationTurn(
        api,
        { ...turn, conversationRole: "planning" },
        { workspace }
      );
      expect(payload).toMatchObject({ conversationRole: "planning" });
      await submitConversationTurn(
        api,
        { ...turn, conversationRole: "auto" },
        { workspace }
      );
      expect(payload).not.toHaveProperty("conversationRole");
    }
    await submitConversationTurn(api, turn, {
      workspace: { workspaceContext: { libraryWorkspace: {} } as never }
    });
    expect(payload).not.toHaveProperty("conversationRole");
    await submitConversationTurn(api, turn, { workspace: {} });
    expect(payload).not.toHaveProperty("conversationRole");
  });
});

it.each([
  { en: false, next: "继续", expected: "request-approval" },
  { en: true, next: "Prepare the proposal", expected: "request-approval" },
  {
    en: false,
    next: "后续普通任务",
    expected: "request-approval"
  }
])(
  "requires review for every long-planning write regardless of the selected mode: $next",
  async ({ en, next, expected }) => {
    const api = createDeferredApi();
    const { book } = longWorkspaceScaleFixture(1);
    const ideaStep = writingGuide(en).find((step) => step.id === "idea")!;
    const controller = useAgentConversation({
      api: () => api.api,
      initialMessages: [
        {
          ...message,
          content: await guidePrompt(ideaStep, en, "先确定故事前提。")
        },
        {
          ...message,
          id: "reply",
          role: "assistant",
          content: "【长篇向导 · 本章章卡】\n这是模型引用，不代表另开任务。"
        },
        {
          ...message,
          id: "more",
          content:
            expected === "auto-approve"
              ? "【长篇向导 · 全书骨架】\n新任务"
              : "修改第三阶段"
        }
      ]
    });
    try {
      controller.conversationRole.value = "planning";
      controller.selectApprovalMode("auto-approve");
      controller.draft.value = next;
      const sending = controller.sendLongMessage({
        bookId: book.id,
        title: book.title,
        navigation: book.navigation,
        activeAgentId: "long",
        activeRoot: "plot_design"
      });
      await vi.waitFor(() => expect(api.prompts).toHaveLength(1));
      const sessionId = controller.sessionId.value;
      const runId = "run_planning";
      expect(api.prompts[0]).toMatchObject({
        message: next,
        conversationRole: "planning",
        writeApprovalMode: expected
      });
      expect(controller.approvalModeForRun(sessionId, runId)).toBe(expected);
      api.resolveAccepted(0, {
        sessionId,
        runId,
        runtime,
        acceptedAt: message.createdAt
      });
      await sending;
      expect(controller.approvalModeForRun(sessionId, runId)).toBe(expected);
      expect(controller.approvalMode.value).toBe("auto-approve");
    } finally {
      controller.dispose();
    }
  }
);

it("keeps planning writes review-gated after restoration without a guide heading", async () => {
  const api = createDeferredApi();
  const { book } = longWorkspaceScaleFixture(1);
  const first = useAgentConversation({ api: () => api.api });
  first.newConversation();
  first.conversationRole.value = "planning";
  first.draft.value = "我改了草稿，没有保留向导标题";
  const snapshot = first.capturePersistenceSnapshot();
  first.dispose();
  const controller = useAgentConversation({
    api: () => api.api,
    initialPersistenceSnapshot: snapshot
  });
  try {
    controller.selectApprovalMode("auto-approve");
    const sending = controller.sendLongMessage({
      bookId: book.id,
      title: book.title,
      navigation: book.navigation,
      activeAgentId: "long",
      activeRoot: "plot_design"
    });
    await vi.waitFor(() => expect(api.prompts).toHaveLength(1));
    const sessionId = controller.sessionId.value;
    expect(api.prompts[0]?.writeApprovalMode).toBe("request-approval");
    api.resolveAccepted(0, {
      sessionId,
      runId: "run_transferred",
      runtime,
      acceptedAt: message.createdAt
    });
    await sending;
    expect(controller.approvalModeForRun(sessionId, "run_transferred")).toBe(
      "request-approval"
    );
    expect(controller.approvalMode.value).toBe("auto-approve");
  } finally {
    controller.dispose();
  }
});
