import { expect, it, vi } from "vitest";
import type { ConversationHistoryApi } from "@maomaoxiezuo/contracts";
import { listConversationHistoryIndex } from "./conversationHistoryIndex";

it("retains an empty role conversation when it only contains a saved draft", async () => {
  const api = {
    list: vi.fn(async () => ({
      activeSessionId: "drafting-session",
      sessions: [
        {
          sessionId: "drafting-session",
          metadata: {
            conversationRole: "drafting",
            draft: "第一章尚未发送的正文",
            createdAt: "2026-12-25T00:00:00.000Z",
            updatedAt: "2026-12-25T00:01:00.000Z"
          },
          revision: 1,
          generation: 1,
          sequence: 1,
          deleted: false,
          messageCount: 0,
          byteLength: 32
        }
      ],
      nextSessionId: null
    }))
  } as unknown as ConversationHistoryApi;

  const index = await listConversationHistoryIndex(api, "long:book:chat");

  expect(index.items).toMatchObject([
    {
      sessionId: "drafting-session",
      conversationRole: "drafting",
      messageCount: 0
    }
  ]);
});
