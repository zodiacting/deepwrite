import { appendAdaptationPrompt } from "../utils/appendAdaptationPrompt";
import { builtinAgentLabel } from "../i18n/builtinLabels";
import { formatError } from "../i18n/errors";
import { createScopedTranslator } from "../i18n";
import { creationMaterialReferences } from "../utils/shortLibraryReferences";
import { createConversationHistorySelection } from "./conversationHistorySelection";
import { withoutMaterialBindings } from "../utils/library-attachments/sending";
import {
  ATTACHED_CONTEXT_MAX_ITEMS,
  resolveScriptWorkspaceAgentIdForStage,
  resolveShortWorkspaceAgentIdForStage,
  type Book,
  type CatalogIndexSnapshot,
  type CatalogSnapshot,
  type GeneralPermissionMode,
  type LibraryAgentDomain,
  type LibraryAgentSettings,
  type LongConversationRole,
  type ThinkingLevel,
  type UserPromptAttachment,
  type WorkspaceAgentId,
  type WorkspaceAgentSettings
} from "@maomaoxiezuo/contracts";
import { computed, ref, watch, type ComputedRef, type Ref } from "vue";
import type {
  AgentConversationController,
  AgentRunSettings
} from "./useAgentConversation";
import type {
  ComposerReferenceOption,
  ConversationMessageRewriteRequest,
  EditorTextReference
} from "../types/conversation";
import type { WorkspaceDocument } from "../types/workspace";
import {
  agentConversationKeyForDocument,
  agentRunScopeForDocument
} from "../utils/agentRunPreferences";
import { buildLibraryAgentWorkspaceContext } from "../utils/libraryAgentContext";
import { buildLibraryAgentSkillAttachments } from "../utils/libraryAgentSkillAttachments";
import { buildLibraryAttachments } from "../utils/libraryAttachments";
import {
  cloudSkillIdsForBook,
  loadMaomaoCloudSkillAttachments,
  mergeCloudSkillAttachments
} from "../utils/cloudSkillAttachments";
import {
  cloudSkillReferences,
  selectedCloudSkillIds
} from "../stores/cloudSkillSelection";
import { scopeBookLibrariesToReadAccess } from "../utils/shortWorkspaceLibraryScope";
import { createConversationHistoryRewriteDispatcher } from "./agent-conversation/history-rewrite-dispatcher";
import { roleConversationKey } from "../utils/bookConversationKey";

const t = createScopedTranslator("workspace");

function composerStageLabel(
  descriptor: ShortConversationDocumentDescriptor
): string {
  if (descriptor.stageId === "character_design")
    return t("catalogWorkspace.characterConcepts");
  if (descriptor.stageId === "draft") return t("catalogWorkspace.manuscript");
  if (descriptor.stageId) return t("catalogWorkspace.plot");
  if (descriptor.domain === "skill") return t("catalogWorkspace.skillLibrary");
  if (descriptor.domain === "material")
    return t("catalogWorkspace.materialLibrary");
  return t("shortConversationCoordinator.noStageSelected");
}

interface ShortConversationNotifications {
  info(message: string): void;
  warning(message: string): void;
  error(message: string): void;
}

interface ShortConversationQueuedEdit {
  conversation: AgentConversationController;
  sessionId: string;
}

interface ShortConversationDocumentDescriptor {
  id: string;
  domain: WorkspaceDocument["domain"];
  title: string;
  pathRoot: string;
  workspaceTitle?: string;
  workspaceType?: WorkspaceDocument["workspaceType"];
  workspaceId?: string;
  stageId?: string;
  shortAgentId?: WorkspaceAgentId;
  libraryId?: string;
  catalogEntryId?: string;
}

interface ShortConversationSendTarget {
  requestId: number;
  contextRevision: number;
  conversation: AgentConversationController;
  conversationKey: string;
  sessionId: string;
  selectedResourceId: string;
  activeCreationResourceId: string;
  documentId: string;
  workspaceId?: string;
  stageId?: string;
  draft: string;
}

