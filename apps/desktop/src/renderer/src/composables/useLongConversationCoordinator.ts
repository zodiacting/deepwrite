import { formatError } from "../i18n/errors";
import { createScopedTranslator } from "../i18n";
import { longMaterialReferences } from "../utils/longLibraryReferences";
import { createConversationHistorySelection } from "./conversationHistorySelection";
import {
  withoutMaterialBindings,
  withoutMaterialBodies
} from "../utils/library-attachments/sending";
import {
  ATTACHED_CONTEXT_MAX_ITEMS,
  type CatalogIndexSnapshot,
  type CatalogSnapshot,
  type LongAgentProfile,
  type LongConversationRole,
  type LongBookSummary,
  type LongFileId,
  type LongWorkspaceIndexSnapshot,
  type LongWorkspaceRuntimeContext,
  type ThinkingLevel,
  type UserPromptAttachment
} from "@maomaoxiezuo/contracts";
import { computed, nextTick, watch, type Ref } from "vue";
import type {
  AgentConversationController,
  AgentRunSettings
} from "./useAgentConversation";
import type { ConversationMessageRewriteRequest } from "../types/conversation";
import type {
  LongForeshadowingFocus,
  LongWorkspaceRendererApi,
  LongWorkspaceSelection
} from "../types/longWorkspace";
import type { WorkspaceDocument } from "../types/workspace";
import type { LibraryAttachmentBuildResult } from "../utils/libraryAttachments";
import {
  cloudSkillIdsForBook,
  loadMaomaoCloudSkillAttachments,
  mergeCloudSkillAttachments
} from "../utils/cloudSkillAttachments";
import {
  cloudSkillReferences,
  selectedCloudSkillIds
} from "../stores/cloudSkillSelection";
import { createConversationHistoryRewriteDispatcher } from "./agent-conversation/history-rewrite-dispatcher";

const t = createScopedTranslator("workspace.longConversationCoordinator");

type LongReadableAttachments = Pick<
  LibraryAttachmentBuildResult,
  "attachedSkills" | "attachedMaterials"
>;

interface LongConversationNotifications {
  info(message: string): void;
  warning(message: string): void;
  error(message: string): void;
}

export interface LongConversationFileContext {
  readonly bookId: string;
  readonly fileId: LongFileId;
}

interface LongMessageSendTarget {
  requestId: number;
  conversationRole: LongConversationRole;
  semanticSignature: string;
  bookId: string;
  selectionKey: string | null;
  preferredRole: LongWorkspaceSelection["preferredRole"] | null;
  activeRoot: LongWorkspaceRuntimeContext["activeRoot"];
  chapterCardId: string | null;
  fileId: LongFileId | null;
  agentId: LongAgentProfile["id"];
  conversationKey: string;
  conversation: AgentConversationController;
  sessionId: string;
  draft: string;
  selectedModelId: string;
  thinkingLevel: ThinkingLevel;
  webSearchEnabled: boolean;
  temperature: number;
  approvalMode: AgentRunSettings["approvalMode"];
  foreshadowingFocusSignature: string;
}

