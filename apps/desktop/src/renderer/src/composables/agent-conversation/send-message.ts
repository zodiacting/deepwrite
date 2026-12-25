import {pendingReferences} from "../continuityPending";
import { formatError, getErrorCode, getErrorDetail } from "../../i18n/errors";
import { createScopedTranslator } from "../../i18n";
import { preparePromptContext } from "./request-context";
import type { AgentConversationContext } from "./context";
import type {
  ExtrasChatTask,
  UserPromptAttachment,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import type {
  AgentApprovalMode,
  ChatMessage,
  ConversationMessageRewriteRequest
} from "../../types/conversation";
import type { WorkspaceDocument } from "../../types/workspace";
import { conversationPromptError } from "../../utils/conversationPromptBudget";
import { workspaceWebSearchPromptFields } from "./web-search";
import { writingHandoff } from "../../utils/writingHandoff";
import { lastWritingExchange } from "./writing-record";
import { buildConversationRestore } from "./history";
import {
  cancelContextCompaction,
  pendingContextCompaction
} from "./context-compaction";
import {
  conversationMessageRewriteIsCurrent,
  prepareConversationMessageRewrite
} from "./history-rewrite";
import type { WorkspaceContextAttachments } from "./types";
import {
  claimPendingActivityPlaceholder,
  createPendingAssistantMessage,
  discardPendingAssistantMessage
} from "./message-identity";
import { id, rememberBounded } from "./shared";
import { cloneChatTask, submitConversationTurn } from "./send-transport";
import { collectProposalSettlements } from "./proposal-settlements";
import { notifyBookPlotFusionPrefixWarning } from "./book-plot-fusion-warning";

const t = createScopedTranslator("workspace.sendMessage");

type SendMessageContext = Pick<
  AgentConversationContext,
  | "options"
  | "messages"
  | "draft"
  | "draftFusionScope"
  | "conversationError"
  | "isBusy"
  | "hasPendingEditReview"
  | "deferredPersistenceSessions"
  | "resetTransientConversationState"
  | "unconfirmedUserMessageId"
  | "epoch"
  | "sessionId"
  | "sessionsRequiringHistoryReplacement"
  | "attemptSequence"
  | "agentTeamMode"
  | "runPersistenceBatch"
  | "pendingAttemptId"
  | "approvalModeByAttempt"
  | "approvalMode"
  | "submitting"
  | "scheduleIdleTimeout"
  | "configuredModels"
  | "selectedModelId"
  | "thinkingLevel"
  | "conversationRole"
  | "temperature"
  | "webSearchEnabled"
  | "observedRunByAttempt"
  | "failProtocol"
  | "messageMutations"
  | "runMessageIds"
  | "clearIdleTimer"
  | "finishedRunIds"
  | "runtime"
  | "rememberRunApprovalMode"
  | "activeRunId"
  | "markRunError"
  | "queuedDispatch"
  | "followUps"
  | "nextApprovalMode"
>;
export async function sendMessage(
  ctx: SendMessageContext,
  activeDocument: WorkspaceDocument | null,
  workspaceDocuments: WorkspaceDocument[] = [],
  attachments: WorkspaceContextAttachments = {},
  promptAttachments: UserPromptAttachment[] = [],
  contextOverride?: WorkspaceRuntimeContext,
  chatTask?: ExtrasChatTask,
  rewriteRequest?: ConversationMessageRewriteRequest
): Promise<void> {
  const api = ctx.options.api();
  const preparedRewrite = rewriteRequest
    ? prepareConversationMessageRewrite(ctx.messages.value, rewriteRequest)
    : undefined;
  if (rewriteRequest && !preparedRewrite) {
    return;
  }
  // Vue refs wrap objects in proxies, which Electron IPC cannot structured-clone.
  // Normalize at the API boundary so callers cannot accidentally leak proxies.
  const requestAttachments = preparedRewrite
    ? []
    : promptAttachments.map((attachment) => ({
        ...attachment
      }));
  const requestChatTask = chatTask ? cloneChatTask(chatTask) : undefined;
  // A queued follow-up brings its own words; the draft may hold the next one.
  const queued = preparedRewrite ? null : ctx.queuedDispatch;
  const submittedDraft = ctx.draft.value;
  const scope =
    !queued && !preparedRewrite ? ctx.draftFusionScope.value : undefined;
  const content =
    preparedRewrite?.content ??
    (queued?.content ||
      submittedDraft.trim() ||
      (requestAttachments.length
        ? t("pleaseReadAndAnalyzeTheAttachmentsIUploaded")
        : ""));
  if (!api) {
    ctx.conversationError.value = t(
      "theBrowserPreviewHasNoDesktopAgentRuntimeStart"
    );
    return;
  }
  if (
    !content ||
    (queued?.isCurrent && !queued.isCurrent()) ||
    ctx.isBusy.value ||
    ctx.hasPendingEditReview.value ||
    ctx.deferredPersistenceSessions.value.has(ctx.sessionId.value)
  ) {
    return;
  }
  const promptError = conversationPromptError(
    content,
    ctx.options.contextCompactionBudgetTokens?.(),
    requestAttachments
  );
  if (promptError) {
    ctx.conversationError.value = promptError;
    return;
  }
  if (preparedRewrite) {
    ctx.resetTransientConversationState();
  }
  const persistenceRetryIndex = ctx.unconfirmedUserMessageId
    ? ctx.messages.value.findIndex(
        (message) => message.id === ctx.unconfirmedUserMessageId
      )
    : -1;
  const priorMessages = preparedRewrite
    ? ctx.messages.value.slice(0, preparedRewrite.targetIndex)
    : persistenceRetryIndex >= 0
      ? ctx.messages.value.slice(0, persistenceRetryIndex)
      : ctx.messages.value;
  const proposalSettlements = chatTask
    ? undefined
    : collectProposalSettlements(priorMessages);
  let conversationRestore: ReturnType<typeof buildConversationRestore>;
  try {
    conversationRestore = buildConversationRestore(priorMessages);
  } catch (error) {
    ctx.conversationError.value = formatError(
      error,
      t("couldNotRestoreHistory")
    );
    return;
  }
  const writingHandoffHistory = chatTask
    ? []
    : lastWritingExchange(priorMessages);
  const previousReply = priorMessages.at(-1);
  const sendEpoch = ctx.epoch;
  const sendSessionId = ctx.sessionId.value;
  const replaceConversationHistory = Boolean(
    preparedRewrite ||
    (previousReply &&
      (previousReply.writingRecord || writingHandoff(previousReply))) ||
    ctx.sessionsRequiringHistoryReplacement.has(sendSessionId)
  );
  const attemptId = ++ctx.attemptSequence;
  const preparedContext = preparePromptContext(
    ctx,
    api,
    activeDocument,
    workspaceDocuments,
    attachments,
    contextOverride,
    requestChatTask !== undefined,
    sendEpoch,
    sendSessionId
  );
  const resolvedContext =
    preparedContext instanceof Promise
      ? await preparedContext
      : preparedContext;
  if (!resolvedContext || (queued?.isCurrent && !queued.isCurrent())) return;
  const { contextSnapshot } = resolvedContext;
  if (queued?.editorSelection && contextSnapshot?.bookPlotFusionFocus?.view === "fusion")
    delete contextSnapshot.bookPlotFusionFocus;
  if (scope) {
    const { projectType, projectId } = scope.book;
    const id =
      projectType === "long"
        ? contextSnapshot?.longWorkspace?.bookId
        : projectType === "short"
          ? contextSnapshot?.shortWorkspace?.id
          : contextSnapshot?.scriptWorkspace?.id;
    if (!contextSnapshot || id !== projectId) {
      ctx.conversationError.value = t("fusionScopeMismatch");
      return;
    }
    contextSnapshot.bookPlotFusionFocus = {
      view: "fusion",
      focusedNodeIds: [...scope.nodeIds],
      expectedRevision: scope.revision
    };
  }
  // Read-only extras chat has no workspace. Never load book anchors for a trial.
  if (contextSnapshot?.shortWorkspace || contextSnapshot?.longWorkspace) {
    try {
      const { prepareInitialBookStyleAnchor } =
        await import("../../utils/initialBookStyleAnchor");
      await prepareInitialBookStyleAnchor(api, contextSnapshot);
    } catch (error) {
      // Planning remains usable. The runtime's mandatory prose gate stops drafting
      // if no real passage could be obtained; it never falls back to a slogan.
      ctx.options.onContextWarning?.(
        formatError(error, "真实文风片段未就绪，写正文前请指定样章或章节锚点。")
      );
    }
  }
  if (
    ctx.epoch !== sendEpoch ||
    ctx.sessionId.value !== sendSessionId ||
    (!preparedRewrite &&
      !queued &&
      (ctx.draft.value !== submittedDraft ||
        ctx.draftFusionScope.value !== scope)) ||
    (queued?.isCurrent && !queued.isCurrent())
  )
    return;
  if (
    preparedRewrite &&
    !conversationMessageRewriteIsCurrent(ctx.messages.value, preparedRewrite)
  ) {
    return;
  }
  const userMessage: ChatMessage = {
    id: persistenceRetryIndex >= 0 ? ctx.unconfirmedUserMessageId! : id("user"),
    role: "user",
    content,
    createdAt: new Date().toISOString(),
    ...(requestAttachments.length
      ? {
          attachments: requestAttachments.map((attachment) => ({
            id: attachment.id,
            name: attachment.name,
            kind: attachment.kind,
            mediaType: attachment.mediaType,
            size: attachment.size,
            ...(attachment.kind === "text" && attachment.truncated
              ? { truncated: true }
              : {})
          }))
        }
      : {}),
    status: "completed"
  };
  let pendingAssistantId: string | undefined;
  if (preparedRewrite) {
    ctx.runPersistenceBatch(() => {
      ctx.messages.value.splice(preparedRewrite.targetIndex);
      ctx.messages.value.push(userMessage);
      pendingAssistantId = createPendingAssistantMessage(ctx).id;
    });
    ctx.sessionsRequiringHistoryReplacement.add(sendSessionId);
  } else {
    if (persistenceRetryIndex >= 0)
      ctx.messages.value.splice(persistenceRetryIndex, 1, userMessage);
    else ctx.messages.value.push(userMessage);
    pendingAssistantId = createPendingAssistantMessage(ctx).id;
    if (queued) queued.markSent();
    else ctx.draft.value = "";
  }
  ctx.unconfirmedUserMessageId = userMessage.id;
  ctx.conversationError.value = null;
  ctx.pendingAttemptId.value = attemptId;
  // This attempt snapshot drives both the runtime request and proposal staging.
  // Follow-up messages (including queued ones) do not repeat the guide heading.
  const configuredMode = ctx.nextApprovalMode ?? ctx.approvalMode.value;
  // Author decisions are per proposal, never inherited from legacy preferences.
  const mode: AgentApprovalMode =
    contextSnapshot?.longWorkspace ||
    contextSnapshot?.shortWorkspace ||
    contextSnapshot?.scriptWorkspace
      ? "request-approval"
      : configuredMode;
  ctx.approvalModeByAttempt.set(attemptId, mode);
  ctx.nextApprovalMode = null;
  ctx.submitting.value = true;
  ctx.scheduleIdleTimeout({
    expectedEpoch: sendEpoch,
    expectedSessionId: sendSessionId,
    attemptId
  });
  let savedBeforeSending = !ctx.options.flushPersistence;
  try {
    if (ctx.options.flushPersistence) {
      await ctx.options.flushPersistence({ allowDeferred: true });
      savedBeforeSending = true;
      if (
        ctx.epoch !== sendEpoch ||
        ctx.sessionId.value !== sendSessionId ||
        ctx.pendingAttemptId.value !== attemptId
      ) {
        discardPendingAssistantMessage(ctx, pendingAssistantId);
        return;
      }
    }
    if (queued?.isCurrent && !queued.isCurrent())
      throw new Error(t("theAgentRequestCouldNotBeAccepted"));
    ctx.unconfirmedUserMessageId = undefined;
    const selectedModel = ctx.configuredModels.value.find(
      (model) => model.id === ctx.selectedModelId.value
    );
    const compaction = pendingContextCompaction(sendSessionId);
    const turn = {
      sessionId: sendSessionId,
      conversationRole: ctx.conversationRole.value,
      message: content,
      history: conversationRestore.history,
      writingHandoffHistory,
      ...(conversationRestore.checkpoint
        ? { checkpoint: conversationRestore.checkpoint }
        : {}),
      ...(compaction ? { compaction: { ...compaction } } : {}),
      replaceHistory: replaceConversationHistory,
      attachments: requestAttachments,
      model: {
        ...(ctx.selectedModelId.value
          ? { modelId: ctx.selectedModelId.value }
          : {}),
        ...(ctx.thinkingLevel.value === "off"
          ? {
              thinkingLevel: "off" as const,
              ...(selectedModel ? { temperature: ctx.temperature.value } : {})
            }
          : { thinkingLevel: ctx.thinkingLevel.value })
      }
    };
    const accepted = await submitConversationTurn(
      api,
      turn,
      requestChatTask
        ? { chatTask: requestChatTask }
        : {
            workspace: {
              writeApprovalMode: ctx.approvalModeByAttempt.get(attemptId),
              ...(proposalSettlements ? { proposalSettlements } : {}),
              ...workspaceWebSearchPromptFields(ctx.webSearchEnabled.value),
              ...(contextSnapshot
                ? {
                    workspaceContext: {
                      ...contextSnapshot,
                      ...pendingReferences(contextSnapshot)
                    }
                  }
                : {})
            }
          }
    );
    if (replaceConversationHistory && accepted.sessionId === sendSessionId) {
      ctx.sessionsRequiringHistoryReplacement.delete(sendSessionId);
    }
    if (compaction && accepted.sessionId === sendSessionId) {
      cancelContextCompaction(sendSessionId);
    }
    if (
      ctx.epoch !== sendEpoch ||
      ctx.sessionId.value !== sendSessionId ||
      ctx.pendingAttemptId.value !== attemptId
    ) {
      if (accepted.sessionId === sendSessionId) {
        void api.session
          .abort({
            sessionId: accepted.sessionId,
            runId: accepted.runId
          })
          .catch(() => undefined);
      }
      discardPendingAssistantMessage(ctx, pendingAssistantId);
      return;
    }
    if (accepted.sessionId !== sendSessionId) {
      const observedRunId = ctx.observedRunByAttempt.get(attemptId);
      if (observedRunId) {
        ctx.failProtocol(
          observedRunId,
          t("theAgentAcceptanceResponseReturnedTheWrongSessionId"),
          accepted.runtime
        );
      }
      ctx.pendingAttemptId.value = null;
      ctx.approvalModeByAttempt.delete(attemptId);
      ctx.submitting.value = false;
      ctx.clearIdleTimer();
      discardPendingAssistantMessage(ctx, pendingAssistantId);
      ctx.conversationError.value = t(
        "theAgentAcceptanceResponseReturnedTheWrongSessionId"
      );
      return;
    }
    const observedRunId = ctx.observedRunByAttempt.get(attemptId);
    if (observedRunId && observedRunId !== accepted.runId) {
      ctx.failProtocol(
        observedRunId,
        t("theAgentAcceptanceResponseHasADifferentRunId"),
        accepted.runtime
      );
      ctx.pendingAttemptId.value = null;
      ctx.observedRunByAttempt.delete(attemptId);
      ctx.approvalModeByAttempt.delete(attemptId);
      rememberBounded(ctx.finishedRunIds, accepted.runId);
      return;
    }
    if (!queued && requestAttachments.length) {
      ctx.followUps.acknowledgeAttachments(requestAttachments);
    }
    if (accepted.bookPlotFusionBook) {
      notifyBookPlotFusionPrefixWarning({
        book: accepted.bookPlotFusionBook,
        warning: accepted.bookPlotFusionWarning ?? null
      });
    }
    if (queued) queued.runId = accepted.runId;
    ctx.runtime.value = accepted.runtime;
    const acceptedApprovalMode = ctx.approvalModeByAttempt.get(attemptId);
    if (acceptedApprovalMode) {
      ctx.rememberRunApprovalMode(accepted.runId, acceptedApprovalMode);
    }
    ctx.pendingAttemptId.value = null;
    ctx.observedRunByAttempt.delete(attemptId);
    ctx.approvalModeByAttempt.delete(attemptId);
    ctx.submitting.value = false;
    claimPendingActivityPlaceholder(ctx, accepted.runId, accepted.runtime);
    if (!ctx.finishedRunIds.has(accepted.runId)) {
      ctx.activeRunId.value = accepted.runId;
      ctx.scheduleIdleTimeout({
        expectedEpoch: sendEpoch,
        expectedSessionId: sendSessionId,
        runId: accepted.runId
      });
    } else {
      ctx.clearIdleTimer();
    }
  } catch (error: unknown) {
    if (
      ctx.epoch !== sendEpoch ||
      ctx.sessionId.value !== sendSessionId ||
      ctx.pendingAttemptId.value !== attemptId
    ) {
      discardPendingAssistantMessage(ctx, pendingAssistantId);
      return;
    }
    if (queued) queued.failed = true;
    else if (
      !preparedRewrite &&
      !ctx.observedRunByAttempt.has(attemptId) &&
      !ctx.draft.value
    ) {
      // Saving the local user message is not a runtime acknowledgement. Reuse
      // that message on retry, but never overwrite text entered since dispatch.
      ctx.unconfirmedUserMessageId = userMessage.id;
      ctx.draft.value = submittedDraft;
      ctx.draftFusionScope.value = scope;
    }
    const failureHeadline = t(
      savedBeforeSending
        ? "theAgentRequestCouldNotBeAccepted"
        : "couldNotSaveBeforeSending"
    );
    // Main rejects with the concrete reason (e.g. a team member's unknown
    // model); the headline alone would hide it.
    const rejectionDetail =
      getErrorCode(error) === "ipc.agent_command_failed"
        ? getErrorDetail(error)
        : undefined;
    const messageText = rejectionDetail
      ? `${failureHeadline} ${rejectionDetail}`
      : formatError(error, failureHeadline);
    const observedRunId = ctx.observedRunByAttempt.get(attemptId);
    if (observedRunId) {
      ctx.markRunError(
        observedRunId,
        messageText,
        ctx.runtime.value ?? undefined
      );
      if (ctx.activeRunId.value === observedRunId) {
        ctx.activeRunId.value = null;
      }
    }
    ctx.pendingAttemptId.value = null;
    ctx.observedRunByAttempt.delete(attemptId);
    ctx.approvalModeByAttempt.delete(attemptId);
    ctx.submitting.value = false;
    ctx.clearIdleTimer();
    discardPendingAssistantMessage(ctx, pendingAssistantId);
    ctx.conversationError.value = messageText;
  }
}
