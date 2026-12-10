import { describe, expect, it } from "vitest";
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
  it("carries the role only to a long workspace session prompt", async () => {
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
    await submitConversationTurn(api, turn, { workspace: {} });
    expect(payload).not.toHaveProperty("conversationRole");
  });
});