export interface LongConversationCoordinatorOptions {
  state: {
    activeBookId: Readonly<Ref<string | null>>;
    activeBookSummary: Readonly<Ref<LongBookSummary | null>>;
    workspaceIndex: Readonly<Ref<LongWorkspaceIndexSnapshot | null>>;
    selection: Readonly<Ref<LongWorkspaceSelection | null>>;
    fileContext: Readonly<Ref<LongConversationFileContext | null>>;
    activeRoot: Readonly<Ref<LongWorkspaceRuntimeContext["activeRoot"]>>;
    activeAgentProfile: Readonly<Ref<LongAgentProfile | null>>;
    activeRuntimeContext: Readonly<Ref<LongWorkspaceRuntimeContext | null>>;
    sendPreflightPending: Ref<boolean>;
    agentLoadError: Readonly<Ref<string | null>>;
  };
  runtime: {
    conversationKey(
      bookId: string,
      activeRoot: LongWorkspaceRuntimeContext["activeRoot"],
      chapterCardId?: string
    ): string;
    conversationForKey(key: string, scope: string): AgentConversationController;
    synchronizeSessionModelSelection(
      conversation: AgentConversationController
    ): void;
    restoreRunPreferences?(
      scope: string,
      conversation: AgentConversationController
    ): void;
    synchronizeRunPreferences(
      scope: string,
      conversation: AgentConversationController
    ): void;
  };
  workspace: {
    ensureAgentSettingsLoaded(): Promise<boolean>;
    saveActiveEditorChanges(): Promise<boolean>;
    refreshActiveWorkspace(bookId: string): Promise<boolean>;
    captureForeshadowingFocus(): LongForeshadowingFocus;
    api(): LongWorkspaceRendererApi | undefined;
  };
  catalog: {
    indexSnapshot: Readonly<Ref<CatalogIndexSnapshot | null>>;
    documentsForProfile(
      summary: LongBookSummary,
      profile: LongAgentProfile
    ): readonly WorkspaceDocument[];
    ensureDocumentsLoaded(
      documents: readonly WorkspaceDocument[]
    ): Promise<boolean>;
    hydratedSnapshot(): CatalogSnapshot | null;
    buildAttachments(
      summary: LongBookSummary,
      snapshot: CatalogSnapshot,
      profile: LongAgentProfile
    ): LibraryAttachmentBuildResult;
    filterReadableAttachments(
      attachments: LibraryAttachmentBuildResult,
      profile: LongAgentProfile
    ): LongReadableAttachments;
  };
  settings: {
    permissionMode(): AgentRunSettings["approvalMode"];
    updatePermissionMode(mode: AgentRunSettings["approvalMode"]): void;
  };
  commands: {
    stopGeneration(): Promise<void>;
  };
  showConversation(): void;
  notifications: LongConversationNotifications;
}

function activeFileId(
  bookId: string | null,
  selection: LongWorkspaceSelection | null,
  fileContext: LongConversationFileContext | null
): LongFileId | null {
  if (
    !bookId ||
    fileContext?.bookId !== bookId ||
    !selection?.files.some(({ file }) => file.id === fileContext.fileId)
  ) {
    return null;
  }
  return fileContext.fileId;
}

function semanticSelectionSignature(input: {
  bookId: string | null;
  selection: LongWorkspaceSelection | null;
  fileId: LongFileId | null;
  activeRoot: LongWorkspaceRuntimeContext["activeRoot"];
  agentId: LongAgentProfile["id"] | null;
  conversationKey: string | null;
}): string {
  const { selection } = input;
  return [
    input.bookId ?? "",
    selection?.key ?? "",
    input.activeRoot,
    selection?.preferredRole ?? "",
    selection?.preferredFileId ?? "",
    selection?.chapterCardId ?? "",
    selection?.worldbuildingItemId ?? "",
    selection?.characterId ?? "",
    selection?.plotPointId ?? "",
    input.fileId ?? "",
    input.agentId ?? "",
    input.conversationKey ?? ""
  ].join("\u0000");
}

