import type { SessionConversationHistoryMessage } from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../../i18n";
import type { AgentEditProposal, ChatMessage } from "../../types/conversation";
import { writingHandoff } from "../../utils/writingHandoff";
import type { AgentConversationContext } from "./context";
import type { ConversationHistoryLoader } from "./history-loading";
import { settlementStatus } from "./proposal-settlements";
import { id } from "./shared";
import type { AgentConversationPersistenceRecord } from "./types";

const t = createScopedTranslator("workspace.history");

/** Continue a chat-only sample in the receiving context, never in the originating one. */
export function lastWritingExchange(
  messages: readonly ChatMessage[]
): SessionConversationHistoryMessage[] {
  let last: ChatMessage | undefined;
  for (let i = messages.length - 1; i >= 0; i--) {
    const candidate = messages[i];
    if (candidate?.role === "assistant" && writingHandoff(candidate)) {
      last = candidate;
      break;
    }
  }
  if (!last || last.status !== "completed") return [];
  const handoff = writingHandoff(last)!;
  if (!handoff.task) return [];
  const content = last.editProposals?.length
    ? t("checkSavedWork")
    : last.content.trim();
  if (!content || content.length > 24000) return [];
  return [
    { role: "user", content: handoff.task, createdAt: last.createdAt },
    { role: "assistant", content, createdAt: last.createdAt }
  ];
}

function proposalRecord(proposal: AgentEditProposal) {
  const status = settlementStatus(proposal);
  const label =
    status === "saved"
      ? t("savedAtTime")
      : status === "rejected"
        ? t("notAdopted")
        : t("candidateOnly");
  const sections = proposal.draftSectionCreationTarget?.sections
    .map((section) =>
      [section.title, section.bodyContent, section.characterStateContent]
        .filter(Boolean)
        .join("\n")
    )
    .join("\n\n");
  const text =
    (!proposal.userEditedTextTruncated ? proposal.userEditedText : undefined) ??
    proposal.reviewDraft ??
    sections ??
    proposal.longDraftTarget?.file.afterText ??
    proposal.proposedText ??
    proposal.summary;
  return `${label} · ${proposal.title}\n\n${text}`;
}

/** Append to the same role tab that its selector opens. Never activate it or duplicate approvals. */
export function createWritingArchive(
  ctx: AgentConversationContext,
  loader: ConversationHistoryLoader
) {
  return async (message: ChatMessage) => {
    const handoff = writingHandoff(message);
    if (
      !handoff ||
      !handoff.task ||
      handoff.role === ctx.conversationRole.value
    )
      return;
    const epoch = ctx.epoch;
    const target = ctx.history.value.find(
      (item) => !item.current && item.conversationRole === handoff.role
    );
    const sessionId = target?.sessionId ?? id("session");
    ctx.historyOperationPending.value = true;
    try {
      const proposals = message.editProposals ?? [];
      const content = [message.content, ...proposals.map(proposalRecord)]
        .filter(Boolean)
        .join("\n\n");
      if (!content.trim()) return;
      let record = ctx.storedConversations.value.find(
        (item) => item.sessionId === sessionId
      );
      if (target && !record) {
        record = await loader.loadRecord(sessionId);
        if (epoch !== ctx.epoch || !ctx.persistenceNotificationsEnabled) return;
        if (
          record.conversationRole !== handoff.role ||
          ctx.deferredPersistenceSessions.value.has(sessionId)
        )
          throw new Error();
        loader.installRecord(record);
      }
      if (ctx.deferredPersistenceSessions.value.has(sessionId))
        throw new Error();
      const createdAt = ctx.nextConversationTimestamp();
      if (!record) {
        ctx.persistenceJournal.registerLocalSession(sessionId);
        record = {
          sessionId,
          conversationRole: handoff.role,
          draft: "",
          messages: [],
          approvalMode: "request-approval",
          temperature: ctx.temperature.value,
          createdAt,
          updatedAt: createdAt
        };
      }
      const updatedAt = ctx.nextConversationTimestamp();
      const next: AgentConversationPersistenceRecord = {
        ...record,
        updatedAt,
        messages: [
          ...record.messages,
          {
            id: id("message"),
            role: "user",
            content: handoff.task,
            createdAt,
            writingRecord: "task"
          },
          {
            id: id("message"),
            role: "assistant",
            content,
            createdAt: updatedAt,
            status: "completed",
            writingRecord: proposals.length ? "proposal" : "reply"
          }
        ]
      };
      ctx.storedConversations.value = [
        ...ctx.storedConversations.value.filter(
          (item) => item.sessionId !== sessionId
        ),
        next
      ];
      ctx.persistenceMutationRevision++;
      ctx.persistenceJournal.record({ type: "structure" }, sessionId);
      ctx.sessionsRequiringHistoryReplacement.add(sessionId);
      ctx.emitPersistenceSnapshot();
    } catch {
      if (epoch === ctx.epoch) ctx.conversationError.value = t("archiveFailed");
    } finally {
      if (epoch === ctx.epoch) ctx.historyOperationPending.value = false;
    }
  };
}