export interface ShortConversationCoordinatorOptions {
  runtime: {
    conversationForKey(
      key: string,
      scope?: string
    ): AgentConversationController;
    synchronizeSessionModelSelection(source: AgentConversationController): void;
    synchronizeRunPreferences(
      scope: string,
      source: AgentConversationController
    ): void;
    restoreRunPreferences?(
      scope: string,
      source: AgentConversationController
    ): void;
  };
  resource: {
    selectedResourceId: Ref<string>;
    activeCreationResourceId: Ref<string>;
    activeAgentDocument: Readonly<Ref<WorkspaceDocument>>;
    activePromptDocument: Readonly<Ref<WorkspaceDocument>>;
    liveWorkspaceDocuments: Readonly<Ref<WorkspaceDocument[]>>;
    pendingEditorReferences: Ref<EditorTextReference[]>;
    leftCollapsed: Readonly<Ref<boolean>>;
    rightCollapsed: Readonly<Ref<boolean>>;
    clearEditorSelectionReferences(): void;
    contextDocuments(): WorkspaceDocument[];
    ensureDocumentsLoaded(
      documents: readonly WorkspaceDocument[]
    ): Promise<boolean>;
    hydratedCatalogSnapshot(): CatalogSnapshot | null;
  };
  catalog: {
    snapshot: Readonly<Ref<CatalogIndexSnapshot | null>>;
    findBook(workspaceId: string): Book | undefined;
  };
  profiles: {
    workspaceAgents: Readonly<Ref<WorkspaceAgentSettings[]>>;
    libraryAgents: Readonly<Ref<LibraryAgentSettings>>;
  };
  edits: {
    acceptingDocumentIds: Readonly<Ref<Set<string>>>;
    acceptingWorkspaceIds: Readonly<Ref<Set<string>>>;
    hasQueued(): boolean;
    schedule(predicate: (queued: ShortConversationQueuedEdit) => boolean): void;
    resumeRecovered(
      conversations: readonly AgentConversationController[]
    ): void;
  };
  settings: {
    permissionMode(): GeneralPermissionMode;
    updatePermissionMode(mode: GeneralPermissionMode): void;
  };
  runtimeAvailable(): boolean;
  showConversation(): void;
  notifications: ShortConversationNotifications;
}

function descriptorFor(
  document: WorkspaceDocument
): ShortConversationDocumentDescriptor {
  return {
    id: document.id,
    domain: document.domain,
    title: document.title,
    pathRoot: document.path[0] ?? "",
    ...(document.workspaceTitle
      ? { workspaceTitle: document.workspaceTitle }
      : {}),
    ...(document.workspaceType
      ? { workspaceType: document.workspaceType }
      : {}),
    ...(document.workspaceId ? { workspaceId: document.workspaceId } : {}),
    ...(document.stageId ? { stageId: document.stageId } : {}),
    ...(document.shortAgentId ? { shortAgentId: document.shortAgentId } : {}),
    ...(document.libraryId ? { libraryId: document.libraryId } : {}),
    ...(document.catalogEntryId
      ? { catalogEntryId: document.catalogEntryId }
      : {})
  };
}

function descriptorSignature(
  descriptor: ShortConversationDocumentDescriptor
): string {
  return [
    descriptor.id,
    descriptor.domain,
    descriptor.title,
    descriptor.pathRoot,
    descriptor.workspaceTitle ?? "",
    descriptor.workspaceType ?? "",
    descriptor.workspaceId ?? "",
    descriptor.stageId ?? "",
    descriptor.shortAgentId ?? "",
    descriptor.libraryId ?? "",
    descriptor.catalogEntryId ?? ""
  ].join("\u0000");
}

function stableDocumentDescriptor(
  source: Readonly<Ref<WorkspaceDocument>>
): ComputedRef<ShortConversationDocumentDescriptor> {
  let previous: ShortConversationDocumentDescriptor | undefined;
  let previousSignature = "";
  return computed(() => {
    const next = descriptorFor(source.value);
    const signature = descriptorSignature(next);
    if (previous && signature === previousSignature) return previous;
    previous = next;
    previousSignature = signature;
    return next;
  });
}

function catalogDocumentId(
  domain: "material" | "skill",
  libraryId: string,
  entryId: string
): string {
  return ["catalog", `${domain}-entry`, libraryId, entryId]
    .map((part) => encodeURIComponent(part))
    .join(":");
}