/** Owns the active long-form conversation commands and send preflight. */
export function useLongConversationCoordinator(
  options: LongConversationCoordinatorOptions
) {
  const activeConversationKey = computed<string | null>(() => {
    const summary = options.state.activeBookSummary.value;
    const profile = options.state.activeAgentProfile.value;
    if (!summary || !profile) return null;
    void profile;
    return options.runtime.conversationKey(
      summary.id,
      options.state.activeRoot.value,
      options.state.selection.value?.chapterCardId
    );
  });
  const activeConversationScope = computed<string | null>(() => {
    const bookId = options.state.activeBookSummary.value?.id;
    return bookId ? `long:${bookId}` : null;
  });
  const activeConversation = computed<AgentConversationController | null>(
    () => {
      const key = activeConversationKey.value;
      const scope = activeConversationScope.value;
      return key && scope
        ? options.runtime.conversationForKey(key, scope)
        : null;
    }
  );
  const activeConversationRole = computed(
    () => activeConversation.value?.conversationRole?.value ?? "auto"
  );
  const activeRoleScope = computed(() => {
    const bookId = options.state.activeBookSummary.value?.id;
    return bookId ? `long:${bookId}:${activeConversationRole.value}` : null;
  });
  const resendLongMessage = createConversationHistoryRewriteDispatcher({
    conversation: () => activeConversation.value,
    dispatch: (request) => sendLongMessage([], undefined, request)
  });
  const availableSkillReferences = computed(() => {
    const conversation = activeConversation.value;
    return cloudSkillReferences(
      cloudSkillIdsForBook(
        options.state.activeBookSummary.value?.linkedSkillIdsByKind,
        conversation ? selectedCloudSkillIds(conversation.sessionId.value) : [],
        options.state.activeAgentProfile.value?.readAccess.skillKinds ?? []
      )
    );
  });
  const availableMaterialReferences = computed(() =>
    longMaterialReferences(
      options.catalog.indexSnapshot.value,
      options.state.activeBookSummary.value,
      options.state.activeAgentProfile.value
    )
  );
  const activeSemanticSignature = computed(() => {
    const summary = options.state.activeBookSummary.value;
    const profile = options.state.activeAgentProfile.value;
    const selection = options.state.selection.value;
    return semanticSelectionSignature({
      bookId: summary?.id ?? null,
      selection,
      fileId: activeFileId(
        summary?.id ?? null,
        selection,
        options.state.fileContext.value
      ),
      activeRoot: options.state.activeRoot.value,
      agentId: profile?.id ?? null,
      conversationKey: activeConversationKey.value
    });
  });

  let disposed = false;
  let sendRequestId = 0;
  let activeSend: Promise<void> | null = null;
  let activeSendConversation: AgentConversationController | null = null;

  function invalidateSendTarget(): void {
    sendRequestId += 1;
  }

  const stopSemanticInvalidation = watch(
    activeSemanticSignature,
    invalidateSendTarget,
    {
      flush: "sync"
    }
  );
  const stopConversationError = watch(
    () => activeConversation.value?.conversationError.value ?? null,
    (message) => {
      if (!disposed && message) options.notifications.error(message);
    }
  );

  const stopRoleScopeSync = watch(
    [activeConversation, activeConversationRole],
    ([conversation]) => {
      const key = activeConversationKey.value;
      const scope = activeRoleScope.value;
      if (conversation && key && scope)
        options.runtime.conversationForKey(key, scope);
    },
    { immediate: true, flush: "sync" }
  );

  async function openRoleConversation(
    role: Exclude<LongConversationRole, "auto">
  ): Promise<void> {
    const conversation = activeConversation.value;
    if (!conversation || disposed || preflightBlocks(t("switchConversation")))
      return;
    if (conversation.conversationRole.value === role) return;
    if (conversation.isBusy.value) {
      options.notifications.warning(
        t("stopTheCurrentResponseBeforeSwitchingConversations")
      );
      return;
    }
    synchronizeActiveRunPreferences(conversation);
    const existing = conversation.history.value.find(
      (item) => item.conversationRole === role
    );
    if (existing) await selectConversation(existing.sessionId);
    else newConversation(role);
    options.showConversation();
  }

  function openDraftingConversation(): Promise<void> {
    return openRoleConversation("drafting");
  }

  const stopWebSearchSync = watch(
    () => activeConversation.value?.webSearchEnabled.value ?? false,
    () => {
      if (disposed) return;
      const conversation = activeConversation.value;
      if (!conversation) return;
      invalidateSendTarget();
      synchronizeActiveRunPreferences(conversation);
    },
    { flush: "sync" }
  );

  // Queued follow-ups leave through the ordinary send path of the conversation
  // on screen; one in the background waits until it is shown again.
  const stopFollowUpDispatch = watch(
    activeConversation,
    (conversation, previous) => {
      if (previous && previous !== conversation)
        previous.followUps.setDispatcher(null);
      conversation?.followUps.setDispatcher((attachments) =>
        sendLongMessage(attachments)
      );
    },
    { immediate: true, flush: "sync" }
  );

  function currentSemanticSignature(): string {
    return activeSemanticSignature.value;
  }

  function currentForeshadowingFocusSignature(): string {
    if (
      options.state.activeRoot.value !== "plot_design" ||
      options.state.selection.value?.key !== "plot-design:foreshadowing"
    ) {
      return "";
    }
    const focus = options.workspace.captureForeshadowingFocus();
    return `${focus.threadId ?? ""}\u0000${focus.beatId ?? ""}`;
  }

  function captureSendTarget(): LongMessageSendTarget | null {
    const bookId = options.state.activeBookId.value;
    const summary = options.state.activeBookSummary.value;
    const profile = options.state.activeAgentProfile.value;
    const conversation = activeConversation.value;
    const conversationKey = activeConversationKey.value;
    const runtimeContext = options.state.activeRuntimeContext.value;
    const selection = options.state.selection.value;
    const fileId = activeFileId(
      bookId,
      selection,
      options.state.fileContext.value
    );
    if (
      !bookId ||
      summary?.id !== bookId ||
      !profile ||
      !conversation ||
      !conversationKey ||
      !runtimeContext ||
      runtimeContext.bookId !== bookId ||
      runtimeContext.activeRoot !== options.state.activeRoot.value ||
      runtimeContext.activeAgentId !== profile.id ||
      (runtimeContext.activeChapterCardId ?? null) !==
        (selection?.chapterCardId ?? null) ||
      (runtimeContext.activeFileId ?? null) !== fileId
    ) {
      return null;
    }
    return {
      requestId: ++sendRequestId,
      conversationRole: activeConversationRole.value,
      semanticSignature: currentSemanticSignature(),
      bookId,
      selectionKey: selection?.key ?? null,
      preferredRole: selection?.preferredRole ?? null,
      activeRoot: runtimeContext.activeRoot,
      chapterCardId: runtimeContext.activeChapterCardId ?? null,
      fileId,
      agentId: profile.id,
      conversationKey,
      conversation,
      sessionId: conversation.sessionId.value,
      draft: conversation.draft.value,
      selectedModelId: conversation.selectedModelId.value,
      thinkingLevel: conversation.thinkingLevel.value,
      webSearchEnabled: conversation.webSearchEnabled.value,
      temperature: conversation.temperature.value,
      approvalMode: options.settings.permissionMode(),
      foreshadowingFocusSignature: currentForeshadowingFocusSignature()
    };
  }

  function sendTargetIsCurrent(
    target: LongMessageSendTarget,
    matchOptions: { includeDraft?: boolean } = {}
  ): boolean {
    if (
      disposed ||
      target.requestId !== sendRequestId ||
      currentSemanticSignature() !== target.semanticSignature
    ) {
      return false;
    }
    const selection = options.state.selection.value;
    return (
      options.state.activeBookId.value === target.bookId &&
      options.state.activeBookSummary.value?.id === target.bookId &&
      activeConversationKey.value === target.conversationKey &&
      activeConversation.value === target.conversation &&
      activeConversationRole.value === target.conversationRole &&
      (selection?.key ?? null) === target.selectionKey &&
      (selection?.preferredRole ?? null) === target.preferredRole &&
      options.state.activeRoot.value === target.activeRoot &&
      (selection?.chapterCardId ?? null) === target.chapterCardId &&
      activeFileId(
        target.bookId,
        selection,
        options.state.fileContext.value
      ) === target.fileId &&
      options.state.activeAgentProfile.value?.id === target.agentId &&
      target.conversation.sessionId.value === target.sessionId &&
      target.conversation.selectedModelId.value === target.selectedModelId &&
      target.conversation.thinkingLevel.value === target.thinkingLevel &&
      target.conversation.webSearchEnabled.value === target.webSearchEnabled &&
      target.conversation.temperature.value === target.temperature &&
      options.settings.permissionMode() === target.approvalMode &&
      currentForeshadowingFocusSignature() ===
        target.foreshadowingFocusSignature &&
      (matchOptions.includeDraft === false ||
        target.conversation.followUps.dispatching.value ||
        target.conversation.draft.value === target.draft)
    );
  }

  function confirmSendTarget(target: LongMessageSendTarget): boolean {
    if (sendTargetIsCurrent(target)) return true;
    if (!disposed) {
      options.notifications.info(
        t("theNovelContextConversationModelSettingsOrInputChanged")
      );
    }
    return false;
  }

  function preflightBlocks(action: string): boolean {
    if (!activeSend && !options.state.sendPreflightPending.value) return false;
    options.notifications.info(
      t("savingAndPreparingToSendWaitBeforeYou", { action: action })
    );
    return true;
  }

  function updateDraft(value: string): void {
    if (disposed) return;
    invalidateSendTarget();
    const conversation = activeConversation.value;
    if (conversation) conversation.draft.value = value;
  }

  function newConversation(
    role: LongConversationRole = "planning",
    purpose?: "incubator"
  ): void {
    if (disposed || preflightBlocks(t("newConversation"))) {
      return;
    }
    const conversation = activeConversation.value;
    if (!conversation) return;
    if (conversation.isBusy.value) {
      options.notifications.warning(
        t("stopTheCurrentNovelResponseBeforeStartingANew")
      );
      return;
    }
    invalidateSendTarget();
    if (purpose === "incubator") conversation.newConversation(purpose);
    else conversation.newConversation();
    conversation.conversationRole.value = role;
    options.runtime.conversationForKey(
      activeConversationKey.value!,
      `long:${options.state.activeBookSummary.value!.id}:${role}`
    );
    options.showConversation();
  }

  const selectConversation = createConversationHistorySelection({
    prepare() {
      if (disposed || preflightBlocks(t("switchConversation"))) return false;
      invalidateSendTarget();
      return true;
    },
    current: () => activeConversation.value,
    warning: (message) => options.notifications.warning(message),
    busyMessage: t("stopTheCurrentResponseBeforeSwitchingConversations"),
    unavailableMessage: t("thisNovelConversationIsNoLongerAvailable"),
    selected(conversation) {
      const scope = activeRoleScope.value;
      if (scope) options.runtime.restoreRunPreferences?.(scope, conversation);
    }
  });

  /** Never mix a transferred idea with another thread's history, draft or approvals. */
  function prepareFusionDraft(bookId: string, prompt: string): boolean {
    const current = activeConversation.value;
    const matches = () =>
      !disposed &&
      options.state.activeBookId.value === bookId &&
      options.state.activeBookSummary.value?.id === bookId &&
      options.state.workspaceIndex.value?.bookId === bookId &&
      activeConversation.value === current;
    if (
      !current ||
      !matches() ||
      current.isBusy.value ||
      current.draft.value ||
      current.hasPendingEditReview.value ||
      preflightBlocks(t("switchConversation"))
    )
      return false;
    const previousSession = current.sessionId.value;
    newConversation("planning", "incubator");
    if (
      !matches() ||
      current.sessionId.value === previousSession ||
      current.conversationRole.value !== "planning" ||
      current.draft.value ||
      current.isBusy.value
    )
      return false;
    updateDraft(prompt);
    return true;
  }

  /** Guide actions use the intended existing role without changing model preferences. */
  async function dispatchWorkflowPrompt(payload: {
    prompt: string;
    role?: Exclude<LongConversationRole, "auto">;
    sendImmediately: boolean;
  }): Promise<void> {
    const current = activeConversation.value;
    const bookId = options.state.activeBookId.value;
    if (
      !current ||
      !bookId ||
      disposed ||
      current.isBusy.value ||
      preflightBlocks(t("switchConversation"))
    )
      return;
    const role = payload.role ?? activeConversationRole.value;
    const version = options.state.workspaceIndex.value?.updatedAt;
    const preferences = {
      selectedModelId: current.selectedModelId.value,
      thinkingLevel: current.thinkingLevel.value,
      temperature: current.temperature.value,
      approvalMode: current.approvalMode.value,
      webSearchEnabled: current.webSearchEnabled.value
    };
    if (role !== "auto" && activeConversationRole.value !== role) {
      const existing = current.history.value.find(
        (item) => item.conversationRole === role
      );
      if (existing) {
        await selectConversation(existing.sessionId);
        if (current.sessionId.value !== existing.sessionId) return;
      } else newConversation(role);
      await nextTick();
    }
    if (
      disposed ||
      options.state.activeBookId.value !== bookId ||
      activeConversation.value !== current ||
      activeConversationRole.value !== role
    )
      return;
    if (version !== options.state.workspaceIndex.value?.updatedAt) {
      options.notifications.info(t("workflowSourceChanged"));
      return;
    }
    const target = activeConversation.value!;
    // A restored role can have its own unsent text. Never merge or send it.
    if (target.draft.value.trim()) {
      options.notifications.info(t("workflowDraftOccupied"));
      return;
    }
    target.selectedModelId.value = preferences.selectedModelId;
    target.thinkingLevel.value = preferences.thinkingLevel;
    target.temperature.value = preferences.temperature;
    target.approvalMode.value = preferences.approvalMode;
    target.webSearchEnabled.value = preferences.webSearchEnabled;
    updateDraft(payload.prompt);
    if (payload.sendImmediately)
      await sendLongMessage([], undefined, undefined, true);
  }

  function useSuggestion(value: string): void {
    if (disposed) return;
    invalidateSendTarget();
    activeConversation.value?.useSuggestion(value);
  }

  function sendLongMessage(
    request: UserPromptAttachment[] | ConversationMessageRewriteRequest = [],
    rewriteCompletion?: (started: boolean) => void,
    rewriteRequest?: ConversationMessageRewriteRequest,
    fromGuide = false
  ): Promise<void> {
    if (!Array.isArray(request)) {
      const rewrite = resendLongMessage(request);
      void rewrite.then(
        (started) => rewriteCompletion?.(started),
        () => rewriteCompletion?.(false)
      );
      return rewrite.then(() => undefined);
    }
    const promptAttachments = request;
    if (disposed) return Promise.resolve();
    if (activeSend || options.state.sendPreflightPending.value) {
      options.notifications.info(
        t("thePreviousNovelMessageIsStillBeingPreparedPlease")
      );
      return Promise.resolve();
    }
    const target = captureSendTarget();
    if (!target) {
      options.notifications.warning(
        t("theNovelWorkspaceContextIsNotReadyPleaseTry")
      );
      return Promise.resolve();
    }
    if (!target.selectedModelId) {
      options.notifications.warning(t("workflowModelRequired"));
      return Promise.resolve();
    }
    if (rewriteRequest && !target.conversation.canRewriteHistory.value) {
      options.notifications.info(
        t("waitForTheCurrentResponseApprovalsAndNovelEdits")
      );
      return Promise.resolve();
    }
    // A prepared guide draft can be sent later, after the runtime reconnects.
    const guided =
      fromGuide ||
      /^(?:【长篇向导 · |\[Novel guide · )/u.test(target.draft.trimStart());
    const version = options.state.workspaceIndex.value?.updatedAt;
    options.state.sendPreflightPending.value = true;
    const operation = (async () => {
      try {
        await nextTick();
        if (!confirmSendTarget(target)) return;

        const settingsLoaded =
          await options.workspace.ensureAgentSettingsLoaded();
        if (!confirmSendTarget(target)) return;
        if (!settingsLoaded) {
          options.notifications.warning(
            options.state.agentLoadError.value ??
              t("novelAgentSettingsHaveNotLoadedPleaseTryAgain")
          );
          return;
        }

        const saved = await options.workspace.saveActiveEditorChanges();
        if (!confirmSendTarget(target)) return;
        if (!saved) return;

        const refreshed = await options.workspace.refreshActiveWorkspace(
          target.bookId
        );
        if (!confirmSendTarget(target)) return;
        if (!refreshed) return;

        if (
          guided &&
          /^(?:【长篇向导 · 整章写作】|\[Novel guide · Full chapter\])/u.test(
            target.draft.trimStart()
          )
        ) {
          const chapter = target.draft
            .trimStart()
            .split("\n", 2)[1]
            ?.match(/\((chapter_[^)]+)\)$/u)?.[1];
          const { guideCardStatus } = await import("../utils/longWritingGuide");
          const index = options.state.workspaceIndex.value;
          const ready =
            chapter &&
            index?.bookId === target.bookId &&
            (await guideCardStatus(options.workspace.api(), index, chapter)) ===
              "ready";
          if (!confirmSendTarget(target)) return;
          if (!ready) {
            options.notifications.warning(t("workflowCardRequired"));
            return;
          }
        }

        const baseRuntimeContext = options.state.activeRuntimeContext.value;
        if (
          !baseRuntimeContext ||
          baseRuntimeContext.bookId !== target.bookId ||
          baseRuntimeContext.activeRoot !== target.activeRoot ||
          baseRuntimeContext.activeAgentId !== target.agentId ||
          (baseRuntimeContext.activeChapterCardId ?? null) !==
            target.chapterCardId ||
          (baseRuntimeContext.activeFileId ?? null) !== target.fileId
        ) {
          options.notifications.info(
            t("theNovelContextChangedSendingWasCanceled")
          );
          return;
        }

        let runtimeContext = baseRuntimeContext;
        if (target.activeRoot === "worldbuilding" && target.fileId) {
          const { buildLongWorldbuildingFocusSnapshot } =
            await import("../utils/longWorldbuildingAgentContext");
          if (!confirmSendTarget(target)) return;
          const worldbuildingFocus = buildLongWorldbuildingFocusSnapshot({
            selection: options.state.selection.value,
            activeFileId: target.fileId
          });
          if (worldbuildingFocus) {
            runtimeContext = { ...runtimeContext, worldbuildingFocus };
          }
        }

        if (target.activeRoot === "character_design" && target.fileId) {
          const { buildLongCharacterFocusSnapshot } =
            await import("../utils/longCharacterAgentContext");
          if (!confirmSendTarget(target)) return;
          const characterFocus = buildLongCharacterFocusSnapshot({
            selection: options.state.selection.value,
            activeFileId: target.fileId,
            characterOverviewFile:
              options.state.workspaceIndex.value?.characterOverview ?? null
          });
          if (characterFocus) {
            runtimeContext = { ...runtimeContext, characterFocus };
          }
        }

        if (target.activeRoot === "plot_design") {
          const { buildLongPlotFocusSnapshot } =
            await import("../utils/longPlotAgentContext");
          if (!confirmSendTarget(target)) return;
          const plotFocus = buildLongPlotFocusSnapshot({
            selection: options.state.selection.value,
            navigation: baseRuntimeContext.navigation,
            activeFileId: target.fileId,
            foreshadowing:
              options.state.workspaceIndex.value?.plot.foreshadowing ?? [],
            foreshadowingFocus: options.workspace.captureForeshadowingFocus()
          });
          if (plotFocus) {
            runtimeContext = { ...baseRuntimeContext, plotFocus };
          }
        }

        const api = options.workspace.api();
        if (api) {
          try {
            const agentsMd = await api.readAgentsMd({ bookId: target.bookId });
            if (!confirmSendTarget(target)) return;
            const content = agentsMd.content.trim();
            if (content) {
              runtimeContext = { ...runtimeContext, agentsMd: content };
            }
            if (agentsMd.truncated) {
              options.notifications.warning(
                t("theNovelContextIsTooLongOnlyATruncated")
              );
            }
          } catch (error: unknown) {
            if (!confirmSendTarget(target)) return;
            options.notifications.warning(
              error instanceof Error
                ? t("novelContextWasNotIncluded", { message: error.message })
                : t("novelContextWasNotIncludedTheMessageWillStill")
            );
          }
        }

        const summary = options.state.activeBookSummary.value;
        const profile = options.state.activeAgentProfile.value;
        if (!summary || summary.id !== target.bookId || !profile) {
          options.notifications.info(
            t("theNovelResourceContextChangedSendingWasCanceled")
          );
          return;
        }
        const documentsLoaded = await options.catalog.ensureDocumentsLoaded(
          withoutMaterialBodies(
            options.catalog.documentsForProfile(summary, profile)
          )
        );
        if (!confirmSendTarget(target)) return;
        if (!documentsLoaded) return;

        const contextSnapshot = options.catalog.hydratedSnapshot();
        const attachmentResult = contextSnapshot
          ? options.catalog.buildAttachments(
              withoutMaterialBindings(summary),
              contextSnapshot,
              profile
            )
          : null;
        const readableAttachments = attachmentResult
          ? options.catalog.filterReadableAttachments(attachmentResult, profile)
          : { attachedSkills: [], attachedMaterials: [] };
        if (
          attachmentResult &&
          !attachmentResult.complete &&
          attachmentResult.diagnostics.length
        ) {
          const first = attachmentResult.diagnostics[0]!;
          options.notifications.warning(
            attachmentResult.diagnostics.length === 1
              ? first.message
              : t("additionalNovelResourceNotices", {
                  message: first.message,
                  value: attachmentResult.diagnostics.length - 1
                })
          );
        }
        if (!confirmSendTarget(target)) return;

        const cloudSkills = await loadMaomaoCloudSkillAttachments(
          (message) => options.notifications.warning(message),
          cloudSkillIdsForBook(
            summary.linkedSkillIdsByKind,
            selectedCloudSkillIds(target.sessionId),
            profile.readAccess.skillKinds
          )
        );
        if (!confirmSendTarget(target)) return;
        const runtimeAttachments = {
          attachedSkills: mergeCloudSkillAttachments(
            readableAttachments.attachedSkills,
            cloudSkills,
            (message) => options.notifications.warning(message)
          ).slice(0, ATTACHED_CONTEXT_MAX_ITEMS),
          attachedMaterials: readableAttachments.attachedMaterials
        };

        if (
          guided &&
          version !== options.state.workspaceIndex.value?.updatedAt
        ) {
          options.notifications.info(t("workflowSourceChanged"));
          return;
        }
        target.conversation.selectApprovalMode(target.approvalMode);
        if (rewriteRequest) {
          const rewriteStarted = await target.conversation.resendLongMessage(
            rewriteRequest,
            runtimeContext,
            runtimeAttachments
          );
          if (!rewriteStarted) return;
        } else {
          if (guided)
            target.conversation.overrideNextApprovalMode("request-approval");
          try {
            await target.conversation.sendLongMessage(
              runtimeContext,
              runtimeAttachments,
              promptAttachments
            );
          } finally {
            if (guided) target.conversation.overrideNextApprovalMode(null);
          }
        }
        sendTargetIsCurrent(target, { includeDraft: false });
      } catch (error: unknown) {
        if (!sendTargetIsCurrent(target, { includeDraft: false })) return;
        options.notifications.error(
          formatError(error, t("failedToSendTheNovelMessagePleaseTryAgain"))
        );
      }
    })().finally(() => {
      if (activeSend === operation) {
        activeSend = null;
        activeSendConversation = null;
        options.state.sendPreflightPending.value = false;
      }
    });
    activeSend = operation;
    activeSendConversation = target.conversation;
    return operation;
  }

  function synchronizeActiveRunPreferences(
    conversation: AgentConversationController
  ): void {
    const scope = activeRoleScope.value;
    if (scope) options.runtime.synchronizeRunPreferences(scope, conversation);
  }

  function modelPreferenceBlocked(): boolean {
    return preflightBlocks(t("changeModelSettings"));
  }

  function selectModel(modelId: string): void {
    if (disposed || modelPreferenceBlocked()) return;
    const conversation = activeConversation.value;
    if (!conversation) return;
    invalidateSendTarget();
    conversation.selectModel(modelId);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectThinking(level: ThinkingLevel): void {
    if (disposed || modelPreferenceBlocked()) return;
    const conversation = activeConversation.value;
    if (!conversation) return;
    invalidateSendTarget();
    conversation.selectThinkingLevel(level);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectWebSearch(enabled: boolean): void {
    if (disposed || modelPreferenceBlocked()) return;
    const conversation = activeConversation.value;
    if (!conversation) return;
    invalidateSendTarget();
    conversation.selectWebSearchEnabled(enabled);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectTemperature(value: number): void {
    if (disposed || modelPreferenceBlocked()) return;
    const conversation = activeConversation.value;
    if (!conversation) return;
    invalidateSendTarget();
    conversation.selectTemperature(value);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectApprovalMode(mode: AgentRunSettings["approvalMode"]): void {
    if (disposed || modelPreferenceBlocked()) return;
    const conversation = activeConversation.value;
    if (!conversation) return;
    invalidateSendTarget();
    options.settings.updatePermissionMode(mode);
    conversation.selectApprovalMode(mode);
    synchronizeActiveRunPreferences(conversation);
  }

  async function stopGeneration(): Promise<void> {
    if (disposed) return;
    await options.commands.stopGeneration();
  }

  async function drain(): Promise<void> {
    const pending = activeSend;
    if (pending) await pending;
  }

  async function dispose(): Promise<void> {
    if (disposed) return;
    const pending = activeSend;
    const conversation = activeSendConversation;
    disposed = true;
    invalidateSendTarget();
    stopSemanticInvalidation();
    stopConversationError();
    stopWebSearchSync();
    stopRoleScopeSync();
    stopFollowUpDispatch();
    activeConversation.value?.followUps.setDispatcher(null);
    if (pending && conversation?.isBusy.value) {
      try {
        await conversation.stopGeneration();
      } catch {
        // Disposal is best-effort; the pending send is still drained below.
      }
    }
    await drain();
    options.state.sendPreflightPending.value = false;
  }

  return {
    activeConversation,
    activeConversationKey,
    activeConversationRole,
    openRoleConversation,
    openDraftingConversation,
    prepareFusionDraft,
    dispatchWorkflowPrompt,
    availableMaterialReferences,
    availableSkillReferences,
    dispose,
    drain,
    newConversation,
    selectApprovalMode,
    selectConversation,
    selectModel,
    selectTemperature,
    selectThinking,
    selectWebSearch,
    resendLongMessage,
    sendLongMessage,
    sendPreflightPending: options.state.sendPreflightPending,
    stopGeneration,
    updateDraft,
    useSuggestion
  };
}

export type LongConversationCoordinator = ReturnType<
  typeof useLongConversationCoordinator
>;
