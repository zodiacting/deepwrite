import type {
  ConversationHistoryApi,
  ConversationHistoryRecord,
  ConversationHistorySession
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
import { invalidateConversationHistoryCursor } from "./conversationHistoryWriter";
import { parseStoredMessage } from "../composables/agent-conversation/parse-message";

interface ReplyQuery {
  sessionId: string;
  runId: string;
  messageId: string;
}
interface Reply {
  id: string;
  timestamp: string;
  content: string;
  usage?: ConversationHistoryRecord;
}
type WebHistory = ConversationHistoryApi & {
  recoverReply?: (query: ReplyQuery) => Promise<Reply | null>;
};

/** Recover only the last unfinished response. A concurrent edit invalidates the
 * original read revision, including when a different tab already saved it. */
export async function restoreWebReply(
  api: WebHistory,
  key: string,
  session: ConversationHistorySession,
  messages: ConversationHistoryRecord[],
  signal?: AbortSignal
) {
  const last = messages.at(-1);
  if (
    !api.recoverReply ||
    session.deleted ||
    signal?.aborted ||
    !last ||
    last.role !== "assistant" ||
    last.remote ||
    last.processingCompletedAt ||
    !["stopped", "streaming"].includes(String(last.status)) ||
    typeof last.id !== "string" ||
    typeof last.runId !== "string" ||
    !parseStoredMessage(last)
  )
    return;
  const sessionId = session.sessionId;
  const result = await api.recoverReply({
    sessionId,
    runId: last.runId,
    messageId: last.id
  });
  if (!result?.content || signal?.aborted) return;
  const steps = Array.isArray(last.processingSteps)
    ? [...last.processingSteps]
    : [];
  const previous = steps.at(-1);
  if (
    previous &&
    typeof previous === "object" &&
    !Array.isArray(previous) &&
    previous.type === "response"
  )
    steps[steps.length - 1] = { ...previous, content: result.content };
  else
    steps.push({
      id: `${result.id}_response`,
      type: "response",
      content: result.content,
      createdAt: result.timestamp
    });
  const fields: ConversationHistoryRecord = {
    content: result.content,
    status: "completed",
    activityOnly: false,
    processingCompletedAt: result.timestamp,
    processingSteps: steps,
    ...(result.usage ? { usage: result.usage } : {})
  };
  if (!parseStoredMessage({ ...last, ...fields })) return;
  const patch = Object.entries(fields).map(([field, value]) => ({
    op: "set" as const,
    path: [field],
    value
  }));
  if (new TextEncoder().encode(JSON.stringify(patch)).length > 3 * 1024 * 1024)
    return;
  const receipt = await api.commit({
    key,
    sessionId,
    batchId: createId("reply"),
    sequence: session.sequence + 1,
    generation: session.generation,
    expectedRevision: session.revision,
    operations: [{ type: "patchMessage", messageId: last.id, changes: patch }]
  });
  invalidateConversationHistoryCursor(api, key, sessionId);
  Object.assign(last, fields);
  return receipt;
}
