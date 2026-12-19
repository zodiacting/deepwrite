import type {
  ConversationHistoryApi,
  ConversationHistoryRecord,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts";
import { createConversationHistoryWrite } from "./conversationHistoryWriter";
import type { AgentConversationPersistenceRecord } from "../composables/agent-conversation/types";
interface HistoryFile {
  type: "history";
  key: string;
  sessionId: string;
  deleted: boolean;
  metadata: Omit<AgentConversationPersistenceRecord, "messages">;
  records: Array<{
    messageId: string;
    position: number;
    value: ConversationHistoryRecord;
  }>;
}
type SettingsFile = {
  [
    K in
      | "generalSettings"
      | "appearance"
      | "longAgents"
      | "libraryAgents"
      | "workspaceAgents"
  ]: { type: K; settings: Parameters<MaomaoxiezuoApi[K]["save"]>[0] };
}[
  | "generalSettings"
  | "appearance"
  | "longAgents"
  | "libraryAgents"
  | "workspaceAgents"];
async function importHistory(
  history: ConversationHistoryApi,
  file: HistoryFile
) {
  const { key, sessionId, metadata, records } = file;
  if (
    typeof key !== "string" ||
    !key.startsWith("conversation-history:") ||
    !sessionId ||
    !Array.isArray(records) ||
    !metadata
  )
    throw new Error("Invalid history");
  if (await history.session({ key, sessionId })) return "skipped";
  // The writer normally resumes a known session. Force a new revision-zero insert here,
  // so even a concurrent same-ID import can never replace an existing conversation.
  const writer = { ...history, session: async () => null };
  await createConversationHistoryWrite(writer, key, {
    revision: 0,
    activeSessionId: "",
    conversations: [
      {
        sessionId,
        metadata: { ...metadata, sessionId },
        operations: records.map(({ messageId, position, value }) => ({
          type: "putMessage",
          messageId,
          position,
          value
        }))
      }
    ]
  })();
  const result = await history.session({ key, sessionId });
  if (!result || result.messageCount !== records.length)
    throw new Error("Missing import receipt");
  if (file.deleted)
    await history.commit({
      key,
      sessionId,
      batchId: crypto.randomUUID(),
      generation: result.generation,
      sequence: result.sequence + 1,
      expectedRevision: result.revision,
      operations: [{ type: "setDeleted", deleted: true }]
    });
  return "imported";
}
export async function importProfileFile(api: MaomaoxiezuoApi, file: File) {
  const entry = JSON.parse(await file.text()) as (
    SettingsFile | HistoryFile
  ) & { format: string };
  if (entry.format !== "maomao-writing.v1") throw new Error("Invalid format");
  switch (entry.type) {
    case "history": {
      const history = api.conversationPersistence?.history;
      if (!history) throw new Error("History unavailable");
      return importHistory(history, entry);
    }
    case "generalSettings":
      await api.generalSettings.save({
        ...entry.settings,
        externalControlEnabled: false,
        useNetworkProxy: false
      });
      break;
    case "appearance":
      await api.appearance.save(entry.settings);
      break;
    case "longAgents":
      await api.longAgents.save(entry.settings);
      break;
    case "workspaceAgents":
      await api.workspaceAgents.save(entry.settings);
      break;
    case "libraryAgents":
      await api.libraryAgents.save(entry.settings);
      break;
    default:
      throw new Error("Unsupported preferences");
  }
  return "imported";
}