function libraryEntryReferences(
  snapshot: CatalogIndexSnapshot | null,
  descriptor: ShortConversationDocumentDescriptor,
  domain: LibraryAgentDomain | undefined
): ComposerReferenceOption[] {
  if (!snapshot || !domain || !descriptor.libraryId) return [];
  const libraries =
    domain === "material" ? snapshot.materials : snapshot.skills;
  const groups =
    domain === "material" ? snapshot.materialGroups : snapshot.skillGroups;
  const current = libraries.find(({ id }) => id === descriptor.libraryId);
  if (!current) return [];
  const group = groups.find((candidate) =>
    Object.values(candidate.members).includes(current.id)
  );
  const memberIds = group
    ? [
        current.id,
        ...Object.values(group.members).filter(
          (id): id is string => Boolean(id) && id !== current.id
        )
      ]
    : [current.id];
  const references: ComposerReferenceOption[] = [];
  for (const libraryId of memberIds) {
    const library = libraries.find(({ id }) => id === libraryId);
    if (!library) continue;
    for (const entry of library.entries) {
      if (library.id === current.id && entry.id === descriptor.catalogEntryId) {
        continue;
      }
      references.push({
        id: catalogDocumentId(domain, library.id, entry.id),
        label: entry.title,
        detail:
          library.id === current.id
            ? group
              ? t("shortConversationCoordinator.currentLibrary", {
                  value:
                    domain === "skill"
                      ? t("catalogWorkspace.skill")
                      : t("catalogWorkspace.material"),
                  title: group.title
                })
              : t("shortConversationCoordinator.currentLibrary2", {
                  value:
                    domain === "skill"
                      ? t("catalogWorkspace.skill")
                      : t("catalogWorkspace.material")
                })
            : t("shortConversationCoordinator.group", {
                title: library.title
              })
      });
    }
  }
  return references;
}

