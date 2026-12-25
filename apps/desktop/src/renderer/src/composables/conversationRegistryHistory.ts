import type {
  ConversationHistoryApi,
  LongConversationRole
} from "@maomaoxiezuo/contracts";
import { loadConversationHistoryRecord } from "../utils/conversationHistoryRecordLoader";
import {
  conversationHistoryItem,
  listConversationHistoryIndex,
  withHistoryDates
} from "../utils/conversationHistoryIndex";
import type { UseAgentConversationOptions } from "./useAgentConversation";

type Management = NonNullable<UseAgentConversationOptions["historyManagement"]>;

export function createConversationRegistryHistory(
  api: ConversationHistoryApi,
  key: string,
  role?: Exclude<LongConversationRole, "auto">
) {
  // Management is opened by the user; restoring the active conversation needs
  // only the paginated reader, not deletion receipts and recovery orchestration.
  let management: Promise<Management> | undefined;
  function getManagement(): Promise<Management> {
    management ??= import("./conversationRegistryHistoryManagement")
      .then(({ createRegistryHistoryManagement }) =>
        createRegistryHistoryManagement(api, key)
      )
      .catch((error: unknown) => {
        management = undefined;
        throw error;
      });
    return management;
  }
  const hooks: Pick<
    UseAgentConversationOptions,
    "loadHistoryRecord" | "historyManagement"
  > = {
    loadHistoryRecord: (sessionId) =>
      loadConversationHistoryRecord(api, key, sessionId),
    historyManagement: {
      delete: async (sessionId) => (await getManagement()).delete(sessionId),
      restore: async (sessionId) => (await getManagement()).restore(sessionId),
      listDeleted: async () => (await getManagement()).listDeleted()
    }
  };
  async function initialHistory(fallbackSessionId: string) {
    const index = await listConversationHistoryIndex(api, key);
    const items = role
      ? index.items.filter(
          (item) =>
            item.conversationRole === role ||
            (role === "planning" && item.conversationRole === "auto")
        )
      : index.items;
    if (role && index.activeSessionId) {
      const activeSession = await api.session({
        key,
        sessionId: index.activeSessionId,
        maxBytes: 64 * 1024
      });
      const activeRole = activeSession?.metadata.conversationRole;
      if (
        activeSession &&
        !activeSession.deleted &&
        (activeRole === role ||
          (role === "planning" && activeRole === "auto")) &&
        !items.some(({ sessionId }) => sessionId === activeSession.sessionId)
      ) {
        items.push(
          conversationHistoryItem(
            await withHistoryDates(api, key, activeSession),
            activeSession.sessionId
          )
        );
        items.sort(
          (left, right) =>
            Date.parse(right.updatedAt) - Date.parse(left.updatedAt)
        );
      }
    }
    const activeSessionId = items[0]?.sessionId ?? fallbackSessionId;
    const active = items.length
      ? await loadConversationHistoryRecord(api, key, activeSessionId)
      : undefined;
    return {
      ...index,
      activeSessionId,
      items,
      ...(active ? { active } : {})
    };
  }
  return { hooks, initialHistory };
}