/** Owns short/script conversation presentation and command preflight. */
export function useShortConversationCoordinator(
  options: ShortConversationCoordinatorOptions
) {
  const sendPreflightPending = ref(false);
  const activeRole = ref<Exclude<LongConversationRole, "auto">>("planning");
  const activeDescriptor = stableDocumentDescriptor(
    options.resource.activeAgentDocument
  );
  const roleTabsAvailable = computed(() => {
    const document = activeDescriptor.value;
    return (
      document.domain === "creation" &&
      Boolean(document.workspaceId) &&
      (document.workspaceType === "short" ||
        document.workspaceType === "script")
    );
  });
  const activeConversationKey = computed(() => {
    const key = agentConversationKeyForDocument(
      options.resource.activeAgentDocument.value
    );
    return roleTabsAvailable.value
      ? roleConversationKey(key, activeRole.value)
      : key;
  });
  const activeConversationScope = computed(() => {
    const scope = agentRunScopeForDocument(
      options.resource.activeAgentDocument.value
    );
    return roleTabsAvailable.value ? `${scope}:${activeRole.value}` : scope;
  });
  const activeConversation = computed(() =>
    options.runtime.conversationForKey(
      activeConversationKey.value,
      activeConversationScope.value
    )
  );
  const stopRolePreferenceRestore = watch(
    [activeConversation, activeConversationScope],
    ([conversation, scope]) => {
      options.runtime.restoreRunPreferences?.(scope, conversation);
    },
    { immediate: true, flush: "sync" }
  );
  // The editor lives outside the composer. Switch its unsent selections in the
  // same tick as the destination, including a new chat in the very same book.
  const parkedReferences = new Map<string, EditorTextReference[]>();
  const stopReferenceScope = watch(
    () =>
      JSON.stringify([
        activeConversationKey.value,
        activeConversation.value.sessionId.value
      ]),
    (next, previous) => {
      const refs = options.resource.pendingEditorReferences;
      if (refs.value.length) parkedReferences.set(previous, refs.value);
      refs.value = parkedReferences.get(next) ?? [];
      parkedReferences.delete(next);
    },
    { flush: "sync" }
  );
  const resendMessage = createConversationHistoryRewriteDispatcher({
    conversation: () => activeConversation.value,
    dispatch: (request) => sendMessage([], request)
  });
  const activeAgentId = computed<WorkspaceAgentId | undefined>(() => {
    const descriptor = activeDescriptor.value;
    if (!descriptor.stageId) return undefined;
    if (descriptor.workspaceType === "short") {
      return (
        descriptor.shortAgentId ??
        resolveShortWorkspaceAgentIdForStage(descriptor.stageId)
      );
    }
    if (descriptor.workspaceType === "script") {
      return (
        descriptor.shortAgentId ??
        resolveScriptWorkspaceAgentIdForStage(descriptor.stageId)
      );
    }
    return undefined;
  });
  const activeLibraryDomain = computed<LibraryAgentDomain | undefined>(() => {
    const domain = activeDescriptor.value.domain;
    return domain === "material" || domain === "skill" ? domain : undefined;
  });
  const activeShortAgentProfile = computed(() => {
    const descriptor = activeDescriptor.value;
    const agentId = activeAgentId.value;
    return agentId
      ? options.profiles.workspaceAgents.value
          .find(
            ({ workspaceType }) => workspaceType === descriptor.workspaceType
          )
          ?.agents.find(({ id }) => id === agentId)
      : undefined;
  });
  const activeLibraryAgentProfile = computed(() => {
    const domain = activeLibraryDomain.value;
    return domain
      ? options.profiles.libraryAgents.value.agents.find(
          (agent) => agent.domain === domain
        )
      : undefined;
  });
  const availableSkillReferences = computed<ComposerReferenceOption[]>(() => {
    const workspaceId = activeDescriptor.value.workspaceId;
    const book = workspaceId
      ? options.catalog.findBook(workspaceId)
      : undefined;
    return cloudSkillReferences(
      cloudSkillIdsForBook(
        book?.linkedSkillIdsByKind,
        selectedCloudSkillIds(activeConversation.value.sessionId.value),
        activeShortAgentProfile.value?.readAccess?.skill ?? []
      )
    );
  });
  const availableMaterialReferences = computed<ComposerReferenceOption[]>(
    () => {
      if (activeLibraryDomain.value) {
        return libraryEntryReferences(
          options.catalog.snapshot.value,
          activeDescriptor.value,
          activeLibraryDomain.value
        );
      }
      const workspaceId = activeDescriptor.value.workspaceId;
      return creationMaterialReferences(
        options.catalog.snapshot.value,
        workspaceId ? options.catalog.findBook(workspaceId) : undefined,
        activeShortAgentProfile.value?.readAccess?.material ?? []
      );
    }
  );
  const conversationContext = computed(() => {
    const descriptor = activeDescriptor.value;
    const agentId = activeAgentId.value;
    return {
      runtimeAvailable: options.runtimeAvailable(),
      allowLiveEditReview: true,
      contextTitle: descriptor.title,
      bookTitle:
        descriptor.workspaceTitle ||
        descriptor.pathRoot ||
        t("shortConversationCoordinator.noResourceSelected"),
      stageLabel: composerStageLabel(descriptor),
      agentLabel: activeShortAgentProfile.value
        ? builtinAgentLabel(
            descriptor.workspaceType === "script" ? "script" : "short",
            activeShortAgentProfile.value.label
          )
        : activeLibraryDomain.value
          ? builtinAgentLabel(
              activeLibraryDomain.value,
              activeLibraryAgentProfile.value?.label
            )
          : t("agentActivityDescriptors.agentConversation"),
      agentId,
      agentWorkspaceType:
        descriptor.workspaceType === "script"
          ? ("script" as const)
          : ("short" as const),
      agentBookId: descriptor.workspaceId,
      agentBookGenre: descriptor.workspaceId
        ? options.catalog.findBook(descriptor.workspaceId)?.genre
        : undefined,
      libraryDomain: activeLibraryDomain.value,
      librarySkills: activeLibraryAgentProfile.value?.readAccess.skills.map(
        (skill) => ({
          name: skill.name
        })
      ),
      welcomeShortcuts: activeShortAgentProfile.value?.welcomeShortcuts,
      availableSkills: availableSkillReferences.value,
      availableMaterials: availableMaterialReferences.value,
      editorReferences: options.resource.pendingEditorReferences.value,
      leftCollapsed: options.resource.leftCollapsed.value,
      rightCollapsed: options.resource.rightCollapsed.value,
      canRewriteHistory:
        activeConversation.value.canRewriteHistory.value &&
        !sendPreflightPending.value &&
        options.edits.acceptingDocumentIds.value.size === 0 &&
        options.edits.acceptingWorkspaceIds.value.size === 0 &&
        !options.edits.hasQueued(),
      submitEditedMessage: resendMessage
    };
  });

  let disposed = false;
  let contextRevision = 0;
  const sendRequestIds = new WeakMap<AgentConversationController, number>();
  const activeSends = new Map<AgentConversationController, Promise<void>>();
  const preflightControllers = new Set<AgentConversationController>();
  let preflightTail = Promise.resolve();

  function invalidateSendTarget(): void {
    contextRevision += 1;
  }

  function invalidateConversationTarget(
    conversation: AgentConversationController
  ): void {
    sendRequestIds.set(
      conversation,
      (sendRequestIds.get(conversation) ?? 0) + 1
    );
  }

  function nextSendRequestId(
    conversation: AgentConversationController
  ): number {
    const next = (sendRequestIds.get(conversation) ?? 0) + 1;
    sendRequestIds.set(conversation, next);
    return next;
  }

  async function acquirePreflight(): Promise<() => void> {
    const previous = preflightTail;
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    preflightTail = previous.then(() => current);
    await previous;
    return release;
  }

  function updatePreflightIndicator(): void {
    sendPreflightPending.value = preflightControllers.has(
      activeConversation.value
    );
  }

  const stopResourceInvalidation = watch(
    [
      options.resource.selectedResourceId,
      options.resource.activeCreationResourceId
    ],
    invalidateSendTarget,
    { flush: "sync" }
  );

  const stopConversationError = watch(
    () => activeConversation.value.conversationError.value,
    (message) => {
      if (!disposed && message) options.notifications.error(message);
    }
  );

  const stopWebSearchSync = watch(
    () => activeConversation.value.webSearchEnabled.value,
    () => {
      if (disposed) return;
      const conversation = activeConversation.value;
      options.runtime.synchronizeSessionModelSelection(conversation);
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
      conversation.followUps.setDispatcher((attachments) =>
        sendMessage(attachments)
      );
    },
    { immediate: true, flush: "sync" }
  );
  const stopPreflightIndicator = watch(
    activeConversation,
    updatePreflightIndicator,
    { flush: "sync" }
  );

  function captureSendTarget(): ShortConversationSendTarget {
    const conversation = activeConversation.value;
    const document = options.resource.activeAgentDocument.value;
    return {
      requestId: nextSendRequestId(conversation),
      contextRevision,
      conversation,
      conversationKey: activeConversationKey.value,
      sessionId: conversation.sessionId.value,
      selectedResourceId: options.resource.selectedResourceId.value,
      activeCreationResourceId: options.resource.activeCreationResourceId.value,
      documentId: document.id,
      ...(document.workspaceId ? { workspaceId: document.workspaceId } : {}),
      ...(document.stageId ? { stageId: document.stageId } : {}),
      draft: conversation.draft.value
    };
  }

  function sendTargetIsCurrent(
    target: ShortConversationSendTarget,
    options_: { includeDraft?: boolean } = {}
  ): boolean {
    if (
      disposed ||
      target.requestId !== sendRequestIds.get(target.conversation) ||
      target.contextRevision !== contextRevision
    )
      return false;
    const document = options.resource.activeAgentDocument.value;
    return (
      target.conversation.sessionId.value === target.sessionId &&
      options.resource.selectedResourceId.value === target.selectedResourceId &&
      options.resource.activeCreationResourceId.value ===
        target.activeCreationResourceId &&
      document.id === target.documentId &&
      document.workspaceId === target.workspaceId &&
      document.stageId === target.stageId &&
      (options_.includeDraft === false ||
        target.conversation.followUps.dispatching.value ||
        target.conversation.draft.value === target.draft)
    );
  }

  function notifyCanceledSend(): void {
    if (disposed) return;
    options.notifications.info(
      t(
        "shortConversationCoordinator.theCurrentResourceConversationOrInputChangedSendingWas"
      )
    );
  }

  function updateDraft(value: string): void {
    const conversation = activeConversation.value;
    invalidateConversationTarget(conversation);
    conversation.draft.value = value;
  }

  function newConversation(): void {
    const conversation = activeConversation.value;
    if (activeSends.has(conversation)) {
      options.notifications.info(
        t(
          "shortConversationCoordinator.thePreviousMessageIsStillBeingPreparedPleaseWait"
        )
      );
      return;
    }
    if (conversation.isBusy.value) {
      options.notifications.warning(
        t(
          "shortConversationCoordinator.stopTheCurrentResponseBeforeStartingANewConversation"
        )
      );
      return;
    }
    invalidateConversationTarget(conversation);
    if (conversation.isBusy.value) {
      options.notifications.warning(
        t(
          "shortConversationCoordinator.stopTheCurrentResponseBeforeStartingANewConversation"
        )
      );
      return;
    }
    if (
      options.edits.acceptingDocumentIds.value.size > 0 ||
      options.edits.acceptingWorkspaceIds.value.size > 0 ||
      options.edits.hasQueued()
    ) {
      options.notifications.info(
        t(
          "shortConversationCoordinator.waitForAgentEditsToFinishSavingBeforeStarting"
        )
      );
      return;
    }
    options.showConversation();
    conversation.newConversation();
  }

  const selectConversation = createConversationHistorySelection({
    prepare() {
      invalidateConversationTarget(activeConversation.value);
      if (
        options.edits.acceptingDocumentIds.value.size > 0 ||
        options.edits.acceptingWorkspaceIds.value.size > 0 ||
        options.edits.hasQueued()
      ) {
        options.notifications.info(
          t(
            "shortConversationCoordinator.waitForAgentEditsToFinishSavingBeforeSwitching"
          )
        );
        return false;
      }
      return !disposed;
    },
    current: () => activeConversation.value,
    warning: (message) => options.notifications.warning(message),
    busyMessage: t(
      "shortConversationCoordinator.stopTheCurrentResponseBeforeSwitchingConversations"
    ),
    unavailableMessage: t(
      "shortConversationCoordinator.thisConversationIsUnavailableReopenTheHistoryList"
    ),
    selected(conversation) {
      queueMicrotask(() => {
        if (!disposed) options.edits.resumeRecovered([conversation]);
      });
    }
  });

  type BookRole = Exclude<LongConversationRole, "auto">;

  async function openRoleConversation(role: BookRole): Promise<boolean> {
    const document = activeDescriptor.value;
    const current = activeConversation.value;
    if (
      disposed ||
      document.domain !== "creation" ||
      !document.workspaceId ||
      (document.workspaceType !== "short" &&
        document.workspaceType !== "script")
    )
      return false;
    if (activeRole.value === role) return true;
    if (current) synchronizeActiveRunPreferences(current);
    activeRole.value = role;
    void activeConversation.value;
    return (
      !disposed &&
      document.workspaceId === activeDescriptor.value.workspaceId &&
      activeRole.value === role
    );
  }

  async function prepareWorkflowPrompt(payload: {
    prompt: string;
    role: BookRole;
    prepareScope?: () => boolean;
    appendToActiveDraft?: boolean;
  }): Promise<void> {
    const source = activeConversation.value;
    const originalSession = source.sessionId.value;
    const document = activeDescriptor.value;
    if (
      !(await openRoleConversation(payload.role)) ||
      disposed ||
      document !== activeDescriptor.value
    )
      return;
    const current = activeConversation.value;
    if (
      current.conversationRole.value !== payload.role ||
      current.isBusy.value ||
      activeSends.has(current)
    )
      return;
    const append =
      payload.appendToActiveDraft &&
      source === current &&
      originalSession === current.sessionId.value;
    if (!append && current.draft.value.trim()) {
      options.notifications.info(
        t("longConversationCoordinator.workflowDraftOccupied")
      );
      return;
    }
    if (payload.prepareScope && !payload.prepareScope()) return;
    updateDraft(
      append
        ? appendAdaptationPrompt(current.draft.value, payload.prompt)
        : payload.prompt
    );
  }

  function useSuggestion(value: string): void {
    const conversation = activeConversation.value;
    invalidateConversationTarget(conversation);
    conversation.useSuggestion(value);
  }

  function sendMessage(
    promptAttachments: UserPromptAttachment[] = [],
    rewriteRequest?: ConversationMessageRewriteRequest
  ): Promise<void> {
    if (disposed) return Promise.resolve();
    const current = activeConversation.value;
    if (activeSends.has(current)) {
      options.notifications.info(
        t(
          "shortConversationCoordinator.thePreviousMessageIsStillBeingPreparedPleaseWait"
        )
      );
      return Promise.resolve();
    }
    if (
      rewriteRequest &&
      (!current.canRewriteHistory.value ||
        options.edits.acceptingDocumentIds.value.size > 0 ||
        options.edits.acceptingWorkspaceIds.value.size > 0 ||
        options.edits.hasQueued())
    ) {
      options.notifications.info(
        t(
          "shortConversationCoordinator.waitForTheCurrentResponseApprovalsAndEditsTo"
        )
      );
      return Promise.resolve();
    }
    const target = captureSendTarget();
    preflightControllers.add(target.conversation);
    updatePreflightIndicator();
    const operation = (async () => {
      let releasePreflight: (() => void) | undefined;
      try {
        releasePreflight = await acquirePreflight();
        const readAccess = activeShortAgentProfile.value?.readAccess;
        const contextDocuments = options.resource
          .contextDocuments()
          .filter((document) => {
            if (!readAccess) return true;
            if (document.domain === "material") {
              return (
                document.materialKind !== undefined &&
                readAccess.material.includes(document.materialKind)
              );
            }
            if (document.domain === "skill") {
              return (
                document.skillKind !== undefined &&
                readAccess.skill.includes(document.skillKind)
              );
            }
            return true;
          });
        const contextReady = await options.resource.ensureDocumentsLoaded(
          options.resource.activeAgentDocument.value.domain === "creation"
            ? contextDocuments.filter((document) => document.domain === "skill")
            : contextDocuments
        );
        if (!sendTargetIsCurrent(target)) {
          notifyCanceledSend();
          return;
        }
        if (!contextReady) return;

        const contextSnapshot = options.resource.hydratedCatalogSnapshot();
        const liveDocuments = options.resource.liveWorkspaceDocuments.value;
        const agentDocument = options.resource.activeAgentDocument.value;
        const workspaceId =
          options.resource.activePromptDocument.value.workspaceId;
        const workspaceBook = workspaceId
          ? options.catalog.findBook(workspaceId)
          : undefined;
        const allAttachments =
          contextSnapshot &&
          agentDocument.domain === "creation" &&
          workspaceBook &&
          readAccess
            ? buildLibraryAttachments(
                contextSnapshot,
                withoutMaterialBindings(
                  scopeBookLibrariesToReadAccess(workspaceBook, readAccess)
                )
              )
            : null;
        const attachments = allAttachments
          ? {
              ...allAttachments,
              attachedSkills: allAttachments.attachedSkills.filter(
                (item) =>
                  item.kind !== undefined &&
                  (readAccess?.skill.includes(item.kind) ?? false)
              ),
              attachedMaterials: allAttachments.attachedMaterials.filter(
                (item) =>
                  item.kind !== undefined &&
                  (readAccess?.material.includes(item.kind) ?? false)
              )
            }
          : null;
        const libraryProfile = activeLibraryAgentProfile.value;
        const librarySkillAttachments = libraryProfile
          ? buildLibraryAgentSkillAttachments(libraryProfile.readAccess.skills)
          : null;
        const libraryAgentContext = buildLibraryAgentWorkspaceContext(
          contextSnapshot,
          agentDocument,
          liveDocuments
        );
        if (!sendTargetIsCurrent(target)) {
          notifyCanceledSend();
          return;
        }
        if (
          (agentDocument.domain === "material" ||
            agentDocument.domain === "skill") &&
          !libraryAgentContext
        ) {
          options.notifications.warning(
            t(
              "shortConversationCoordinator.theLibraryContextIsNotReadySelectTheEntry"
            )
          );
          return;
        }
        const attachmentDiagnostics = attachments?.diagnostics ?? [];
        if (attachmentDiagnostics.length) {
          const first = attachmentDiagnostics[0]!;
          options.notifications.warning(
            attachmentDiagnostics.length === 1
              ? first.message
              : t("shortConversationCoordinator.additionalLibraryNotices", {
                  message: first.message,
                  value: attachmentDiagnostics.length - 1
                })
          );
        }
        const skillDiagnostics = librarySkillAttachments?.diagnostics ?? [];
        if (skillDiagnostics.length) {
          const first = skillDiagnostics[0]!;
          options.notifications.warning(
            skillDiagnostics.length === 1
              ? first.message
              : t("shortConversationCoordinator.additionalSkillNotices", {
                  message: first.message,
                  value: skillDiagnostics.length - 1
                })
          );
        }
        target.conversation.selectApprovalMode(
          options.settings.permissionMode()
        );
        const cloudSkills = await loadMaomaoCloudSkillAttachments(
          (message) => options.notifications.warning(message),
          cloudSkillIdsForBook(
            workspaceBook?.linkedSkillIdsByKind,
            selectedCloudSkillIds(target.sessionId),
            readAccess?.skill ?? []
          )
        );
        if (!sendTargetIsCurrent(target)) {
          notifyCanceledSend();
          return;
        }
        const workspaceAttachments = {
          ...(attachments
            ? {
                attachedSkills: mergeCloudSkillAttachments(
                  attachments.attachedSkills,
                  cloudSkills,
                  (message) => options.notifications.warning(message)
                ).slice(0, ATTACHED_CONTEXT_MAX_ITEMS),
                attachedMaterials: attachments.attachedMaterials
              }
            : librarySkillAttachments
              ? {
                  attachedSkills: mergeCloudSkillAttachments(
                    librarySkillAttachments.attachedSkills,
                    cloudSkills,
                    (message) => options.notifications.warning(message)
                  ).slice(0, ATTACHED_CONTEXT_MAX_ITEMS)
                }
              : cloudSkills.length
                ? {
                    attachedSkills: cloudSkills.slice(
                      0,
                      ATTACHED_CONTEXT_MAX_ITEMS
                    )
                  }
                : {}),
          ...(libraryAgentContext
            ? { libraryWorkspace: libraryAgentContext }
            : {})
        };
        releasePreflight();
        releasePreflight = undefined;
        let rewriteStarted = true;
        if (rewriteRequest) {
          rewriteStarted = await target.conversation.resendMessage(
            rewriteRequest,
            agentDocument,
            liveDocuments,
            workspaceAttachments
          );
        } else {
          await target.conversation.sendMessage(
            agentDocument,
            liveDocuments,
            workspaceAttachments,
            promptAttachments
          );
        }
        if (!rewriteStarted) return;
        if (!sendTargetIsCurrent(target, { includeDraft: false })) return;
        options.edits.schedule(
          (queued) =>
            queued.conversation === target.conversation &&
            queued.sessionId === target.sessionId
        );
      } catch (error: unknown) {
        if (!disposed && sendTargetIsCurrent(target, { includeDraft: false })) {
          options.notifications.error(
            formatError(
              error,
              t(
                "shortConversationCoordinator.failedToSendMessagePleaseTryAgainShortly"
              )
            )
          );
        }
      } finally {
        releasePreflight?.();
      }
    })().finally(() => {
      if (activeSends.get(target.conversation) === operation) {
        activeSends.delete(target.conversation);
        preflightControllers.delete(target.conversation);
        updatePreflightIndicator();
      }
    });
    activeSends.set(target.conversation, operation);
    return operation;
  }

  async function stopGeneration(): Promise<void> {
    const conversation = activeConversation.value;
    try {
      if (await conversation.stopGeneration()) {
        options.notifications.info(
          t("shortConversationCoordinator.generationStopped")
        );
      }
    } catch (error: unknown) {
      if (!disposed) {
        options.notifications.error(
          formatError(
            error,
            t(
              "shortConversationCoordinator.failedToStopGenerationPleaseTryAgainShortly"
            )
          )
        );
      }
    }
  }

  function synchronizeActiveRunPreferences(
    conversation = activeConversation.value
  ): void {
    options.runtime.synchronizeRunPreferences(
      activeConversationScope.value,
      conversation
    );
  }

  function selectModel(modelId: string): void {
    const conversation = activeConversation.value;
    conversation.selectModel(modelId);
    options.runtime.synchronizeSessionModelSelection(conversation);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectThinking(level: ThinkingLevel): void {
    const conversation = activeConversation.value;
    conversation.selectThinkingLevel(level);
    options.runtime.synchronizeSessionModelSelection(conversation);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectWebSearch(enabled: boolean): void {
    const conversation = activeConversation.value;
    conversation.selectWebSearchEnabled(enabled);
    options.runtime.synchronizeSessionModelSelection(conversation);
    synchronizeActiveRunPreferences(conversation);
  }

  function selectTemperature(value: number): void {
    activeConversation.value.selectTemperature(value);
    synchronizeActiveRunPreferences();
  }

  function selectApprovalMode(mode: AgentRunSettings["approvalMode"]): void {
    options.settings.updatePermissionMode(mode);
    activeConversation.value.selectApprovalMode(mode);
    synchronizeActiveRunPreferences();
  }

  async function drain(): Promise<void> {
    while (activeSends.size > 0) {
      await Promise.allSettled([...activeSends.values()]);
    }
  }

  async function dispose(): Promise<void> {
    if (disposed) return;
    const conversations = [...activeSends.keys()];
    disposed = true;
    invalidateSendTarget();
    stopReferenceScope();
    parkedReferences.clear();
    stopResourceInvalidation();
    stopConversationError();
    stopWebSearchSync();
    stopRolePreferenceRestore();
    stopPreflightIndicator();
    stopFollowUpDispatch();
    activeConversation.value.followUps.setDispatcher(null);
    for (const conversation of conversations) {
      if (!conversation.isBusy.value) continue;
      try {
        await conversation.stopGeneration();
      } catch {
        // Disposal is best-effort; pending sends are drained below.
      }
    }
    await drain();
  }

  return {
    activeConversation,
    activeConversationKey,
    conversationContext,
    dispose,
    drain,
    newConversation,
    openRoleConversation,
    prepareWorkflowPrompt,
    selectApprovalMode,
    selectConversation,
    selectModel,
    selectTemperature,
    selectThinking,
    selectWebSearch,
    resendMessage,
    sendMessage,
    sendPreflightPending,
    stopGeneration,
    updateDraft,
    useSuggestion
  };
}

export type ShortConversationCoordinator = ReturnType<
  typeof useShortConversationCoordinator
>;
