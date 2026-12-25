<script setup lang="ts">
import {
  catalogFusionDocument,
  longFusionSelection
} from "./features/book-plot-fusion/targets";
import { prefetchAddedReferences } from "./features/book-plot-fusion/state-refresh";
import { useRelatedScreenplays } from "./composables/relatedScreenplays";
import { createDecompositionWritingContinuation } from "./composables/decompositionWritingContinuation";
import { createScriptAdaptationHandoff } from "./composables/scriptAdaptationHandoff";
import { createScriptAdaptationRequests } from "./composables/scriptAdaptationRequests";
import {
  CONTINUITY_DRAFT_CONTEXT_KEY,
  useContinuityStateDrafts
} from "./composables/useContinuityStateDrafts";
import { selectedCloudSkillIds } from "./stores/cloudSkillSelection";
import { roleConversationKey } from "./utils/bookConversationKey";
import type { CreationTreeReorderPayload } from "./types/workspace";
import type { LongBookResourceNodeActionPayload } from "./types/workspace";
import { createDecompositionWorkspaceBridge } from "./composables/decompositionWorkspaceBridge";
import { createTransformationWorkspaceBridge } from "./composables/transformationWorkspaceBridge";
import { formatError } from "./i18n/errors";
import { createScopedTranslator } from "./i18n";
import { useWorkspaceWindowMenus } from "./composables/useWorkspaceWindowMenus";
import { useBookAnalysisFeatures } from "./composables/useBookAnalysisFeatures";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  watch
} from "vue";
import { storeToRefs } from "pinia";
import type { GeneralPermissionMode } from "@maomaoxiezuo/contracts";
import { createShortWorkspaceContentRevision } from "@maomaoxiezuo/contracts";
import type { LongWriteDocumentResult } from "@maomaoxiezuo/contracts/renderer";
import type {
  BookTransferAction,
  BookTransferDialogMode
} from "./components/BookTransferDialog.vue";
import WorkspaceCreationActions from "./components/WorkspaceCreationActions.vue";
import LeftSidebar from "./components/LeftSidebar.vue";
import ToastHost from "./components/ToastHost.vue";
import { useWebnovelPolishActions } from "./composables/useWebnovelPolishActions";
import AdaptStoryBlockDialog from "./features/story-block-library/AdaptStoryBlockDialog.vue";
import FuseStoryBlockPackDialog from "./features/story-block-library/FuseStoryBlockPackDialog.vue";
import type { StoryBlockPackSummary } from "@maomaoxiezuo/contracts/renderer";
import type {
  BookPlotFusionBookRef,
  BookPlotFusionTargetLink,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import type { WritableBook } from "./utils/bookAgentsMd";
import WritingWorkspaceModule from "./components/WritingWorkspaceModule.vue";
import { registerWorkspaceSystemEventRoutes } from "./events/registerWorkspaceSystemEventRoutes";
import { systemEventCenter } from "./events/systemEventCenter";
import {
  ChatAssistantOverlay,
  BookBindingsDialog,
  LongWorkspaceModule,
  WebnovelOnboardingDialog,
  WorkspaceDialogLayer,
  WorkspaceFeatureModules
} from "./components/lazyAppComponents";
import { useAgentConversation } from "./composables/useAgentConversation";
import type {
  WriteApprovalItem,
  WriteApprovalRevisionRequest
} from "./composables/agent-conversation/write-approval";
import { useAppearance } from "./composables/useAppearance";
import { useCatalogDocumentLoader } from "./composables/useCatalogDocumentLoader";
import { useCatalogDocumentPersistence } from "./composables/useCatalogDocumentPersistence";
import { useCatalogManuscriptFormatting } from "./composables/useCatalogManuscriptFormatting";
import { useCatalogWorkspaceProjectionCoordinator } from "./composables/useCatalogWorkspaceProjectionCoordinator";
import { conversationRuntimeRegistryStorePort } from "./composables/conversationRuntimeRegistryStorePort";
import { useConversationRuntimeRegistryCoordinator } from "./composables/useConversationRuntimeRegistryCoordinator";
import { AGENT_ACTIVITY_CONTEXT_KEY } from "./composables/agentActivityContext";
import { useAgentActivityCoordinator } from "./composables/useAgentActivityCoordinator";
import { useCurrentAgentActivityView } from "./composables/useCurrentAgentActivityView";
import {
  MATERIAL_KIND_ALLOWED_STAGES,
  useCatalogLibraryTransactionsCoordinator
} from "./composables/useCatalogLibraryTransactionsCoordinator";
import { useDraftRecoveryPersistence } from "./composables/useDraftRecoveryPersistence";
import { useEditorAutoSaveCoordinator } from "./composables/useEditorAutoSaveCoordinator";
import { useGeneralSettingsCoordinator } from "./composables/useGeneralSettingsCoordinator";
import { useWorkspaceLifecycleCoordinator } from "./composables/useWorkspaceLifecycleCoordinator";
import { useLazySubagentAuthoringController } from "./composables/useLazyFeatureControllers";
import { useLazyApprovalNavigationCoordinator } from "./composables/useLazyApprovalNavigationCoordinator";
import { useLazyLongBookLifecycleCoordinator } from "./composables/useLazyLongBookLifecycleCoordinator";
import { useLazyShortBookLifecycleCoordinator } from "./composables/useLazyShortBookLifecycleCoordinator";
import { useLazyProposalCoordinator } from "./composables/useLazyProposalCoordinator";
import { useLongConversationCoordinator } from "./composables/useLongConversationCoordinator";
import { useLongLedgerCommitDeletionCoordinator } from "./composables/useLongLedgerCommitDeletionCoordinator";
import { useLongWorkspacePresentationCoordinator } from "./composables/useLongWorkspacePresentationCoordinator";
import { useLongProposalRuntimeCoordinator } from "./composables/useLongProposalRuntimeCoordinator";
import { useLazyLongStructureTransactionsCoordinator } from "./composables/useLazyLongStructureTransactionsCoordinator";
import {
  useLongWorkspaceSessionCoordinator,
  type LongWorkspaceEditorPort
} from "./composables/useLongWorkspaceSessionCoordinator";
import { useSettingsFeatureCoordinator } from "./composables/useSettingsFeatureCoordinator";
import { useShortConversationCoordinator } from "./composables/useShortConversationCoordinator";
import { useShortWorkspaceStructureCoordinatorWithContext } from "./composables/useShortWorkspaceStructureCoordinatorWithContext";
import {
  useWorkspaceResourceNavigation,
  useWritingReturn
} from "./composables/useWorkspaceResourceNavigation";
import { useWorkspaceResourceTreeCoordinator } from "./composables/useWorkspaceResourceTreeCoordinator";
import { useWorkspaceStageNavigator } from "./composables/useWorkspaceStageNavigator";
import { useWorkspaceDialogModuleCoordinator } from "./composables/useWorkspaceDialogModuleCoordinator";
import { useWorkspaceFeatureHostCoordinator } from "./composables/useWorkspaceFeatureHostCoordinator";
import { useChatAssistant } from "./features/chat-assistant/useChatAssistant";
import { uiMessage } from "./ui-feedback";
import { externalTeamAvailable } from "./extras/external-control/team-availability";
import { prepareLibraryProjects } from "./composables/libraryProjectPreparation";
import { resourceSections } from "./data/demoWorkspace";
import { EMPTY_WORKSPACE_DOCUMENT } from "./data/emptyWorkspaceDocument";
import {
  MATERIAL_STAGE_LABELS,
  resolveBookWorkspaceId,
  resolveDraftSectionResourceId,
  resolvePreferredBookResourceId
} from "./data/catalogWorkspace";
import type {
  EditorTextReference,
  EditorTextReferenceNavigation
} from "./types/conversation";
import type {
  EditorDraftState,
  ResourceSectionActionPayload,
  ResourceTreeNode,
  WorkspaceDocument
} from "./types/workspace";
import {
  longBookResourceId,
  resolveLongWorkspaceApi,
  type LongWorkspaceSelection
} from "./types/longWorkspace";
import { createConversationPersistenceAdapter } from "./utils/conversationPersistence";
import { createBookConversationEntries } from "./utils/bookConversationEntries";
import {
  editorEntrySearchDocuments,
  editorEntrySearchSources
} from "./utils/editorEntrySearch";
import {
  resolveAgentActivityDescriptor,
  parseLongAgentActivityKey,
  resolveAgentActivityNavigationNode
} from "./utils/agentActivityDescriptors";
import { loadGeneralPreferences } from "./utils/generalPreferences";
import { longNavigationNodeId } from "./utils/longWorkspaceResourceTree";
import { useCreativeBookCreation } from "./composables/useCreativeBookCreation";
import {
  LEFT_PANE_MAX,
  LEFT_PANE_MIN,
  useLayoutStore
} from "./stores/layoutStore";
import { useSettingsStore } from "./stores/settingsStore";
import { useCatalogIndexStore } from "./stores/catalogIndexStore";
import { useConversationStore } from "./stores/conversationStore";
import { useLongWorkspaceStore } from "./stores/longWorkspaceStore";
import { bookBindingsTarget } from "./stores/bookBindingsDialog";
import { bindingsT } from "./components/bookBindingsLabels";

const t = createScopedTranslator("components.workspaceShell");

const appearance = useAppearance();
const layoutStore = useLayoutStore();
const {
  currentView,
  settingsInitialCategory,
  workspaceMainView,
  activePrimaryFeature,
  leftCollapsed,
  rightCollapsed,
  desktopShell,
  leftPaneWidth,
  shellClasses,
  shellStyle
} = storeToRefs(layoutStore);
const {
  reconcilePaneWidths,
  startPaneResize,
  handleResizeKeydown,
  disposeLayout
} = layoutStore;
// Nothing is selected on launch; only an explicit open from the tree sets this.
const selectedResourceId = ref("");
const fusionEditorTarget = shallowRef<{
  bookId: string;
  projectType: "long" | "short" | "script";
  target: BookPlotFusionTargetLink & { title: string };
  open: boolean;
  longSelection?: LongWorkspaceSelection;
  documentId?: string;
} | null>(null);
const leftSidebar = ref<InstanceType<typeof LeftSidebar> | null>(null);
const activeCreationResourceId = ref("");
const webnovelOnboardingOpen = ref(false);
// Catalog documents are immutable snapshots replaced as a unit. Avoid creating
// deep reactive proxies for every document body in a potentially large library.
const documents = shallowRef<WorkspaceDocument[]>([
  { ...EMPTY_WORKSPACE_DOCUMENT }
]);
const editorDrafts = shallowRef<Record<string, EditorDraftState>>({});
const draftRecoveryPersistence = useDraftRecoveryPersistence({
  drafts: editorDrafts,
  api: () => window.maomaoxiezuo?.catalog,
  warning: (message) => uiMessage.warning(message)
});
const nextDraftRecoveryTimestamp = draftRecoveryPersistence.nextTimestamp;
const settingsStore = useSettingsStore();
const {
  generalSettings,
  editorAutoSaveEnabled,
  modelSettings,
  startupAlertMessages,
  workspaceAgentSettings,
  longAgentSettings,
  longAgentLoadError,
  libraryAgentSettings
} = storeToRefs(settingsStore);
const legacyGeneralPreferences = loadGeneralPreferences(window.localStorage);
const selectedExpertSectionIds = ref<Record<string, string>>({});
const selectedDraftFileKinds = ref<Record<string, "body" | "character-state">>(
  {}
);
const pendingEditorReferences = ref<EditorTextReference[]>([]);
const editorReferenceNavigation = ref<EditorTextReferenceNavigation>();
const acceptingAgentEditDocumentIds = ref<Set<string>>(new Set());
const acceptingAgentEditWorkspaceIds = ref<Set<string>>(new Set());
const {
  longBookAnalysisFeature,
  longBookDecompositionFeature,
  longBookDecompositionRunning,
  shortBookAnalysisFeature,
  revisionAnalysisFeature,
  revisionAnalysisRunning,
  configureAnalysisModels,
  disposeAnalysisFeatures,
  longBookAnalysisRunning,
  shortBookAnalysisRunning
} = useBookAnalysisFeatures(() => window.maomaoxiezuo);
const subagentAuthoringFeature = useLazySubagentAuthoringController({
  api: () => window.maomaoxiezuo
});
// The catalog can contain all manuscript and library bodies. It is never
// mutated in place, so deep observation only adds proxy/allocation overhead.
const catalogIndexStore = useCatalogIndexStore();
const catalogDocumentLoader = useCatalogDocumentLoader({
  catalogIndex: catalogIndexStore,
  reader: () => window.maomaoxiezuo?.catalog,
  documents
});
const documentById = catalogDocumentLoader.documentsById;
const {
  snapshot: catalogSnapshot,
  projection: catalogProjection,
  snapshotLoading: catalogLoading
} = storeToRefs(catalogIndexStore);
const catalogWorkspaceProjection = useCatalogWorkspaceProjectionCoordinator({
  api: () => window.maomaoxiezuo?.catalog,
  index: {
    snapshot: catalogSnapshot,
    projection: catalogProjection,
    ensureSnapshot: (loader) => catalogIndexStore.ensureSnapshot(loader)
  },
  documents: {
    values: documents,
    reconcileProjection: (projection) =>
      catalogDocumentLoader.reconcileProjection(projection)
  },
  state: {
    drafts: editorDrafts,
    selectedResourceId,
    activeCreationResourceId
  },
  proposals: {
    all: () => allConversations(),
    resume: (candidates) => resumeRecoveredAutomaticAgentEdits(candidates)
  },
  scheduler: {
    queueMicrotask: (task) => queueMicrotask(task)
  },
  notifications: uiMessage
});
const {
  findBook: catalogBook,
  loadSnapshot: loadCatalogSnapshot,
  notifyRecoveredDrafts,
  recordRecoveredDraftCount,
  reconciledProjection: reconciledCatalogProjection,
  resumeRecoveredAutomaticEditsIfNeeded:
    resumeRecoveredAutomaticAgentEditsIfNeeded,
  dispose: disposeCatalogWorkspaceProjection
} = catalogWorkspaceProjection;
const {
  savingDocumentIds,
  saveConflict,
  saveConflictSubmitting,
  applyAcceptedAgentDocumentLocally,
  refreshBookAfterSuccessfulDocumentSave,
  retryPendingBookReconciliations,
  applySavedLibraryEntry,
  applyUpdatedCatalogLibrary,
  applyCreatedLibraryEntry,
  isCatalogConflict,
  persistEditorDocument,
  persistEditorDocumentWithOutcome,
  keepSaveConflictDraft,
  reloadSaveConflictFromDisk,
  overwriteSaveConflictOnDisk,
  dispose: disposeCatalogDocumentPersistence
} = useCatalogDocumentPersistence({
  api: () => window.maomaoxiezuo?.catalog,
  documents,
  drafts: editorDrafts,
  acceptingWorkspaceIds: acceptingAgentEditWorkspaceIds,
  loader: catalogDocumentLoader,
  catalog: {
    refreshIndex: loadCatalogSnapshot,
    findBook: catalogBook,
    findLibrary: findCatalogLibrary
  },
  nextRecoveryTimestamp: nextDraftRecoveryTimestamp,
  scheduleAutoSave: (documentId) => scheduleEditorAutoSave(documentId),
  onDocumentSaved: (...args) => continuity.catalogSaved(...args),
  notifications: uiMessage
});
const {
  apply: applyDocument,
  cancel: cancelEditorAutoSave,
  dispose: disposeEditorAutoSave,
  drain: drainEditorSaves,
  manualSavingDocumentIds,
  schedule: scheduleEditorAutoSave,
  scheduleDirty: scheduleDirtyEditorDraftsForAutoSave,
  setComposing: setEditorComposing
} = useEditorAutoSaveCoordinator({
  enabled: editorAutoSaveEnabled,
  drafts: editorDrafts,
  documents,
  timer: window,
  persist: persistEditorDocumentWithOutcome,
  isConflicted: () => saveConflict.value !== null,
  isWriteBlocked: (document) =>
    savingDocumentIds.value.size > 0 ||
    acceptingAgentEditDocumentIds.value.has(document.id) ||
    (document.workspaceId !== undefined &&
      acceptingAgentEditWorkspaceIds.value.has(document.workspaceId)),
  onIdle: async () => {
    await retryPendingBookReconciliations();
    // Editing stays open during runs: automatic agent edits that waited for
    // the user's saves resume once the save lane is quiet.
    if (
      allConversations().some(
        ({ hasPendingEditReview }) => hasPendingEditReview.value
      )
    )
      scheduleQueuedAgentEdits((queued) => queued.automatic);
  },
  onUnexpectedError: (error) =>
    uiMessage.error(formatError(error, t("couldNotSaveEditorDraft")))
});
const {
  dispose: disposeGeneralSettings,
  drain: drainGeneralSettings,
  load: loadGeneralSettings,
  updateAutoSave: updateEditorAutoSave,
  updateStateExtractionModelId,
  updateDefaultTextViewMode,
  updateBodyTextFormat,
  updateMoreFeatures,
  updateLanguage: updateAppLanguage,
  updatePermissionMode,
  updateShowContextUsage,
  updateTextAttachmentMaxCharacters,
  updateContextCompaction,
  generalSwitchEvents,
  updateUseNetworkProxy,
  updateWorkspacePaneLayout
} = useGeneralSettingsCoordinator({
  settings: generalSettings,
  autoSaveEnabled: editorAutoSaveEnabled,
  api: () => window.maomaoxiezuo?.generalSettings,
  publishLoaded: (settings) => settingsStore.markLoaded("general", settings),
  legacyAutoSave: legacyGeneralPreferences.autoSave,
  storage: window.localStorage,
  documentRoot: document.documentElement,
  browserLanguage: () => navigator.language,
  applyApprovalMode: applyDefaultApprovalMode,
  scheduleDirtyAutoSave: scheduleDirtyEditorDraftsForAutoSave,
  cancelAutoSave: cancelEditorAutoSave,
  resumeAutomaticAgentEdits: resumeRecoveredAutomaticAgentEditsIfNeeded,
  notifications: uiMessage
});

function revealTextPane(): void {
  if (generalSettings.value.workspacePaneLayout === "agent-editor") {
    layoutStore.setPaneCollapsed("right", false);
  }
}
const catalogMutationPending = ref(false);
const createBookDialogOpen = ref(false);
const bookTransferDialogMode = ref<BookTransferDialogMode | null>(null);
const longWorkspaceStore = useLongWorkspaceStore();
const {
  longBooks,
  longCatalogDiagnostics,
  activeBookId: activeLongBookId,
  activeBookSummary: activeLongBookSummary,
  workspaceIndex: activeLongWorkspaceIndex,
  selection: activeLongSelection,
  fileContext: activeLongFileContext,
  refreshStatus: longWorkspaceRefreshStatus,
  activeRefreshStatus: activeLongWorkspaceRefreshStatus,
  activeContextReady: activeLongWorkspaceContextReady,
  bookListError: longCatalogLoadError,
  workspaceLoading: longWorkspaceLoading,
  sendPreflightPending: longSendPreflightPending,
  mutationPending: longMutationPending,
  proposalApprovalPending: longProposalApprovalPending,
  structureDialogOpen: longStructureDialogOpen,
  structureAgentsMd: longStructureAgentsMd,
  structureAgentsMdPending: longStructureAgentsMdPending,
  characterCreateTarget: longCharacterCreate,
  worldbuildingItemCreateTarget: longWorldbuildingItemCreate,
  plotPointCreateTarget: longPlotPointCreate,
  chapterCardCreateTarget: longChapterCardCreate,
  draftSectionDeleteTarget: longDraftSectionDelete,
  treeItemDeleteTarget: longTreeItemDelete,
  ledgerCommitDeleteTarget: longLedgerCommitDelete,
  volumeCreateTarget: longVolumeCreate,
  bindingsDialogMode: longBindingsDialogMode,
  bookActionPending: longBookActionPending,
  manuscriptExportPending: longManuscriptExportPending,
  continuationImportPreview,
  legacySyncPreview,
  legacySyncResult,
  exportTarget: longExportTarget,
  bookRenameTarget: longBookRenameDialog,
  bookRemovalTarget: longBookRemovalDialog
} = storeToRefs(longWorkspaceStore);
const {
  libraryProjectDialog,
  openLibraryCreation,
  externalLibraryImport,
  libraryPackage,
  libraryGroupDialog,
  libraryRemovalDialog,
  libraryEntryClipboardDomain,
  pendingLibraryEntryMove,
  activeLibraryGroup,
  createCatalogLibrary,
  saveCatalogLibraryGroup,
  createCatalogLibraryEntry,
  renameCatalogLibrary,
  renameCatalogLibraryEntry,
  removeCatalogLibraryEntry,
  requestCatalogLibraryEntryMove,
  confirmCatalogLibraryEntryMove,
  confirmLibraryRemoval,
  handleResourceNodeAction
} = useCatalogLibraryTransactionsCoordinator({
  api: () => window.maomaoxiezuo?.catalog,
  libraryPackageApi: () => window.maomaoxiezuo?.libraryPackage,
  snapshot: catalogSnapshot,
  documents,
  drafts: editorDrafts,
  mutationPending: catalogMutationPending,
  findLibrary: findCatalogLibrary,
  ensureDocumentLoaded: (document) => ensureCatalogDocumentLoaded(document),
  refreshCatalog: loadCatalogSnapshot,
  refreshWorkspaceDirectory() {
    return featureHost.loadWorkspaceDirectory();
  },
  advanceDraftProjectRevision: advanceLibraryDraftProjectRevision,
  isConflict: isCatalogConflict,
  prepareProjectsForDuplicate: prepareLibraryProjectsForDuplicate,
  selectDocument(documentId, revealEditor) {
    selectedResourceId.value = documentId;
    if (revealEditor) revealTextPane();
  },
  async navigateToDocumentResource(documentId) {
    const targetNode = findResourceNodeIn(
      resourceTreeSections.value,
      documentId
    );
    if (targetNode) await selectResource(targetNode);
  },
  collectResourceNodeIds: (node) => collectResourceNodeIds(node),
  disposeLibraryConversation,
  notifications: uiMessage
});

const conversationStore = useConversationStore();
const {
  controllers: conversationControllers,
  scopesByKey: conversationScopesByKey,
  controllerRegistryRevision
} = storeToRefs(conversationStore);
// These stores deliberately keep Map identity stable so the lazy proposal
// coordinator can retain a registry reference while controllers are added.
const conversations = conversationControllers.value;
const conversationScopes = conversationScopesByKey.value;
const conversationPersistenceAdapter = createConversationPersistenceAdapter(
  window.maomaoxiezuo?.conversationPersistence,
  {
    storage: window.localStorage,
    beforeClose: async () => {
      await drainEditorSaves();
      await drainGeneralSettings({ strict: true });
      await appearance.flush();
      await draftRecoveryPersistence.flush({ strict: true });
      // The Main store serializes this read after any pending directory write.
      await window.maomaoxiezuo?.workspaceDirectory.list();
    }
  }
);
const conversationRuntimeRegistry = useConversationRuntimeRegistryCoordinator({
  store: conversationRuntimeRegistryStorePort(conversationStore),
  persistenceAdapter: conversationPersistenceAdapter,
  modelSettings,
  permissionMode: () => generalSettings.value.permissionMode,
  createController: (hooks) =>
    useAgentConversation({
      api: () => window.maomaoxiezuo,
      contextCompactionBudgetTokens: () =>
        generalSettings.value.contextCompaction.budgetTokens,
      onContextWarning: (message) => uiMessage.warning(message),
      ...hooks
    }),
  resumeRecovered: (controllers) =>
    resumeRecoveredAutomaticAgentEditsIfNeeded(controllers),
  notifications: uiMessage
});
const {
  allConversations,
  applyModelSettingsToConversations,
  conversationForKey,
  dispose: disposeConversationRuntimeRegistry,
  hydrateConversationPreferences,
  persistenceEnabled: conversationPersistenceEnabled,
  removeAgentRunPreferences,
  synchronizeAgentRunPreferences,
  restoreRunPreferences,
  synchronizeSessionAgentModelSelection
} = conversationRuntimeRegistry;
const handledWorkspaceMutationEventIds = new Set<string>();
const {
  collectResourceNodeIds,
  longBookResourceNodes,
  preferredLongResourceIdForSelection,
  resourceTreeLookup,
  resourceTreeSections,
  synchronizeSelectedLongResourceForLayout,
  updateBookPreference
} = useWorkspaceResourceTreeCoordinator({
  catalogProjection,
  fallbackSections: resourceSections,
  longBooks,
  longCatalogDiagnostics,
  activeLongBookId,
  activeLongWorkspaceIndex,
  activeLongSelection,
  selectedResourceId,
  storage: () => window.localStorage,
  notifications: uiMessage
});

const featureHost = useWorkspaceFeatureHostCoordinator({
  api: () => window.maomaoxiezuo,
  view: {
    current: currentView,
    settingsInitialCategory,
    workspaceMain: workspaceMainView,
    activeLongBookId
  },
  settingsStore,
  catalogSnapshot,
  features: {
    longBookAnalysis: longBookAnalysisFeature,
    longBookDecomposition: longBookDecompositionFeature,
    shortBookAnalysis: shortBookAnalysisFeature,
    revisionAnalysis: revisionAnalysisFeature,
    subagentAuthoring: subagentAuthoringFeature
  },
  actions: {
    prepareDeviceSync: async () => {
      const { prepareDeviceSyncEditors } =
        await import("./composables/deviceSyncEditorGate");
      return prepareDeviceSyncEditors({
        documents,
        drafts: editorDrafts,
        drain: drainEditorSaves,
        save: persistEditorDocumentWithOutcome,
        saveLong: () => saveActiveLongEditorBeforeLeaving()
      });
    },
    saveActiveLongEditorBeforeLeaving: () =>
      saveActiveLongEditorBeforeLeaving(),
    newShortConversation: () => newShortConversation(),
    newLongConversation: () => newLongConversation()
  },
  loaders: {
    loadSyncLongBooks: () => loadLongBookList(),
    refreshSyncLongBook: (id) => refreshActiveLongWorkspace(id),
    loadModelSettings: () => loadModelSettings(),
    loadShortAndScriptAgentSettings: () => loadShortAndScriptAgentSettings(),
    ensureLongAgentSettingsLoaded: () => ensureLongAgentSettingsLoaded(),
    loadWorkspaceAgentSettings: () => loadWorkspaceAgentSettings(),
    loadAgentTeamSettings: () => loadAgentTeamSettings(),
    loadLibraryAgentSettings: () => loadLibraryAgentSettings(),
    loadCatalogSnapshot: () => loadCatalogSnapshot()
  },
  notifications: uiMessage
});

const {
  isLongWorkspaceActive,
  activeFeature,
  workspaceFeatureModule,
  marketplaceDisplayName
} = featureHost;

const longWorkspacePresentation = useLongWorkspacePresentationCoordinator({
  isLongWorkspaceActive,
  long: {
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    selection: activeLongSelection,
    fileContext: activeLongFileContext,
    contextReady: activeLongWorkspaceContextReady,
    agentSettings: longAgentSettings,
    refreshStatus: activeLongWorkspaceRefreshStatus,
    sendPreflightPending: longSendPreflightPending,
    proposalApprovalPending: longProposalApprovalPending
  },
  catalog: {
    documents
  },
  conversations: {
    controllers: conversationControllers,
    scopesByKey: conversationScopesByKey
  },
  edits: {
    acceptingDocumentIds: acceptingAgentEditDocumentIds,
    acceptingWorkspaceIds: acceptingAgentEditWorkspaceIds,
    savingDocumentIds
  }
});
const {
  activeLongRoot,
  activeLongAgentRoot,
  activeLongAgentProfile,
  activeLongRuntimeContext,
  longEditorLocked,
  longEditorLockedReason,
  editorLocked,
  editorLockedLabel,
  editorSaving,
  buildLongLibraryAttachmentsForProfile,
  filterLongReadableAttachmentsForProfile,
  longCatalogContextDocuments,
  agentRunScopeHasWriteBarrier
} = longWorkspacePresentation;
const {
  workspaceProposals: longWorkspaceProposals,
  activeConversationProposalItems: activeLongConversationProposalItems,
  conversationKey: longConversationKey,
  conversationForProposalEvent: longConversationForProposalEvent,
  refreshWorkspaceAfterProposal: refreshLongProposalWorkspace,
  stopBookAgentRuns: stopLongBookAgentRuns,
  disposeBookProposalState: disposeLongBookProposalState,
  disposeBookConversations: disposeLongBookConversations,
  stopActiveGeneration: stopLongGenerationCommand,
  approveProposal: approveLongProposal,
  rejectProposal: rejectLongProposal,
  retryProposalPreview: retryLongProposalPreview,
  locateAcceptedProposal: locateAcceptedLongProposal,
  dispose: disposeLongProposalRuntime
} = useLongProposalRuntimeCoordinator({
  state: {
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    proposalApprovalPending: longProposalApprovalPending
  },
  api: resolveLongWorkspaceApi,
  conversations: {
    byKey: conversations,
    remove: (key, options) => conversationStore.removeController(key, options),
    active: () => activeLongConversation.value
  },
  workspace: {
    saveActiveEditorChanges: () => saveActiveLongEditorChanges(),
    refreshActiveWorkspace: (bookId) => refreshActiveLongWorkspace(bookId),
    refreshBookList: () => loadLongBookList({ force: true })
  },
  removeAgentRunPreferences,
  navigateToAcceptedProposal: async (item) => {
    const { resolveLongProposalApprovalTarget } =
      await import("./utils/approvalNavigation");
    return navigateToApprovalTarget(resolveLongProposalApprovalTarget(item));
  },
  notifications: uiMessage
});
const {
  editor: longWorkspaceEditor,
  loadBookList: loadLongBookList,
  saveActiveEditorChanges: saveActiveLongEditorChanges,
  saveActiveEditorBeforeLeaving: saveActiveLongEditorBeforeLeaving,
  openBook: openLongBook,
  refreshActiveWorkspace: refreshActiveLongWorkspace,
  refreshAfterBackgroundWrite: refreshLongWorkspaceAfterBackgroundWrite,
  selectWorkspaceFile: selectLongWorkspaceFile,
  selectCharacterTab: selectLongCharacterTab,
  selectPlotPointTab: selectLongPlotPointTab,
  handleFileContextChange: handleLongFileContextChange,
  handleDocumentSaved: refreshAfterLongDocumentSaved,
  retryActiveRefresh: retryActiveLongWorkspaceRefresh,
  refreshOnWindowFocus: refreshLongWorkspaceOnWindowFocus,
  invalidateRefresh: invalidateLongWorkspaceRefresh,
  deactivateActiveBook: deactivateActiveLongBook,
  clearActiveBook: clearActiveLongBook,
  activateOpenedBook: activateOpenedLongBook,
  dispose: disposeLongWorkspaceSession
} = useLongWorkspaceSessionCoordinator({
  store: longWorkspaceStore,
  state: {
    longBooks,
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    selection: activeLongSelection,
    fileContext: activeLongFileContext,
    refreshStatus: longWorkspaceRefreshStatus,
    activeRefreshStatus: activeLongWorkspaceRefreshStatus
  },
  api: resolveLongWorkspaceApi,
  isWorkspaceActive: () => isLongWorkspaceActive.value,
  prepareOpenDependencies: () =>
    Promise.all([loadModelSettings(), ensureLongAgentSettingsLoaded()]),
  activateProposalBook: (bookId) => longWorkspaceProposals.activateBook(bookId),
  synchronizeSelectedResourceForLayout:
    synchronizeSelectedLongResourceForLayout,
  async selectFallbackAfterClear() {
    const fallback = resourceTreeSections.value
      .find(({ id }) => id === "creation")
      ?.nodes.find((node) => !node.longBookId);
    if (fallback) {
      await selectResource(fallback);
    } else {
      selectedResourceId.value = "";
    }
  },
  notifications: uiMessage,
  scheduler: {
    setTimeout: (task, delayMs) => window.setTimeout(task, delayMs),
    clearTimeout: (handle) => window.clearTimeout(handle)
  }
});

const continuity = useContinuityStateDrafts({
  active: () =>
    activeFeature.value === "long-workspace"
      ? activeLongBookId.value
      : activeFeature.value === "conversation"
        ? activeDocument.value.workspaceId
        : undefined,
  index: () => activeLongWorkspaceIndex.value,
  documents: () => documents.value,
  dirty: (id) =>
    Boolean(editorDrafts.value[id]?.dirty || savingDocumentIds.value.has(id)),
  settings: () => modelSettings.value,
  model: () => generalSettings.value.stateExtractionModelId,
  writer: (type) =>
    (type === "long" ? activeLongConversation.value : activeConversation.value)
      ?.selectedModelId.value ?? undefined,
  refresh: refreshLongWorkspaceAfterBackgroundWrite,
  reload: loadCatalogSnapshot,
  apply: (payload, revision) =>
    applyAcceptedAgentDocumentLocally(payload, revision, undefined)
});
provide(CONTINUITY_DRAFT_CONTEXT_KEY, continuity);

function handleLongDocumentSaved(
  result: LongWriteDocumentResult,
  content: string
) {
  continuity.longSaved(result.bookId, result.file.id, content);
  return refreshAfterLongDocumentSaved(result);
}

const {
  request: requestDeleteLongLedgerCommit,
  close: closeDeleteLongLedgerCommit,
  confirm: confirmDeleteLongLedgerCommit
} = useLongLedgerCommitDeletionCoordinator({
  api: resolveLongWorkspaceApi,
  activeBookId: activeLongBookId,
  workspaceIndex: activeLongWorkspaceIndex,
  target: longLedgerCommitDelete,
  pending: longBookActionPending,
  saveActiveEditorChanges: saveActiveLongEditorChanges,
  refreshActiveWorkspace: refreshActiveLongWorkspace,
  notifications: uiMessage
});

function updateLongWorkspaceEditorPort(
  port: LongWorkspaceEditorPort | null
): void {
  longWorkspaceEditor.value = port;
}

const {
  activeAgentDocument,
  activeCharacterItemTabs,
  activeDocument,
  activeEditorDraft,
  activeEditorSectionId,
  activeEditorSectionTabs,
  activeExpertSectionId,
  activeLibraryBoundToBook,
  activePromptDocument,
  canCreateEditorSection,
  canDeleteEditorSection,
  clearEditorSelectionReferences,
  dispose: disposeWorkspaceResources,
  documentForResourceId,
  draftDirectoryForResourceId,
  draftFileDocument,
  editorCreateSectionLabel,
  editorDeleteSectionLabel,
  editorSectionTabsLabel,
  editorShowsCharacterItemTabs,
  ensureCatalogDocumentLoaded,
  ensureCatalogDocumentsLoaded,
  fallbackCreationResourceId: resolveFallbackCreationResourceId,
  findResourceNodeIn,
  findResourceNodeWhere,
  hydratedCatalogSnapshot,
  insertEditorSelectionReference,
  liveDocument,
  liveWorkspaceDocuments,
  locateEditorSelectionReference,
  openIdentityBook,
  openExternalTarget,
  promptDocumentForResourceId,
  removeEditorSelectionReference,
  resourceIdForDocumentId,
  resourceNode,
  selectDraftFile,
  selectExpertSection,
  selectEditorEntrySearchResult,
  selectLongEntrySearchResult,
  selectResource,
  trySelectResource,
  reserveNavigation,
  shortCatalogContextDocuments,
  showEditorDeleteSection
} = useWorkspaceResourceNavigation({
  state: {
    selectedResourceId,
    activeCreationResourceId,
    selectedExpertSectionIds,
    selectedDraftFileKinds,
    pendingEditorReferences,
    editorReferenceNavigation,
    documents,
    editorDrafts
  },
  catalog: {
    snapshot: catalogSnapshot,
    projection: catalogProjection,
    reconciledProjection: reconciledCatalogProjection,
    loader: catalogDocumentLoader,
    prepareAdaptation: async (bookId) => {
      await window.maomaoxiezuo?.catalog.prepareScriptAdaptation({ bookId });
      await loadCatalogSnapshot();
    },
    findBook: catalogBook
  },
  tree: {
    sections: resourceTreeSections,
    lookup: resourceTreeLookup
  },
  longNavigation: {
    books: longBooks,
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    activeRoot: activeLongRoot,
    workspaceActive: isLongWorkspaceActive,
    saveActiveEditorBeforeLeaving: saveActiveLongEditorBeforeLeaving,
    openBook: openLongBook,
    selectWorkspaceFile: selectLongWorkspaceFile,
    deactivateActiveBook: deactivateActiveLongBook
  },
  emptyDocument: EMPTY_WORKSPACE_DOCUMENT,
  showConversation: featureHost.showConversation,
  revealEditor: () => {
    revealTextPane();
  },
  notifications: uiMessage
});
async function openMigratedPlotFusion(
  book: BookPlotFusionBookRef
): Promise<void> {
  if (book.projectType === "long") await loadLongBookList({ force: true });
  else await loadCatalogSnapshot();
  await nextTick();
  await openBookPlotFusion(book.projectId);
}
async function openBookPlotFusion(bookId: string): Promise<void> {
  const target = [...resourceTreeLookup.value.nodeById.values()].find(
    (node) =>
      node.bookPlotFusionView &&
      (node.workspaceId === bookId || node.longBookId === bookId)
  );
  if (!target) {
    uiMessage.warning(t("fusionUnavailable"));
    return;
  }
  await selectFromSidebar(target, "fusion");
}

async function openBookPlotCard(bookId: string, itemId: string): Promise<void> {
  const target = [...resourceTreeLookup.value.nodeById.values()].find(
    (node) => node.plotItemId === itemId && node.workspaceId === bookId
  );
  if (target) await selectResource(target);
}

async function openBookPlotFusionTarget(
  bookId: string,
  target: BookPlotFusionTargetLink & { title?: string }
): Promise<void> {
  if (creationBook.value?.id !== bookId || !inFusion.value) return;
  const valid = reserveNavigation();
  const before = fusionEditorTarget.value;
  const current = () =>
    valid() &&
    fusionEditorTarget.value === before &&
    creationBook.value?.id === bookId &&
    inFusion.value;
  const unavailable = () => {
    uiMessage.warning(t("theTargetEntryNoLongerExists"));
  };
  if (isLongWorkspaceActive.value) {
    if (before?.open && !(await saveActiveLongEditorChanges())) return;
    const book = activeLongBookSummary.value;
    const index = activeLongWorkspaceIndex.value;
    if (!current() || !book || !index || book.id !== bookId) return;
    const selection = await longFusionSelection(book, index, target);
    if (!current() || activeLongWorkspaceIndex.value !== index) return;
    if (!selection) return unavailable();
    fusionEditorTarget.value = {
      bookId,
      projectType: "long",
      open: true,
      longSelection: selection,
      target: { ...target, title: target.title ?? selection.title }
    };
    return;
  }
  const document = catalogFusionDocument(documents.value, bookId, target);
  if (!document) return unavailable();
  const loaded = await ensureCatalogDocumentLoaded(document);
  if (!current() || loaded.catalogContentLoaded === false) return;
  if (
    loaded.workspaceId !== bookId ||
    loaded.id !== document.id ||
    !documentById.value.has(document.id)
  )
    return unavailable();
  fusionEditorTarget.value = {
    bookId,
    projectType: document.workspaceType ?? "short",
    open: true,
    target: { ...target, title: target.title ?? document.title },
    documentId: loaded.id
  };
}

async function closeBookPlotFusionEditor(): Promise<void> {
  const target = fusionEditorTarget.value;
  if (!target?.open) return;
  if (
    target.projectType === "long" &&
    activeLongBookId.value === target.bookId &&
    !(await saveActiveLongEditorChanges())
  )
    return;
  if (fusionEditorTarget.value === target)
    fusionEditorTarget.value = { ...target, open: false };
}

function openBookPlotFusionEditor(bookId: string): void {
  const last = fusionEditorTarget.value;
  if (last?.bookId === bookId)
    void openBookPlotFusionTarget(bookId, last.target);
}

const isFusionSidebarActive = computed(() =>
  isLongWorkspaceActive.value
    ? activeLongSelection.value?.key === "root:plot-fusion"
    : activeDocument.value.bookPlotFusionView === true
);

watch(
  [
    isFusionSidebarActive,
    activeLongBookId,
    () => activeDocument.value.workspaceId
  ],
  () => {
    const target = fusionEditorTarget.value;
    if (!target?.open) return;
    const id = isLongWorkspaceActive.value
      ? activeLongBookId.value
      : activeDocument.value.workspaceId;
    // Navigation already saved the outgoing editor. Never flush the incoming one here.
    if (!isFusionSidebarActive.value || target.bookId !== id)
      fusionEditorTarget.value = { ...target, open: false };
  }
);

longWorkspacePresentation.bindEditor({
  selectedResourceId,
  activeDocument,
  activeAgentDocument,
  promptDocumentForResourceId
});

const {
  createLongBook,
  openExistingLongBook,
  chooseContinuationImportSource,
  importPortableLongBook,
  confirmContinuationImport,
  closeContinuationImportDialog,
  handleLongBookAction,
  closeLegacySyncDialog,
  confirmLegacySync,
  closeLongExportDialog,
  exportLongBookManuscript,
  closeLongBookRenameDialog,
  renameLongBook,
  closeLongBookBindingsDialog,
  updateLongBookBindings,
  closeLongBookRemovalDialog,
  confirmLongBookRemoval,
  saveLongAgentsMd,
  dispose: disposeLongBookLifecycle
} = useLazyLongBookLifecycleCoordinator({
  api: resolveLongWorkspaceApi,
  state: {
    longBooks,
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    refreshStatus: longWorkspaceRefreshStatus,
    mutationPending: longMutationPending,
    bookActionPending: longBookActionPending,
    manuscriptExportPending: longManuscriptExportPending,
    continuationImportPreview,
    legacySyncPreview,
    legacySyncResult,
    structureDialogOpen: longStructureDialogOpen,
    structureAgentsMd: longStructureAgentsMd,
    structureAgentsMdPending: longStructureAgentsMdPending,
    bindingsDialogMode: longBindingsDialogMode,
    exportTarget: longExportTarget,
    bookRenameTarget: longBookRenameDialog,
    bookRemovalTarget: longBookRemovalDialog,
    createBookDialogOpen,
    selectedResourceId
  },
  session: {
    activateOpenedBook: activateOpenedLongBook,
    loadAgentSettings: () => loadLongAgentSettings(),
    saveActiveEditorChanges: saveActiveLongEditorChanges,
    saveActiveEditorBeforeLeaving: saveActiveLongEditorBeforeLeaving,
    openBook: openLongBook,
    refreshActiveWorkspace: refreshActiveLongWorkspace,
    clearActiveBook: clearActiveLongBook,
    invalidateWorkspaceRefresh: invalidateLongWorkspaceRefresh,
    selectWorkspaceFile: selectLongWorkspaceFile
  },
  workflow: {
    stopBookAgentRuns: stopLongBookAgentRuns,
    quarantineBook: (bookId) => longWorkspaceProposals.discardBook(bookId),
    reactivateBook: (bookId) => longWorkspaceProposals.activateBook(bookId),
    disposeBookProposalState: disposeLongBookProposalState
  },
  conversations: {
    disposeBookConversations: disposeLongBookConversations
  },
  catalog: {
    loadBookList: loadLongBookList,
    refreshWorkspaceDirectory: featureHost.loadWorkspaceDirectory
  },
  resources: {
    async selectBook(bookId) {
      const target = longBookResourceNodes.value.find(
        (node) => node.longBookId === bookId
      );
      if (target) await selectResource(target);
    },
    showConversation: featureHost.showConversation,
    revealEditor: () => {
      revealTextPane();
    }
  },
  manuscript: {
    available: () => Boolean(window.maomaoxiezuo),
    exportLong(input) {
      const desktop = window.maomaoxiezuo;
      if (!desktop) {
        throw new Error(
          t("theDesktopRuntimeDisconnectedTheNovelCannotBeExported")
        );
      }
      return desktop.manuscript.exportLong(input);
    }
  },
  scheduler: {
    settleUi: () => nextTick()
  },
  notifications: uiMessage
});

const {
  longWorldbuildingSyncBookOptions,
  requestCreateLongDraftSection,
  handleLongDraftSectionAction,
  handleCreateLongTreeItem,
  handleLongTreeItemAction,
  handleReorderLongTreeNode,
  confirmDeleteLongTreeItem,
  confirmDeleteLongDraftSection,
  renameLongCharacter,
  renameLongStructureTitle,
  openLongCharacterCreate,
  openLongWorldbuildingItemCreate,
  openLongVolumeCreate,
  openLongPlotPointCreate,
  saveLongVolumeOutline,
  saveLongPlotPointContent,
  createLongVolume,
  createLongWorldbuildingItem,
  createLongPlotPoint,
  createLongChapterCard,
  handleActiveLongStructureMutation,
  previewActiveLongStructureMutation,
  handleLongWorldbuildingSync,
  previewActiveLongNavigationStructure,
  deleteActiveLongNavigationStructure,
  createLongCharacter,
  closeLongStructureDialog,
  closeLongCharacterCreate,
  closeLongWorldbuildingItemCreate,
  closeLongPlotPointCreate,
  closeLongChapterCardCreate,
  closeLongDraftSectionDelete,
  closeLongTreeItemDelete,
  closeLongVolumeCreate,
  dispose: disposeLongStructureTransactions
} = useLazyLongStructureTransactionsCoordinator({
  api: resolveLongWorkspaceApi,
  state: {
    longBooks,
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    selection: activeLongSelection,
    mutationPending: longBookActionPending,
    structureDialogOpen: longStructureDialogOpen,
    characterCreateTarget: longCharacterCreate,
    worldbuildingItemCreateTarget: longWorldbuildingItemCreate,
    plotPointCreateTarget: longPlotPointCreate,
    chapterCardCreateTarget: longChapterCardCreate,
    draftSectionDeleteTarget: longDraftSectionDelete,
    treeItemDeleteTarget: longTreeItemDelete,
    volumeCreateTarget: longVolumeCreate,
    selectedResourceId
  },
  session: {
    saveActiveEditorChanges: saveActiveLongEditorChanges,
    saveActiveEditorBeforeLeaving: saveActiveLongEditorBeforeLeaving,
    openBook: openLongBook,
    refreshActiveWorkspace: refreshActiveLongWorkspace,
    refreshWorkspaceAfterProposal: refreshLongProposalWorkspace,
    selectWorkspaceFile: selectLongWorkspaceFile,
    editor: longWorkspaceEditor
  },
  resources: {
    node: resourceNode,
    select: selectResource,
    synchronizeSelectedResourceForLayout:
      synchronizeSelectedLongResourceForLayout,
    revealEditor: () => {
      revealTextPane();
    }
  },
  notifications: uiMessage
});

const {
  plotStructureBookId,
  plotStructureBook,
  writingContext,
  writingContextLoading,
  writingContextPending,
  saveWritingContext,
  characterItemDialog,
  pendingExpertSectionCreation,
  pendingExpertSectionDeletion,
  legacyDraftSectionConversationKeys,
  prepareBookMutation,
  duplicateCatalogBook,
  openPlotStructureDialog,
  closePlotStructureDialog,
  mutateCharacterStructure,
  mutatePlotStructure,
  selectCharacterItemTab,
  addCharacterItemFromEditor,
  deleteCharacterItemFromEditor,
  requestCreateCharacterItem,
  handleCharacterItemAction,
  closeCharacterItemDialog,
  submitCharacterItemDialog,
  addExpertSection,
  closeCreateExpertSectionDialog,
  confirmCreateExpertSection,
  addExpertSectionFromEditor,
  moveExpertSection,
  reorderShortTreeNode,
  removeExpertSectionFromEditor,
  requestRemoveExpertSection,
  closeRemoveExpertSectionDialog,
  confirmRemoveExpertSection,
  dispose: disposeShortWorkspaceStructure
} = useShortWorkspaceStructureCoordinatorWithContext({
  api: () => window.maomaoxiezuo?.catalog,
  state: {
    documents,
    drafts: editorDrafts,
    mutationPending: catalogMutationPending,
    selectedResourceId,
    activeCreationResourceId,
    selectedExpertSectionIds,
    selectedDraftFileKinds,
    savingDocumentIds,
    acceptingDocumentIds: acceptingAgentEditDocumentIds,
    acceptingWorkspaceIds: acceptingAgentEditWorkspaceIds
  },
  catalog: {
    projection: catalogProjection,
    findBook: catalogBook,
    refresh: loadCatalogSnapshot,
    isConflict: isCatalogConflict
  },
  saves: {
    conflict: saveConflict,
    drain: drainEditorSaves,
    cancel: cancelEditorAutoSave,
    persist: persistEditorDocument
  },
  resources: {
    sections: resourceTreeSections,
    activeDocument,
    activeCharacterItemTabs,
    activeExpertSectionId,
    documentForResourceId,
    resourceIdForDocumentId,
    resourceNode,
    draftDirectoryForResourceId,
    draftFileDocument,
    ensureDocumentLoaded: ensureCatalogDocumentLoaded,
    liveDocument,
    selectResource,
    async revealCatalogBook(projectId) {
      const targetResourceId = resolvePreferredBookResourceId(
        catalogProjection.value ?? undefined,
        projectId
      );
      const targetNode = targetResourceId
        ? findResourceNodeIn(resourceTreeSections.value, targetResourceId)
        : undefined;
      if (targetNode) await selectResource(targetNode);
    }
  },
  conversations: {
    forKey: conversationForKey,
    entries: () => conversations.entries(),
    hasWriteBarrier: agentRunScopeHasWriteBarrier,
    remove: (key, options) => conversationStore.removeController(key, options)
  },
  refreshWorkspaceDirectory: featureHost.loadWorkspaceDirectory,
  notifications: uiMessage
});

function handleReorderCreationTreeNode(
  payload: CreationTreeReorderPayload
): void {
  void import("./composables/dispatchCreationTreeReorder").then(
    ({ dispatchCreationTreeReorder }) =>
      dispatchCreationTreeReorder(payload, {
        reorderShortTreeNode,
        handleReorderLongTreeNode
      })
  );
}

const shortBookConversationEntries = createBookConversationEntries(
  () => conversations.entries(),
  conversationScopes
);

const shortBookLifecycle = useLazyShortBookLifecycleCoordinator({
  state: {
    catalogMutationPending,
    createBookDialogOpen,
    documents,
    drafts: editorDrafts,
    selectedResourceId,
    activeCreationResourceId,
    selectedExpertSectionIds,
    selectedDraftFileKinds
  },
  catalog: {
    api: () => window.maomaoxiezuo?.catalog,
    book: catalogBook,
    refresh: loadCatalogSnapshot,
    refreshWorkspaceDirectory: featureHost.loadWorkspaceDirectory,
    isConflict: isCatalogConflict
  },
  preparation: {
    prepareBookMutation
  },
  structure: {
    duplicateBook: duplicateCatalogBook,
    openStructure: openPlotStructureDialog
  },
  conversations: {
    async stopBookRuns(bookId) {
      const stopped = await Promise.all(
        shortBookConversationEntries(bookId).flatMap(([, conversation]) =>
          conversation.isBusy.value ? [conversation.stopGeneration()] : []
        )
      );
      if (stopped.some((accepted) => !accepted)) {
        throw new Error(t("theAgentCouldNotStopSafelyTheWorkOperation"));
      }
    },
    disposeBook(bookId, options) {
      for (const [key] of shortBookConversationEntries(bookId)) {
        conversationStore.removeController(key, {
          clearPersistence: options.clearPersistence
        });
      }
    },
    removeRunPreferences: (scope) => removeAgentRunPreferences(scope)
  },
  resources: {
    async selectPreferredBook(bookId) {
      const targetResourceId = resolvePreferredBookResourceId(
        catalogProjection.value ?? undefined,
        bookId
      );
      const target = targetResourceId
        ? findResourceNodeIn(resourceTreeSections.value, targetResourceId)
        : undefined;
      if (!target) return false;
      await selectResource(target);
      return (
        resolveBookWorkspaceId(
          catalogProjection.value ?? undefined,
          selectedResourceId.value
        ) === bookId
      );
    },
    settleUi: () => nextTick(),
    fallbackCreationResourceId(excludedBookId) {
      const fallback = resolveFallbackCreationResourceId(
        resourceTreeSections.value,
        selectedResourceId.value
      );
      if (
        resolveBookWorkspaceId(
          catalogProjection.value ?? undefined,
          fallback
        ) !== excludedBookId
      ) {
        return fallback;
      }
      return (
        catalogProjection.value?.draftDirectories.find(
          (directory) => directory.workspaceId !== excludedBookId
        )?.id ??
        documents.value.find(
          (document) =>
            document.domain === "creation" &&
            document.workspaceId !== excludedBookId
        )?.id ??
        ""
      );
    }
  },
  legacy: {
    hasBook: (target) =>
      !catalogBook(target.bookId) && Boolean(resourceNode(target.bookId)),
    rename(target, label) {
      const resourceIds = new Set(target.resourceIds);
      documents.value = documents.value.map((document) =>
        document.workspaceId !== target.bookId && !resourceIds.has(document.id)
          ? document
          : {
              ...document,
              path: document.path.length
                ? [label, ...document.path.slice(1)]
                : [label],
              ...(document.workspaceId === target.bookId
                ? { workspaceTitle: label }
                : {})
            }
      );
      updateBookPreference(target.bookId, { label });
    },
    updateBindings(target, payload) {
      updateBookPreference(
        target.bookId,
        payload.domain === "all"
          ? {
              skillLibraryIds: [
                ...new Set(Object.values(payload.linkedSkillIdsByKind).flat())
              ],
              materialLibraryIds: [
                ...new Set(
                  Object.values(payload.linkedMaterialIdsByKind).flat()
                )
              ]
            }
          : payload.domain === "skill"
            ? {
                skillLibraryIds: [
                  ...new Set(Object.values(payload.linksByKind).flat())
                ]
              }
            : {
                materialLibraryIds: [
                  ...new Set(Object.values(payload.linksByKind).flat())
                ]
              }
      );
    },
    remove(target) {
      const resourceIds = new Set(target.resourceIds);
      documents.value = documents.value.filter(
        (document) =>
          document.workspaceId !== target.bookId &&
          !resourceIds.has(document.id)
      );
      updateBookPreference(target.bookId, { removed: true });
    }
  },
  manuscript: {
    api: () => window.maomaoxiezuo?.manuscript,
    ensureDocumentsLoaded: ensureCatalogDocumentsLoaded
  },
  clipboard: {
    writeText: (text) => navigator.clipboard.writeText(text)
  },
  notifications: uiMessage
});
const {
  bookDialogMode,
  activeBook,
  exportBookTarget,
  manuscriptExportPending,
  openBookDialog,
  closeBookDialog,
  openBookExportDialog,
  closeBookExportDialog,
  renameBook,
  updateBookBindings,
  removeBook,
  deleteBook,
  exportBookManuscript,
  dispose: disposeShortBookLifecycle
} = shortBookLifecycle;
function openUnifiedBookAction(
  mode: import("./types/workspace").BookResourceAction,
  node: ResourceTreeNode
): void {
  if (mode === "adapt-script") {
    if (node.workspaceType === "short") void chooseShortAdaptation(node.id);
    return;
  }
  if (mode !== "bind-skill" && mode !== "bind-material") {
    void openBookDialog(mode, node);
    return;
  }
  void openBookDialog(mode, node);
  const bookId = activeBook.value?.bookId;
  if (!bookId) return;
  bookBindingsTarget.value = {
    bookId,
    title: node.label,
    workspaceType: node.workspaceType === "script" ? "script" : "short",
    initialSkills: node.boundSkillLibraryIdsByKind ?? {
      general: [],
      plot: [],
      style: [],
      other: []
    },
    initialMaterials: node.boundMaterialLibraryIdsByKind ?? {
      character: [],
      gimmick: [],
      plot: [],
      draft: [],
      other: []
    },
    saveLibraries: async (change) => {
      let saved = false;
      await openBookDialog(mode, resourceNode(node.id) ?? node);
      await updateBookBindings({
        bookId,
        domain: "all",
        ...change,
        onSaved: () => {
          saved = true;
        }
      });
      if (!saved) throw new Error(bindingsT("failed"));
    },
    close: () => {
      bookBindingsTarget.value = null;
      closeBookDialog();
    }
  };
}
const skillLibraries = computed<ResourceTreeNode[]>(() => {
  if (catalogSnapshot.value) {
    return catalogSnapshot.value.skills.map((library) => ({
      id: library.id,
      label: library.title,
      icon: "library",
      ...(library.isBuiltin ? { badge: t("official") } : {}),
      catalogNodeType: "library",
      libraryId: library.id,
      skillKind: library.skillKind,
      workspaceType: library.skillType
    }));
  }
  return (
    resourceTreeSections.value.find((section) => section.id === "skill")
      ?.nodes ?? []
  );
});
const materialLibraries = computed<ResourceTreeNode[]>(() => {
  if (catalogSnapshot.value) {
    return catalogSnapshot.value.materials.map((library) => ({
      id: library.id,
      label: library.title,
      icon: "archive",
      ...([library.parentGenre, library.subGenre].filter(Boolean).join(" / ")
        ? {
            badge: [library.parentGenre, library.subGenre]
              .filter(Boolean)
              .join(" / ")
          }
        : {}),
      catalogNodeType: "library",
      libraryId: library.id,
      materialKind: library.materialKind,
      workspaceType: library.materialType,
      ...(library.parentGenre ? { parentGenre: library.parentGenre } : {}),
      ...(library.subGenre ? { subGenre: library.subGenre } : {})
    }));
  }
  return (
    resourceTreeSections.value.find((section) => section.id === "material")
      ?.nodes ?? []
  );
});
const {
  createFromTemplate,
  initialCreationMode,
  closeCreateBookDialog,
  openCreateBookDialog,
  createCreativeBook: createInWorkspace,
  openTemplateSettings
} = useCreativeBookCreation({
  open: createBookDialogOpen,
  pending: () => catalogMutationPending.value || longMutationPending.value,
  settings: workspaceAgentSettings,
  catalog: catalogSnapshot,
  createShort: (input) => shortBookLifecycle.createBook(input),
  createLong: createLongBook,
  webnovelSetupContext: () => ({
    isBookActive: (id, type) =>
      type === "long"
        ? activeLongBookId.value === id
        : activeAgentDocument.value.workspaceId === id,
    drainConversationRegistry: conversationRuntimeRegistry.drain,
    dispatchPrompt: dispatchWebnovelWorkflowPrompt
  }),
  openWorkflowHub: openWebnovelOnboarding,
  openSettings: featureHost.openSettings
});
let portalIdea = "";
async function createCreativeBook(
  input: Parameters<typeof createInWorkspace>[0]
) {
  const carry =
    portalIdea &&
    input.webnovelSetup?.afterCreateAction !== "start-chat" &&
    !activeBook.value &&
    !activeLongBookId.value &&
    activeConversation.value.draft.value.includes(portalIdea)
      ? activeConversation.value.draft.value
      : "";
  const id = await createInWorkspace(input);
  if (id && input.creationMode === "plot-fusion" && !pendingFusionPack.value) {
    await nextTick();
    await openBookPlotFusion(id);
  }
  if (id && pendingOfficialFusionBlock.value) {
    const block = pendingOfficialFusionBlock.value;
    pendingOfficialFusionBlock.value = undefined;
    await addFusionBlocksToBook(
      { projectType: input.workspaceType, projectId: id },
      [block]
    );
  }
  if (id && pendingFusionPack.value) {
    const projectType = input.workspaceType;
    const pending = pendingFusionPack.value;
    pendingFusionPack.value = undefined;
    await addStoryBlockPackToBook({ projectType, projectId: id }, pending);
  }
  if (id && carry) {
    const target = isLongWorkspaceActive.value
      ? activeLongConversation.value
      : activeConversation.value;
    if (target && !target.draft.value) target.draft.value = carry;
    portalIdea = "";
  }
  return id;
}
const workspaceDialogModule = useWorkspaceDialogModuleCoordinator({
  startup: {
    messages: startupAlertMessages
  },
  save: {
    conflict: saveConflict,
    submitting: saveConflictSubmitting
  },
  shortStructure: {
    expertCreation: pendingExpertSectionCreation,
    expertDeletion: pendingExpertSectionDeletion,
    characterDialog: characterItemDialog,
    plotBookId: plotStructureBookId,
    plotBook: plotStructureBook,
    writingContext,
    writingContextLoading,
    writingContextPending
  },
  longStructure: {
    characterCreation: longCharacterCreate,
    worldbuildingItemCreation: longWorldbuildingItemCreate,
    plotPointCreation: longPlotPointCreate,
    chapterCardCreation: longChapterCardCreate,
    draftDeletion: longDraftSectionDelete,
    treeDeletion: longTreeItemDelete,
    ledgerCommitDeletion: longLedgerCommitDelete,
    volumeCreation: longVolumeCreate,
    dialogOpen: longStructureDialogOpen,
    agentsMd: longStructureAgentsMd,
    agentsMdPending: longStructureAgentsMdPending,
    syncBookOptions: longWorldbuildingSyncBookOptions
  },
  longLifecycle: {
    continuationPreview: continuationImportPreview,
    legacyPreview: legacySyncPreview,
    legacyResult: legacySyncResult,
    mutationPending: longMutationPending,
    activeBookSummary: activeLongBookSummary,
    activeBookId: activeLongBookId,
    workspaceIndex: activeLongWorkspaceIndex,
    bindingsMode: longBindingsDialogMode,
    bookActionPending: longBookActionPending,
    renameTarget: longBookRenameDialog,
    removalTarget: longBookRemovalDialog,
    exportTarget: longExportTarget,
    manuscriptExportPending: longManuscriptExportPending
  },
  shortLifecycle: {
    exportTarget: exportBookTarget,
    manuscriptExportPending,
    createDialogOpen: createBookDialogOpen,
    createFromTemplate,
    initialCreationMode,
    transferMode: bookTransferDialogMode,
    resourceMode: bookDialogMode,
    activeBookTarget: activeBook
  },
  library: {
    removalDialog: libraryRemovalDialog,
    projectDialog: libraryProjectDialog,
    externalLibraryImportDialog: externalLibraryImport.dialog,
    packageExportDialog: libraryPackage.exportDialog,
    packageExporting: libraryPackage.exporting,
    packageImportDialog: libraryPackage.importDialog,
    packageChoosing: libraryPackage.choosing,
    packageImporting: libraryPackage.importing,
    entryMove: pendingLibraryEntryMove,
    groupDialog: libraryGroupDialog,
    activeGroup: activeLibraryGroup
  },
  catalog: {
    snapshot: catalogSnapshot,
    loading: catalogLoading,
    mutationPending: catalogMutationPending,
    skillLibraries,
    materialLibraries,
    materialStageOptions(materialKind) {
      return (MATERIAL_KIND_ALLOWED_STAGES[materialKind] ?? []).map(
        (value) => ({
          value,
          label: MATERIAL_STAGE_LABELS[value]
        })
      );
    }
  }
});

const {
  loadModelSettings,
  loadAppAlerts,
  closeStartupAlert,
  loadModelUsage,
  saveModelSettings,
  testModel,
  loadShortAndScriptAgentSettings,
  loadLongAgentSettings,
  ensureLongAgentSettingsLoaded,
  loadWorkspaceAgentSettings,
  saveWorkspaceAgentSettings,
  saveLongAgentSettings,
  loadAgentTeamSettings,
  createAgentTeam,
  renameAgentTeam,
  deleteAgentTeam,
  downloadAgentTeam,
  installAgentTeam,
  setAgentTeamEnabled,
  saveAgentTeamSettings,
  setAgentTeamMemberModel,
  setAgentTeamMemberModels,
  loadLibraryAgentSettings,
  saveLibraryAgentSettings,
  resetLibraryAgentSettings
} = useSettingsFeatureCoordinator({
  api: () => window.maomaoxiezuo,
  settingsStore,
  notifications: uiMessage,
  onModelsLoaded(settings) {
    configureAnalysisModels(settings.models, settings.defaultModelId);
    applyModelSettingsToConversations(settings);
  }
});

conversationForKey("general");
const chatAssistant = useChatAssistant({
  ensureModelSettingsLoaded: loadModelSettings,
  persistenceAdapter: conversationPersistenceAdapter
});

const {
  activeConversation: activeLongConversation,
  availableMaterialReferences: activeLongMaterialReferences,
  availableSkillReferences: activeLongSkillReferences,
  dispose: disposeLongConversation,
  newConversation: newLongConversation,
  openDraftingConversation,
  openRoleConversation,
  dispatchWorkflowPrompt: dispatchLongWorkflowPrompt,
  selectApprovalMode: selectLongApprovalMode,
  selectConversation: selectLongConversation,
  selectModel: selectLongModel,
  selectTemperature: selectLongTemperature,
  selectThinking: selectLongThinking,
  sendLongMessage,
  stopGeneration: stopLongGeneration,
  updateDraft: updateLongComposerDraft,
  useSuggestion: useLongSuggestion
} = useLongConversationCoordinator({
  state: {
    activeBookId: activeLongBookId,
    activeBookSummary: activeLongBookSummary,
    workspaceIndex: activeLongWorkspaceIndex,
    selection: activeLongSelection,
    fileContext: activeLongFileContext,
    activeRoot: activeLongAgentRoot,
    activeAgentProfile: activeLongAgentProfile,
    activeRuntimeContext: activeLongRuntimeContext,
    sendPreflightPending: longSendPreflightPending,
    agentLoadError: longAgentLoadError
  },
  runtime: {
    conversationKey: longConversationKey,
    conversationForKey,
    synchronizeSessionModelSelection: synchronizeSessionAgentModelSelection,
    synchronizeRunPreferences: synchronizeAgentRunPreferences,
    restoreRunPreferences
  },
  workspace: {
    ensureAgentSettingsLoaded: ensureLongAgentSettingsLoaded,
    saveActiveEditorChanges: saveActiveLongEditorChanges,
    refreshActiveWorkspace: refreshActiveLongWorkspace,
    captureForeshadowingFocus: () =>
      longWorkspaceEditor.value?.captureForeshadowingFocus() ?? {
        threadId: null,
        beatId: null
      },
    api: resolveLongWorkspaceApi
  },
  catalog: {
    indexSnapshot: catalogSnapshot,
    documentsForProfile: longCatalogContextDocuments,
    ensureDocumentsLoaded: ensureCatalogDocumentsLoaded,
    hydratedSnapshot: hydratedCatalogSnapshot,
    buildAttachments: buildLongLibraryAttachmentsForProfile,
    filterReadableAttachments: filterLongReadableAttachmentsForProfile
  },
  settings: {
    permissionMode: () => generalSettings.value.permissionMode,
    updatePermissionMode
  },
  commands: {
    stopGeneration: stopLongGenerationCommand
  },
  showConversation: featureHost.showConversation,
  notifications: uiMessage
});
const desktopApi = computed(() => window.maomaoxiezuo);
const hasDesktopRuntime = computed(() => Boolean(desktopApi.value));
async function exportDiagnostics(): Promise<void> {
  try {
    const result = await window.maomaoxiezuo?.system.exportDiagnostics?.();
    if (!result || result.canceled) return;
    uiMessage.success(t("diagnosticExported", { name: result.fileName }));
  } catch {
    uiMessage.error(t("diagnosticExportFailed"));
  }
}
const proposalEditQueueBridge = {
  hasQueued: (): boolean => false
};
const {
  activeConversation,
  conversationContext: writingConversationContext,
  dispose: disposeShortConversation,
  newConversation: newShortConversation,
  openRoleConversation: openShortRoleConversation,
  prepareWorkflowPrompt: prepareShortWorkflowPrompt,
  selectApprovalMode,
  selectConversation,
  selectModel,
  selectTemperature,
  selectThinking,
  sendMessage,
  stopGeneration,
  updateDraft: updateComposerDraft,
  useSuggestion
} = useShortConversationCoordinator({
  runtime: {
    conversationForKey,
    synchronizeSessionModelSelection: synchronizeSessionAgentModelSelection,
    synchronizeRunPreferences: synchronizeAgentRunPreferences,
    restoreRunPreferences
  },
  resource: {
    selectedResourceId,
    activeCreationResourceId,
    activeAgentDocument,
    activePromptDocument,
    liveWorkspaceDocuments,
    pendingEditorReferences,
    leftCollapsed,
    rightCollapsed,
    clearEditorSelectionReferences,
    contextDocuments: shortCatalogContextDocuments,
    ensureDocumentsLoaded: ensureCatalogDocumentsLoaded,
    hydratedCatalogSnapshot
  },
  catalog: {
    snapshot: catalogSnapshot,
    findBook: catalogBook
  },
  profiles: {
    workspaceAgents: workspaceAgentSettings,
    libraryAgents: libraryAgentSettings
  },
  edits: {
    acceptingDocumentIds: acceptingAgentEditDocumentIds,
    acceptingWorkspaceIds: acceptingAgentEditWorkspaceIds,
    hasQueued: () => proposalEditQueueBridge.hasQueued(),
    schedule: (predicate) => scheduleQueuedAgentEdits(predicate),
    resumeRecovered: (conversations) =>
      resumeRecoveredAutomaticAgentEditsIfNeeded(conversations)
  },
  settings: {
    permissionMode: () => generalSettings.value.permissionMode,
    updatePermissionMode
  },
  runtimeAvailable: () => hasDesktopRuntime.value,
  showConversation: featureHost.showConversation,
  notifications: uiMessage
});
const onboardingBooks = computed(() => [
  ...(catalogSnapshot.value?.books ?? []).map((book) => ({
    id: book.id,
    title: book.title,
    workspaceType: book.bookType,
    linkedSkillIdsByKind: book.linkedSkillIdsByKind
  })),
  ...longBooks.value.map((book) => ({
    id: book.id,
    title: book.title,
    workspaceType: "long" as const,
    linkedSkillIdsByKind: book.linkedSkillIdsByKind
  }))
]);
const onboardingActiveBook = computed(() => {
  if (activeLongBookId.value)
    return { bookId: activeLongBookId.value, workspaceType: "long" as const };
  const document = activeAgentDocument.value;
  if (
    document.domain !== "creation" ||
    !document.workspaceId ||
    !document.workspaceType
  )
    return null;
  return {
    bookId: document.workspaceId,
    workspaceType: document.workspaceType
  };
});
const webnovelOnboardingExecuting = ref(false);

function openWebnovelOnboarding(): void {
  webnovelOnboardingOpen.value = true;
}

function openCreateBookFromWorkflowHub(): void {
  webnovelOnboardingOpen.value = false;
  if (currentView.value === "settings") featureHost.closeSettings();
  openCreateBookDialog(false);
}

function focusConversationComposer(): void {
  document
    .querySelector<HTMLTextAreaElement>(".conversation-pane textarea")
    ?.focus();
}

async function dispatchWebnovelWorkflowPrompt(payload: {
  prompt: string;
  sendImmediately: boolean;
  role?: "planning" | "drafting" | "review";
}): Promise<void> {
  webnovelOnboardingOpen.value = false;
  if (currentView.value === "settings") featureHost.closeSettings();
  featureHost.showConversation();
  await nextTick();
  if (isLongWorkspaceActive.value) {
    await dispatchLongWorkflowPrompt(payload);
  } else {
    updateComposerDraft(payload.prompt);
    if (payload.sendImmediately) void sendMessage();
  }
  if (!payload.sendImmediately) focusConversationComposer();
}

async function saveWebnovelOnboarding(
  payload: import("./composables/useWebnovelOnboardingExecution").WebnovelOnboardingExecutionInput
): Promise<void> {
  if (webnovelOnboardingExecuting.value) return;
  webnovelOnboardingExecuting.value = true;
  try {
    const { runWebnovelOnboardingExecution } =
      await import("./composables/useWebnovelOnboardingExecution");
    await runWebnovelOnboardingExecution(payload, {
      navigation: {
        isSettingsOpen: () => currentView.value === "settings",
        closeSettings: featureHost.closeSettings,
        showConversation: featureHost.showConversation
      },
      books: {
        activeBookId: (type) =>
          onboardingActiveBook.value?.workspaceType === type
            ? onboardingActiveBook.value.bookId
            : null,
        async openBook(bookId, workspaceType) {
          if (workspaceType === "long") return openLongBook(bookId);
          const targetId = resolvePreferredBookResourceId(
            catalogProjection.value ?? undefined,
            bookId
          );
          const target = targetId
            ? findResourceNodeIn(resourceTreeSections.value, targetId)
            : null;
          if (!target) throw new Error("找不到所选作品的工作区入口。");
          await selectResource(target);
        },
        refreshCatalog: loadCatalogSnapshot,
        refreshLongBooks: loadLongBookList
      },
      conversation: {
        longWorkspaceActive: () => activeLongBookId.value !== null,
        drainConversationRegistry: conversationRuntimeRegistry.drain,
        updateLongDraft: updateLongComposerDraft,
        updateShortDraft: updateComposerDraft,
        sendLongMessage,
        sendShortMessage: sendMessage,
        focusComposer: focusConversationComposer
      },
      ui: {
        closeDialog: () => (webnovelOnboardingOpen.value = false),
        onSaved: (mode) =>
          mode === "create-book"
            ? openCreateBookFromWorkflowHub()
            : (webnovelOnboardingOpen.value = mode === "hub")
      }
    });
  } finally {
    webnovelOnboardingExecuting.value = false;
  }
}

const shortAgentActivityResourceId = computed(
  () =>
    resourceTreeLookup.value.resourceIdByDocumentId.get(
      activeAgentDocument.value.id
    ) ??
    (activeCreationResourceId.value || selectedResourceId.value)
);
const longAgentActivityResourceId = computed(() => {
  const bookId = activeLongBookId.value;
  const index = activeLongWorkspaceIndex.value;
  const selection = activeLongSelection.value;
  if (bookId && index && selection) {
    const preferred = preferredLongResourceIdForSelection(
      bookId,
      index,
      selection
    );
    if (preferred && resourceTreeLookup.value.nodeById.has(preferred)) {
      return preferred;
    }
  }
  return selectedResourceId.value;
});
const currentAgentActivityView = useCurrentAgentActivityView({
  activeFeature,
  shortResourceId: shortAgentActivityResourceId,
  longResourceId: longAgentActivityResourceId,
  shortConversation: activeConversation,
  shortContext: writingConversationContext,
  longConversation: activeLongConversation,
  longProfile: activeLongAgentProfile,
  longBook: activeLongBookSummary,
  longSelection: activeLongSelection,
  longRoot: activeLongAgentRoot
});
const activityContext = computed(() => ({
  documents: documents.value,
  resourceTree: resourceTreeLookup.value,
  workspaceAgents: workspaceAgentSettings.value,
  longAgents: longAgentSettings.value,
  libraryAgents: libraryAgentSettings.value,
  longBooks: longBooks.value
}));
const agentActivity = useAgentActivityCoordinator({
  controllers: conversationControllers,
  scopesByKey: conversationScopesByKey,
  registryRevision: controllerRegistryRevision,
  currentView: currentAgentActivityView,
  resolveDescriptor: (conversationKey) =>
    resolveAgentActivityDescriptor(conversationKey, activityContext.value),
  async navigate(item) {
    const node = resolveAgentActivityNavigationNode(
      item,
      activityContext.value
    );
    if (!node) return "missing";
    leftSidebar.value?.preferCenteredReveal();
    const selection = node.longWorkspaceSelection;
    const openCard =
      selection?.key.startsWith("chapter:") &&
      (item.chapterCardView === "card" ||
        parseLongAgentActivityKey(item.conversationKey)?.root ===
          "plot_design");
    await selectResource(
      openCard && selection
        ? {
            ...node,
            longWorkspaceSelection: { ...selection, preferredRole: "card" }
          }
        : node
    );
    const navigated =
      selectedResourceId.value === node.id ||
      (item.chapterCardId !== undefined &&
        activeLongSelection.value?.chapterCardId === item.chapterCardId);
    if (navigated) await leftSidebar.value?.revealSelection();
    else leftSidebar.value?.preferCenteredReveal(false);
    return navigated ? "navigated" : "blocked";
  },
  notifications: uiMessage
});
provide(AGENT_ACTIVITY_CONTEXT_KEY, agentActivity.context);
const catalogManuscriptFormatting = useCatalogManuscriptFormatting({
  documents,
  drafts: editorDrafts,
  ensureLoaded: async (documentIds) =>
    catalogDocumentLoader.ensureLoaded(documentIds),
  isWriteBlocked: (targets) =>
    saveConflict.value !== null ||
    savingDocumentIds.value.size > 0 ||
    targets.some(
      (document) =>
        document.readOnly ||
        acceptingAgentEditDocumentIds.value.has(document.id) ||
        (document.workspaceId !== undefined &&
          acceptingAgentEditWorkspaceIds.value.has(document.workspaceId))
    ),
  stage: stageEditorDrafts,
  scheduleAutoSave: scheduleEditorAutoSave
});
const activeEditorEntrySearchItems = computed(() =>
  editorEntrySearchSources(liveWorkspaceDocuments.value, activeDocument.value)
);
const writingEditorViewModel = computed(() => ({
  document: activeDocument.value,
  resourceId: selectedResourceId.value,
  draftState: activeEditorDraft.value,
  locateReference: editorReferenceNavigation.value,
  locked: editorLocked.value,
  lockedLabel: editorLockedLabel.value,
  saving: editorSaving.value,
  manualSaving: manualSavingDocumentIds.value.has(activeDocument.value.id),
  formatAllPending: catalogManuscriptFormatting.pending.value,
  autoSaveEnabled: editorAutoSaveEnabled.value,
  defaultViewMode: generalSettings.value.defaultTextViewMode,
  boundToCurrentBook: activeLibraryBoundToBook.value,
  sectionTabs: activeEditorSectionTabs.value,
  activeSectionId: activeEditorSectionId.value,
  sectionTabsLabel: editorSectionTabsLabel.value,
  canCreateSection: canCreateEditorSection.value,
  createSectionLabel: editorCreateSectionLabel.value,
  showDeleteSection: showEditorDeleteSection.value,
  canDeleteSection: canDeleteEditorSection.value,
  deleteSectionLabel: editorDeleteSectionLabel.value,
  entrySearchItems: activeEditorEntrySearchItems.value
}));
const fusionWritingEditorViewModel = computed(() => {
  const target = fusionEditorTarget.value;
  if (!target || target.projectType === "long" || !target.documentId)
    return null;
  const source = documentById.value.get(target.documentId);
  if (!source || source.workspaceId !== target.bookId) return null;
  const document = liveDocument(source);
  const draftState = editorDrafts.value[source.id];
  return {
    ...writingEditorViewModel.value,
    document,
    resourceId: resourceIdForDocumentId(source.id) ?? source.id,
    draftState,
    locateReference: undefined,
    locked:
      source.readOnly === true ||
      acceptingAgentEditDocumentIds.value.has(source.id) ||
      acceptingAgentEditWorkspaceIds.value.has(target.bookId),
    lockedLabel: editorLockedLabel.value,
    manualSaving: manualSavingDocumentIds.value.has(source.id),
    boundToCurrentBook: false,
    sectionTabs: [],
    activeSectionId: undefined,
    canCreateSection: false,
    showDeleteSection: false,
    canDeleteSection: false,
    entrySearchItems: editorEntrySearchSources(
      liveWorkspaceDocuments.value,
      document
    )
  };
});
function prepareLibraryProjectsForDuplicate(
  libraryIds: ReadonlySet<string>,
  operation: "duplicate" | "export" = "duplicate"
): Promise<boolean> {
  return prepareLibraryProjects(
    { documents, editorDrafts, saveConflict },
    { drainEditorSaves, cancelEditorAutoSave, persistEditorDocument },
    libraryIds,
    operation
  );
}

function selectEditorSection(sectionId: string): void {
  if (editorShowsCharacterItemTabs.value) {
    void selectCharacterItemTab(sectionId);
    return;
  }
  void selectExpertSection(sectionId);
}

function createEditorSection(): void {
  if (editorShowsCharacterItemTabs.value) {
    addCharacterItemFromEditor();
    return;
  }
  void addExpertSectionFromEditor();
}

function deleteEditorSection(): void {
  if (editorShowsCharacterItemTabs.value) {
    deleteCharacterItemFromEditor();
    return;
  }
  removeExpertSectionFromEditor();
}
function closeShortStructureDialog(): void {
  if (!catalogMutationPending.value) closePlotStructureDialog();
}
function disposeLibraryConversation(
  domain: "material" | "skill",
  libraryId: string
): void {
  const key = `library:${domain}:${libraryId}`;
  conversationStore.removeController(key);
  removeAgentRunPreferences(key);
}
async function refreshImportedCatalog(): Promise<void> {
  await featureHost.loadWorkspaceDirectory();
  await loadCatalogSnapshot();
}
async function openExistingSource() {
  if (document.documentElement.dataset.writing === "web")
    return featureHost.openSettings("directory");
  return openExistingLongBook();
}
async function handleResourceAction(
  payload: ResourceSectionActionPayload
): Promise<void> {
  if (
    document.documentElement.dataset.writing === "web" &&
    ["choose-open-book", "open-long-book", "import"].includes(payload.action)
  ) {
    await featureHost.openSettings("directory");
    return;
  }
  if (
    payload.domain === "creation" &&
    (payload.action === "choose-open-book" ||
      payload.action === "choose-import-book")
  ) {
    if (!window.maomaoxiezuo) {
      uiMessage.warning(t("browserPreviewsCannotOpenLocalWorksUseTheDesktop"));
      return;
    }
    bookTransferDialogMode.value =
      payload.action === "choose-open-book" ? "open" : "import";
    return;
  }

  if (
    payload.domain === "creation" &&
    payload.action === "refresh-long-books"
  ) {
    if (!resolveLongWorkspaceApi()) {
      uiMessage.warning(
        t("browserPreviewsCannotRefreshLocalNovelsUseTheDesktop")
      );
      return;
    }
    await loadLongBookList({ notify: true, force: true });
    if (!longCatalogLoadError.value) {
      uiMessage.success(t("novelListRefreshed"));
    }
    return;
  }

  if (payload.domain === "creation" && payload.action === "open-long-book") {
    await openExistingLongBook();
    return;
  }

  if (
    payload.domain === "creation" &&
    payload.action === "import-continuation-long-book"
  ) {
    await chooseContinuationImportSource();
    return;
  }

  if (
    payload.domain === "creation" &&
    payload.action === "import-portable-long-book"
  ) {
    await importPortableLongBook();
    return;
  }

  if (
    payload.domain === "creation" &&
    (payload.action === "create" || payload.action === "create-from-template")
  ) {
    openCreateBookDialog(payload.action === "create-from-template");
    return;
  }

  if (
    (payload.action === "create" || payload.action === "create-entry") &&
    (payload.domain === "material" || payload.domain === "skill")
  ) {
    openLibraryCreation(payload.domain, payload.action === "create-entry");
    return;
  }

  if (
    payload.action === "create-group" &&
    (payload.domain === "material" || payload.domain === "skill")
  ) {
    if (!window.maomaoxiezuo) {
      uiMessage.warning(
        t("browserPreviewsCannotCreateLocalGroupsUseTheDesktop")
      );
      return;
    }
    libraryGroupDialog.value = { domain: payload.domain };
    return;
  }

  if (
    payload.action === "import-library-package" &&
    (payload.domain === "material" || payload.domain === "skill")
  ) {
    libraryPackage.openImport(payload.domain);
    return;
  }

  if (payload.action === "import-external-library") {
    if (payload.domain !== "creation")
      externalLibraryImport.open(payload.domain);
    return;
  }

  if (payload.action === "import") {
    const { openCatalogProjectAction } =
      await import("./composables/catalogProjectActions");
    await openCatalogProjectAction(
      payload.domain === "creation" ? "book" : payload.domain,
      {
        api: window.maomaoxiezuo,
        pending: catalogMutationPending,
        refresh: refreshImportedCatalog,
        select: async (opened) => {
          const targetResourceId =
            opened.domain === "book"
              ? resolvePreferredBookResourceId(
                  catalogProjection.value ?? undefined,
                  opened.id
                )
              : documents.value.find(
                  (document) => document.libraryId === opened.id
                )?.id;
          if (targetResourceId) {
            const targetNode = findResourceNodeIn(
              resourceTreeSections.value,
              targetResourceId
            );
            if (targetNode) await selectResource(targetNode);
          }
        }
      }
    );
    return;
  }

  uiMessage.info(t("thisResourceActionIsTemporarilyUnavailable"));
}

function handleBookTransferSelect(action: BookTransferAction): void {
  bookTransferDialogMode.value = null;
  void handleResourceAction({
    domain: "creation",
    action: action === "open-book" ? "import" : action
  });
}

function findCatalogLibrary(domain: "material" | "skill", libraryId: string) {
  return domain === "material"
    ? catalogSnapshot.value?.materials.find(
        (library) => library.id === libraryId
      )
    : catalogSnapshot.value?.skills.find((library) => library.id === libraryId);
}

function advanceLibraryDraftProjectRevision(
  domain: "material" | "skill",
  libraryId: string,
  expectedProjectRevision: number | undefined
): void {
  const projectRevision = findCatalogLibrary(
    domain,
    libraryId
  )?.projectRevision;
  if (
    projectRevision === undefined ||
    expectedProjectRevision === undefined ||
    projectRevision !== expectedProjectRevision
  ) {
    return;
  }
  const documentIds = new Set(
    documents.value
      .filter(
        (document) =>
          document.domain === domain && document.libraryId === libraryId
      )
      .map((document) => document.id)
  );
  editorDrafts.value = Object.fromEntries(
    Object.entries(editorDrafts.value).map(([documentId, draft]) => [
      documentId,
      documentIds.has(documentId) && draft.dirty
        ? {
            ...draft,
            recoveryUpdatedAt: nextDraftRecoveryTimestamp(),
            baseProjectRevision: projectRevision
          }
        : draft
    ])
  );
}

function applyDefaultApprovalMode(permissionMode: GeneralPermissionMode): void {
  conversationRuntimeRegistry.applyDefaultApprovalMode(permissionMode);
}

function stageEditorDrafts(
  payloads: readonly {
    id: string;
    title: string;
    content: string;
  }[]
): void {
  const persistedById = new Map(
    documents.value.map((document) => [document.id, document])
  );
  const nextDrafts = { ...editorDrafts.value };
  for (const payload of payloads) {
    const persisted = persistedById.get(payload.id);
    const existingDraft = nextDrafts[payload.id];
    nextDrafts[payload.id] = {
      title: payload.title,
      content: payload.content,
      dirty: true,
      recoveryUpdatedAt: nextDraftRecoveryTimestamp(),
      ...(existingDraft?.baseRevision
        ? { baseRevision: existingDraft.baseRevision }
        : persisted
          ? {
              baseRevision: createShortWorkspaceContentRevision(
                persisted.content
              )
            }
          : {}),
      ...(existingDraft?.baseProjectRevision !== undefined
        ? { baseProjectRevision: existingDraft.baseProjectRevision }
        : persisted?.catalogProjectRevision === undefined
          ? {}
          : { baseProjectRevision: persisted.catalogProjectRevision })
    };
  }
  editorDrafts.value = nextDrafts;
}

function stageEditorDraft(payload: {
  id: string;
  title: string;
  content: string;
}): void {
  stageEditorDrafts([payload]);
}

function handleLiveDocumentChange(rawPayload: {
  id: string;
  title: string;
  content: string;
}): void {
  stageEditorDraft(rawPayload);
  scheduleEditorAutoSave(rawPayload.id);
}

function handleFormatAllBodies(): void {
  const document = activeDocument.value;
  if (
    !document.workspaceId ||
    document.draftFileKind !== "body" ||
    (document.workspaceType !== "short" && document.workspaceType !== "script")
  )
    return;
  void catalogManuscriptFormatting.formatAll(
    document.workspaceId,
    document.workspaceType,
    generalSettings.value.bodyTextFormats[document.workspaceType]
  );
}

const approvalNavigation = useLazyApprovalNavigationCoordinator({
  context: {
    catalog: {
      documents: () => documents.value,
      documentById: (documentId) => documentById.value.get(documentId),
      draftDirectoryForWorkspace: (workspaceId) =>
        catalogProjection.value?.draftDirectories.find(
          (candidate) => candidate.workspaceId === workspaceId
        ),
      draftFileDocument,
      refresh: loadCatalogSnapshot
    },
    resources: {
      resourceIdForDocumentId,
      node: resourceNode,
      libraryNode: (libraryId) =>
        findResourceNodeWhere(
          (node) =>
            node.catalogNodeType === "library" && node.libraryId === libraryId
        ),
      draftSectionResourceId: resolveDraftSectionResourceId,
      select: selectResource,
      selectedResourceId: () => selectedResourceId.value,
      documentForResourceId,
      preferredLongResourceId: preferredLongResourceIdForSelection,
      longNavigationResourceId: longNavigationNodeId,
      longBookResourceId,
      setSelectedResourceId: (resourceId) => {
        selectedResourceId.value = resourceId;
      }
    },
    longWorkspace: {
      activeBookId: () => activeLongBookId.value,
      activeBookSummary: () => activeLongBookSummary.value,
      workspaceIndex: () => activeLongWorkspaceIndex.value,
      editor: () => longWorkspaceEditor.value,
      saveEditorBeforeLeaving: saveActiveLongEditorBeforeLeaving,
      saveActiveEditorChanges: saveActiveLongEditorChanges,
      async openBook(bookId) {
        await openLongBook(bookId);
      },
      refresh: refreshActiveLongWorkspace,
      selectFile: selectLongWorkspaceFile,
      async resolveNavigation(target, summary, index) {
        const { resolveLongApprovalNavigation } =
          await import("./utils/approvalNavigation");
        return resolveLongApprovalNavigation(target, summary, index);
      }
    },
    view: {
      selectExpertSection(directoryId, sectionId) {
        selectedExpertSectionIds.value = {
          ...selectedExpertSectionIds.value,
          [directoryId]: sectionId
        };
      },
      selectDraftFile(directoryId, fileKind) {
        selectedDraftFileKinds.value = {
          ...selectedDraftFileKinds.value,
          [directoryId]: fileKind
        };
      },
      showConversation: featureHost.showConversation,
      expandRightPane() {
        revealTextPane();
      },
      afterUpdate: nextTick,
      info: (message) => uiMessage.info(message)
    }
  },
  notifications: uiMessage
});

const navigateToApprovalTarget = approvalNavigation.navigateToTarget;
const storyBlockT = createScopedTranslator("extras.storyBlockLibrary");
const storyBlockPack = shallowRef<{ packId: string; token: number }>();
const pendingFusionPack = shallowRef<{
  packId: string;
  packRevision: number;
  blockIds?: string[];
}>();
const pendingOfficialFusionBlock = shallowRef<PlotFusionBlock>();
const fusionPackDialog = shallowRef<{
  packId: string;
  packRevision: number;
  title: string;
  blockCount: number;
  blockIds?: string[];
}>();
const fusionPackBusy = ref(false);
const fusionBooks = computed(() => [
  ...(catalogSnapshot.value?.books ?? []).map((book) => ({
    projectType: book.bookType,
    projectId: book.id,
    title: book.title
  })),
  ...longBooks.value.map((book) => ({
    projectType: "long" as const,
    projectId: book.id,
    title: book.title
  }))
]);
const adaptationPackDialog = shallowRef<StoryBlockPackSummary>();
const adaptationPackBusy = ref(false);
let storyBlockLaunchToken = 0;
async function openStoryBlockPack(packId: string) {
  await featureHost.openWorkspaceDialog("story-block-library");
  if (activeFeature.value === "story-block-library")
    storyBlockPack.value = { packId, token: ++storyBlockLaunchToken };
}
async function addFusionBlocksToBook(
  book: BookPlotFusionBookRef,
  selected: readonly PlotFusionBlock[],
  openFusion = true
): Promise<boolean> {
  const fusionApi = desktopApi.value?.bookPlotFusion;
  if (!fusionApi || !selected.length) {
    uiMessage.warning(storyBlockT("fusionUnavailable"));
    return false;
  }
  try {
    const current = await fusionApi.getState({ book });
    const blocks = { ...current.blocks };
    const existingIds = new Set(Object.keys(blocks));
    const additions = selected.filter(
      ({ blockId }) => !existingIds.has(blockId)
    );
    additions.forEach((block) => {
      blocks[block.blockId] = block;
    });
    const tree = [
      ...current.tree,
      ...additions.map((block, index) => ({
        nodeId: `fusion_${crypto.randomUUID().replaceAll("-", "")}`,
        blockId: block.blockId,
        parentId: null,
        order:
          current.tree.filter(({ parentId }) => parentId === null).length +
          index,
        relation: "sequence" as const,
        enabled: true,
        rawTextOverride: "inherit" as const,
        styleAnchor: false,
        instruction: "",
        targetLinks: []
      }))
    ];
    if (additions.length) {
      const saved = await fusionApi.updateState({
        book,
        expectedRevision: current.revision,
        patch: { blocks, tree }
      });
      void prefetchAddedReferences(fusionApi, current, saved);
    }
    await loadCatalogSnapshot();
    if (openFusion) await openBookPlotFusion(book.projectId);
    return true;
  } catch {
    uiMessage.error(storyBlockT("fusionUnavailable"));
    return false;
  }
}
async function addStoryBlockPackToBook(
  book: BookPlotFusionBookRef,
  input: { packId: string; packRevision: number; blockIds?: string[] }
): Promise<boolean> {
  const sourceApi = desktopApi.value?.plotFusion;
  if (!sourceApi) {
    uiMessage.warning(storyBlockT("fusionUnavailable"));
    return false;
  }
  try {
    const result = await sourceApi.listChapters({
      kind: "story_block_pack",
      packId: input.packId
    });
    const selected = (result.blocks ?? []).filter(
      (block) => !input.blockIds || input.blockIds.includes(block.blockId)
    );
    return await addFusionBlocksToBook(book, selected);
  } catch {
    uiMessage.error(storyBlockT("fusionUnavailable"));
    return false;
  }
}
function fuseOfficialReferenceBlock(block: PlotFusionBlock) {
  pendingOfficialFusionBlock.value = block;
  openCreateBookDialog(false, "plot-fusion");
}
async function adaptOfficialReferenceBlock(block: PlotFusionBlock) {
  const api = window.maomaoxiezuo;
  if (!api || adaptationPackBusy.value) return;
  adaptationPackBusy.value = true;
  try {
    const book = await api.catalog.createScriptBook({
      title: `${block.title}剧本`.slice(0, 300),
      genre: "其他"
    });
    if (!book) return;
    if (
      !(await addFusionBlocksToBook(
        { projectType: "script", projectId: book.id },
        [block],
        false
      ))
    )
      return;
    await api.catalog.prepareScriptAdaptation({ bookId: book.id });
    await transformationWorkspace.openTarget({
      kind: "script",
      bookId: book.id,
      title: book.title
    });
  } catch (error) {
    uiMessage.error(formatError(error, "创建改编剧本失败"));
  } finally {
    adaptationPackBusy.value = false;
  }
}

function fuseStoryBlockPack(input: {
  packId: string;
  packRevision: number;
  packTitle: string;
  blockCount: number;
  blockIds?: string[];
}) {
  fusionPackDialog.value = {
    packId: input.packId,
    packRevision: input.packRevision,
    title: input.packTitle,
    blockCount: input.blockCount,
    ...(input.blockIds ? { blockIds: input.blockIds } : {})
  };
}
function createFusionBookFromPack() {
  const input = fusionPackDialog.value;
  if (!input) return;
  pendingFusionPack.value = {
    packId: input.packId,
    packRevision: input.packRevision,
    ...(input.blockIds ? { blockIds: input.blockIds } : {})
  };
  fusionPackDialog.value = undefined;
  openCreateBookDialog(false, "plot-fusion");
}
async function addFusionPackToExistingBook(
  book: BookPlotFusionBookRef
): Promise<void> {
  const input = fusionPackDialog.value;
  if (!input || fusionPackBusy.value) return;
  fusionPackBusy.value = true;
  try {
    const { title: _title, blockCount: _blockCount, ...packInput } = input;
    if (await addStoryBlockPackToBook(book, packInput))
      fusionPackDialog.value = undefined;
  } finally {
    fusionPackBusy.value = false;
  }
}
function adaptStoryBlockPack(pack: StoryBlockPackSummary) {
  adaptationPackDialog.value = pack;
}
async function createCommercialScript(title: string) {
  const pack = adaptationPackDialog.value;
  const api = window.maomaoxiezuo;
  if (!pack || !api || adaptationPackBusy.value) return;
  adaptationPackBusy.value = true;
  try {
    const book = await api.catalog.createScriptBook({
      title,
      genre: "其他",
      adaptation: {
        source: {
          storyBlockPackId: pack.packId,
          title: pack.title.slice(0, 300),
          ...(pack.supplementaryLongBookId
            ? { bookId: pack.supplementaryLongBookId }
            : {})
        },
        planningNotes: ""
      }
    });
    if (!book) return;
    const opened = await transformationWorkspace.openTarget({
      kind: "script",
      bookId: book.id,
      title: book.title
    });
    if (!opened) {
      uiMessage.warning("剧本已创建，当前页面未切换。可从作品目录打开该剧本。");
      return;
    }
    adaptationPackDialog.value = undefined;
    uiMessage.success("商业剧本已创建并打开");
  } catch (error) {
    uiMessage.error(formatError(error, "创建商业剧本失败"));
  } finally {
    adaptationPackBusy.value = false;
  }
}
async function openPackBoundScript(
  book: import("@maomaoxiezuo/contracts").ScriptBook
) {
  const api = window.maomaoxiezuo;
  if (!api || adaptationPackBusy.value) return;
  adaptationPackBusy.value = true;
  try {
    await api.catalog.prepareScriptAdaptation({ bookId: book.id });
    const opened = await transformationWorkspace.openTarget({
      kind: "script",
      bookId: book.id,
      title: book.title
    });
    if (!opened) return;
    adaptationPackDialog.value = undefined;
  } catch (error) {
    uiMessage.error(formatError(error, "打开改编剧本失败"));
  } finally {
    adaptationPackBusy.value = false;
  }
}
const storyBlockLibraryApi = computed(
  () => desktopApi.value?.storyBlockLibrary
);
const decompositionWorkspace = createDecompositionWorkspaceBridge({
  loadCatalog: loadCatalogSnapshot,
  loadBooks: () => loadLongBookList({ force: true }),
  refreshBook: refreshLongWorkspaceAfterBackgroundWrite,
  activeBookId: activeLongBookId,
  workspaceIndex: activeLongWorkspaceIndex,
  navigate: navigateToApprovalTarget,
  find: findResourceNodeWhere,
  select: selectResource,
  documentForResourceId,
  openStoryBlockPack,
  unavailable: () => uiMessage.warning(t("theTargetEntryNoLongerExists"))
});
const creationBar = ref<InstanceType<typeof WorkspaceCreationActions>>();
const creationBook = computed(() => {
  if (!desktopApi.value?.longBookDecomposition) return undefined;
  if (activeFeature.value === "long-workspace" && activeLongBookSummary.value) {
    const { id, title } = activeLongBookSummary.value;
    return { id, title, kind: "long" as const, linked: false };
  }
  const doc = activeDocument.value;
  if (
    activeFeature.value !== "conversation" ||
    doc.domain !== "creation" ||
    !doc.workspaceId
  )
    return undefined;
  const book = catalogSnapshot.value?.books.find(
    (item) => item.id === doc.workspaceId
  );
  if (book)
    return {
      id: book.id,
      title: book.title,
      kind: book.bookType,
      linked: book.bookType === "script" && Boolean(book.adaptationSource)
    };
  return undefined;
});
const { relatedScripts, lookingUp, lookupFailed, lookup } =
  useRelatedScreenplays(
    creationBook,
    () =>
      (catalogSnapshot.value?.books ?? []).filter(
        (book) => book.bookType === "script"
      ),
    () => desktopApi.value!.longBookDecomposition.listJobs()
  );
async function chooseShortAdaptation(id: string) {
  if (creationBook.value?.id !== id || inFusion.value) {
    await openExternalTarget({ kind: "short", id });
    await nextTick();
  }
  if (creationBook.value?.id === id && !inFusion.value)
    creationBar.value?.choose();
}
const guideBookId = ref("");
const {
  scriptLocations,
  treeVisit,
  inFusion,
  showCreationActions,
  returnTitle,
  openAnalysis,
  openScreenplay,
  returnToWriting,
  selectFromSidebar
} = useWritingReturn({
  creationBook,
  activeDocument,
  selectedResourceId,
  activeLongSelection,
  isLongWorkspaceActive,
  documentForResourceId,
  findResourceNodeWhere,
  resourceNode,
  trySelectResource,
  inAnalysis: () => activeFeature.value === "long-book-decomposition",
  capture: () => longWorkspaceEditor.value?.captureNavigationSelection(),
  unavailable: () => uiMessage.warning(t("theTargetEntryNoLongerExists"))
});
function toggleScriptGuide() {
  const book = creationBook.value;
  if (!book || book.kind !== "script") return;
  if (
    generalSettings.value.workspacePaneLayout === "editor-agent" &&
    rightCollapsed.value
  ) {
    layoutStore.setPaneCollapsed("right", false);
    guideBookId.value = book.id;
  } else guideBookId.value = guideBookId.value === book.id ? "" : book.id;
}
function startAdaptationAnalysis() {
  const book = creationBook.value;
  if (!book) return;
  if (
    book.kind === "short" &&
    documents.value.some(
      (doc) =>
        doc.workspaceId === book.id &&
        (editorDrafts.value[doc.id]?.dirty ||
          savingDocumentIds.value.has(doc.id))
    )
  )
    return uiMessage.warning(
      createScopedTranslator("workspace.scriptAdaptation")("saveFirst")
    );
  void openAnalysis(() =>
    featureHost.openWorkspaceDialog(
      "long-book-decomposition",
      "adaptation-import",
      book.kind === "script" ? undefined : book.id
    )
  );
}
function resumeScreenplay(id: string) {
  const script = relatedScripts.value.find((item) => item.id === id);
  if (!script) return uiMessage.warning(t("theTargetEntryNoLongerExists"));
  void openScreenplay(id, creationBook.value?.id, () =>
    transformationWorkspace.openTarget({
      kind: "script",
      bookId: id,
      title: script.title
    })
  );
}
function openFusion() {
  const projectId = creationBook.value?.id;
  if (projectId) {
    void openBookPlotFusion(projectId);
    return;
  }
  openCreateBookDialog(false, "plot-fusion");
}

// The long workspace can still be loading its lazy component on a cold open.
let pendingPlanningFocus: string | undefined;
function focusPlanningDraft() {
  if (!pendingPlanningFocus) return;
  const current = activeLongConversation.value;
  if (
    !isLongWorkspaceActive.value ||
    current?.sessionId.value !== pendingPlanningFocus ||
    current.conversationRole.value !== "planning" ||
    !current.draft.value
  ) {
    pendingPlanningFocus = undefined;
    return;
  }
  const field = document.querySelector<HTMLTextAreaElement>(
    ".long-agent-column .composer textarea"
  );
  if (!field) return;
  pendingPlanningFocus = undefined;
  field.focus();
}
const transformationWorkspace = createTransformationWorkspaceBridge({
  reserveNavigation: () => {
    const feature = activeFeature.value;
    const current = reserveNavigation();
    return () => current() && feature === activeFeature.value;
  },
  previous: (id) => scriptLocations.get(id),
  loadCatalog: loadCatalogSnapshot,
  loadLongBooks: () => loadLongBookList({ force: true }),
  find: findResourceNodeWhere,
  select: trySelectResource,
  documentForResourceId,
  unavailable: () => uiMessage.warning(t("theTargetEntryNoLongerExists"))
});

const scriptAdaptation = createScriptAdaptationHandoff({
  api: () => window.maomaoxiezuo,
  source: (bookId) => longBooks.value.find((book) => book.id === bookId),
  conversation: (bookId) => {
    const conversation = conversationForKey(
      roleConversationKey(longConversationKey(bookId, "draft"), "drafting"),
      `long:${bookId}:drafting`
    );
    return conversation
      ? {
          sessionId: conversation.sessionId.value,
          busy: conversation.isBusy.value,
          pendingReview: conversation.hasPendingEditReview.value,
          teamMode: conversation.agentTeamMode.value,
          messages: conversation.messages.value,
          cloudSkillIds: selectedCloudSkillIds(conversation.sessionId.value)
        }
      : undefined;
  },
  saveSource: (bookId) =>
    activeLongBookId.value === bookId
      ? saveActiveLongEditorChanges()
      : Promise.resolve(true),
  teamCatalogChanged: (catalog) =>
    settingsStore.markLoaded("agentTeams", catalog),
  open: async (book) => {
    const opened = await openScreenplay(
      book.id,
      book.adaptationSource?.bookId,
      () =>
        transformationWorkspace.openTarget(
          { kind: "script", bookId: book.id, title: book.title },
          "outline"
        )
    );
    if (!opened) return false;
    await nextTick();
    await conversationRuntimeRegistry.drain();
    return (
      !isLongWorkspaceActive.value &&
      activeDocument.value.workspaceId === book.id
    );
  },
  resume: async (bookId, task) => {
    const conversation = activeConversation.value;
    const inScript = () =>
      !isLongWorkspaceActive.value &&
      activeDocument.value.workspaceType === "script" &&
      activeDocument.value.workspaceId === bookId &&
      activeConversation.value === conversation;
    if (
      !inScript() ||
      !(await openShortRoleConversation("drafting")) ||
      !inScript()
    )
      return;
    const session = conversation.sessionId.value;
    const current = () =>
      inScript() &&
      conversation.sessionId.value === session &&
      conversation.conversationRole.value === "drafting";
    // An explicit writing handoff is a separate turn. Do not borrow or clear
    // a partially composed request (including references) in the target chat.
    const run = await conversation.followUps.dispatchIfIdle(task, current);
    if (!run && current())
      uiMessage.warning(
        createScopedTranslator("workspace.scriptAdaptation")("handoffPaused")
      );
  },
  warn: (message) => uiMessage.warning(message),
  success: (message) => uiMessage.success(message)
});
const scriptAdaptationRequests = createScriptAdaptationRequests({
  source: () => {
    const bookId = activeLongBookId.value;
    const conversation = activeLongConversation.value;
    return activeFeature.value === "long-workspace" && bookId && conversation
      ? { bookId, conversation }
      : undefined;
  },
  start: scriptAdaptation.start,
  warn: (error) =>
    uiMessage.warning(
      formatError(
        error,
        createScopedTranslator("workspace.scriptAdaptation")("failed")
      )
    )
});
async function handleLongBookMenuAction(
  payload: LongBookResourceNodeActionPayload
): Promise<void> {
  if (payload.action !== "adapt-script") return handleLongBookAction(payload);
  const bookId = payload.node.longBookId;
  if (
    activeLongBookId.value !== bookId ||
    !isLongWorkspaceActive.value ||
    inFusion.value
  ) {
    if (!(await decompositionWorkspace.openLongBook(bookId))) return;
    await nextTick();
    await conversationRuntimeRegistry.drain();
    if (activeLongBookId.value !== bookId || !isLongWorkspaceActive.value)
      return;
  }
  creationBar.value?.choose();
}

async function handleUnifiedLongBookAction(
  payload: LongBookResourceNodeActionPayload
): Promise<void> {
  if (payload.action !== "bind-skill" && payload.action !== "bind-material") {
    await handleLongBookMenuAction(payload);
    return;
  }
  await handleLongBookAction(payload);
  const summary = activeLongBookSummary.value;
  if (
    !summary ||
    summary.id !== payload.node.longBookId ||
    !longBindingsDialogMode.value
  )
    return;
  bookBindingsTarget.value = {
    bookId: summary.id,
    title: summary.title,
    workspaceType: "long",
    initialSkills: summary.linkedSkillIdsByKind,
    initialMaterials: summary.linkedMaterialIdsByKind,
    saveLibraries: async (change) => {
      let saved = false;
      await handleLongBookAction(payload);
      await updateLongBookBindings({
        ...change,
        linkedResourceStageScopes: summary.linkedResourceStageScopes ?? {
          materials: {},
          skills: {}
        },
        onSaved: () => {
          saved = true;
        }
      });
      if (!saved) throw new Error(bindingsT("failed"));
    },
    close: () => {
      bookBindingsTarget.value = null;
      closeLongBookBindingsDialog();
    }
  };
}

const writingContinuation = createDecompositionWritingContinuation({
  api: () => window.maomaoxiezuo,
  async openOriginal(bookId) {
    const opened = await decompositionWorkspace.openLongBook(bookId);
    await nextTick();
    if (opened) await conversationRuntimeRegistry.drain();
    return opened;
  },
  async openTarget(target) {
    await transformationWorkspace.openTarget(target);
    await nextTick();
    await conversationRuntimeRegistry.drain();
  },
  async adapt(bookId, options) {
    await loadLongBookList({ force: true });
    conversationForKey(
      roleConversationKey(longConversationKey(bookId, "draft"), "drafting"),
      `long:${bookId}:drafting`
    );
    await conversationRuntimeRegistry.drain();
    await scriptAdaptation.start(bookId, { ...options, teamMode: "normal" });
  },
  async decompose(source, kind) {
    if (source) {
      const controller = await longBookDecompositionFeature.ensureLoaded();
      await controller.loadSavedSource(source.sourceId);
      controller.job.value = null;
      controller.entryWritingIntent.value =
        kind === "screenplay_adaptation"
          ? "screenplay_adaptation"
          : "continuation";
    }
    await featureHost.openWorkspaceDialog("long-book-decomposition");
  },
  warn: (error) =>
    uiMessage.warning(
      formatError(
        error,
        createScopedTranslator("workspace.scriptAdaptation")("failed")
      )
    )
});
async function prepareEditorEntrySearch(): Promise<void> {
  await ensureCatalogDocumentsLoaded(
    editorEntrySearchDocuments(
      liveWorkspaceDocuments.value,
      activeDocument.value
    )
  );
}

const shortPolishActions = useWebnovelPolishActions({
  book: () => {
    const document = activeDocument.value;
    return document.domain === "creation" &&
      document.workspaceId &&
      document.workspaceType
      ? {
          id: document.workspaceId,
          title: document.workspaceTitle ?? document.title,
          workspaceType: document.workspaceType
        }
      : null;
  },
  controller: () => activeConversation.value,
  busy: () =>
    Boolean(
      activeConversation.value.isBusy.value ||
      writingEditorViewModel.value.locked ||
      !writingConversationContext.value.canRewriteHistory
    )
});
const writableBooks = computed<WritableBook[]>(() => [
  ...(catalogSnapshot.value?.books ?? []).map((book) => ({
    id: book.id,
    title: book.title,
    workspaceType: book.bookType
  })),
  ...longBooks.value.map((book) => ({
    id: book.id,
    title: book.title,
    workspaceType: "long" as const
  }))
]);
const activeWritableBookKey = computed(() => {
  const id = activeLongBookId.value ?? activeDocument.value.workspaceId;
  const type = activeLongBookId.value
    ? "long"
    : activeDocument.value.workspaceType;
  const book = writableBooks.value.find(
    (book) => book.id === id && book.workspaceType === type
  );
  return book ? `${book.workspaceType}:${book.id}` : undefined;
});
const activeAdaptationBook = computed(() => {
  const book = catalogSnapshot.value?.books.find(
    ({ id }) => id === writingConversationContext.value.agentBookId
  );
  return book?.bookType === "script" ? book : undefined;
});
const adaptationOriginal = computed(() =>
  longBooks.value.find(
    ({ id }) => id === activeAdaptationBook.value?.adaptationSource?.bookId
  )
);
const adaptationPackAvailable = ref(false);
let adaptationSourceCheck = 0;
watch(
  () =>
    [
      activeAdaptationBook.value?.id,
      activeAdaptationBook.value?.adaptationSource?.storyBlockPackId,
      desktopApi.value
    ] as const,
  async ([, packId, api]) => {
    const request = ++adaptationSourceCheck;
    adaptationPackAvailable.value = false;
    if (!packId || !api?.storyBlockLibrary) return;
    try {
      const packs = await api.storyBlockLibrary.listPacks();
      if (request === adaptationSourceCheck)
        adaptationPackAvailable.value = packs.some(
          (pack) => pack.packId === packId
        );
    } catch {
      if (request === adaptationSourceCheck)
        adaptationPackAvailable.value = false;
    }
  },
  { immediate: true }
);
const adaptationSourceAvailable = computed(
  () =>
    !activeAdaptationBook.value?.adaptationSource ||
    adaptationPackAvailable.value ||
    Boolean(adaptationOriginal.value)
);
const adaptationDirty = computed(() =>
  documents.value.some(
    (document) =>
      document.workspaceId === activeAdaptationBook.value?.id &&
      editorDrafts.value[document.id]?.dirty
  )
);
async function openAdaptationDocument(documentId: string): Promise<void> {
  if (!activeAdaptationBook.value) return;
  const node = findResourceNodeWhere((candidate) => {
    const document = documentForResourceId(candidate.id);
    return (
      document?.workspaceId === activeAdaptationBook.value?.id &&
      document?.catalogDocumentId === documentId
    );
  });
  if (node) await selectResource(node);
  else uiMessage.warning(t("theTargetEntryNoLongerExists"));
}

const disposeLazyApprovalNavigationCoordinator = approvalNavigation.dispose;
async function locateAcceptedEditProposal(input: {
  runId: string;
  proposalId: string;
}): Promise<void> {
  const conversation = isLongWorkspaceActive.value
    ? activeLongConversation.value
    : activeConversation.value;
  const proposal = conversation?.getEditProposal(input.runId, input.proposalId);
  if (!proposal || proposal.status !== "accepted") return;
  const { resolveAgentEditApprovalTarget } =
    await import("./utils/approvalNavigation");
  if (
    !(await navigateToApprovalTarget(resolveAgentEditApprovalTarget(proposal)))
  ) {
    uiMessage.warning(t("theTargetFileOrItsParentEntryNoLonger"));
  }
}

let externalControlBridgeDisposed = false;
let disposeExternalControlBridge: (() => void) | undefined;

function attachWorkspaceExternalControlBridge(): void {
  if (!window.maomaoxiezuo?.externalControl) return;
  void import("./extras/external-control/useExternalControlBridge")
    .then(({ attachExternalControlBridge }) => {
      if (externalControlBridgeDisposed) return;
      disposeExternalControlBridge = attachExternalControlBridge({
        api: () => window.maomaoxiezuo,
        open: openExternalTarget,
        conversation: () =>
          isLongWorkspaceActive.value
            ? activeLongConversation.value
            : activeConversation.value,
        conversationsRestored: conversationRuntimeRegistry.drain,
        teamAvailable: (target) =>
          externalTeamAvailable(
            settingsStore,
            target,
            activeLongAgentProfile.value?.id
          ),
        sendReady: () =>
          !isLongWorkspaceActive.value || activeLongWorkspaceContextReady.value,
        send: () =>
          isLongWorkspaceActive.value ? sendLongMessage() : sendMessage()
      });
    })
    .catch((error: unknown) => {
      if (!externalControlBridgeDisposed) {
        console.error(
          "毛毛写作 external control bridge failed to load:",
          error
        );
      }
    });
}

async function requestApprovalChanges(
  payload: WriteApprovalRevisionRequest
): Promise<void> {
  const longWorkspaceRequest = isLongWorkspaceActive.value;
  const conversation = longWorkspaceRequest
    ? activeLongConversation.value
    : activeConversation.value;
  const request = conversation?.pendingUserInput.value;
  if (
    !conversation ||
    request?.source !== "write_approval" ||
    !request.writeApproval ||
    request.sessionId !== payload.sessionId ||
    request.runId !== payload.runId ||
    request.requestId !== payload.requestId
  ) {
    uiMessage.warning(
      createScopedTranslator("workspace.userInput")(
        "writeApprovalRevisionRequestNoLongerMatches"
      )
    );
    return;
  }
  const feedback = payload.feedback.trim();
  if (!feedback || feedback.length > 4_000) {
    uiMessage.warning(
      createScopedTranslator("workspace.userInput")(
        "writeApprovalRevisionFeedbackRequired"
      )
    );
    return;
  }

  const isCurrentRequest = () =>
    (longWorkspaceRequest
      ? activeLongConversation.value
      : activeConversation.value) === conversation &&
    conversation.pendingUserInput.value?.requestId === request.requestId;
  let accepted: boolean;
  try {
    accepted = await conversation.requestWriteApprovalChanges(
      feedback,
      async (waitingItems: readonly WriteApprovalItem[]) => {
        if (!isCurrentRequest()) return false;
        for (const item of waitingItems) {
          if (!isCurrentRequest()) return false;
          const target = item.target;
          if (!target) return false;
          if (target.kind === "edit-proposal") {
            if (target.runId !== request.runId) return false;
            if (longWorkspaceRequest) {
              await reviewLongAgentEdit({
                runId: target.runId,
                proposalId: target.proposalId,
                decision: "reject"
              });
            } else {
              await reviewAgentEdit({
                runId: target.runId,
                proposalId: target.proposalId,
                decision: "reject"
              });
            }
            if (!isCurrentRequest()) return false;
            if (
              conversation.getEditProposal(target.runId, target.proposalId)
                ?.status !== "rejected"
            )
              return false;
            continue;
          }
          if (!longWorkspaceRequest) return false;
          if (
            activeLongConversationProposalItems.value.some(
              (candidate) => candidate.event.id === target.eventId
            )
          ) {
            rejectLongProposal(target.eventId);
          }
          if (
            activeLongConversationProposalItems.value.some(
              (candidate) => candidate.event.id === target.eventId
            )
          )
            return false;
        }
        return isCurrentRequest();
      }
    );
  } catch {
    accepted = false;
  }
  if (accepted) {
    if (
      (longWorkspaceRequest
        ? activeLongConversation.value
        : activeConversation.value) === conversation &&
      conversation.draft.value === payload.feedback
    )
      conversation.draft.value = "";
  } else if (isCurrentRequest()) {
    uiMessage.warning(
      createScopedTranslator("workspace.userInput")(
        "writeApprovalRevisionCouldNotBeCompleted"
      )
    );
  }
}

function setAgentEditDocumentAccepting(
  documentId: string,
  accepting: boolean
): void {
  const next = new Set(acceptingAgentEditDocumentIds.value);
  if (accepting) {
    next.add(documentId);
  } else {
    next.delete(documentId);
  }
  acceptingAgentEditDocumentIds.value = next;
}

function setAgentEditWorkspaceAccepting(
  workspaceId: string,
  accepting: boolean
): void {
  const next = new Set(acceptingAgentEditWorkspaceIds.value);
  if (accepting) {
    next.add(workspaceId);
  } else {
    next.delete(workspaceId);
  }
  acceptingAgentEditWorkspaceIds.value = next;
}

function rememberWorkspaceMutationEvent(eventId: string): boolean {
  if (handledWorkspaceMutationEventIds.has(eventId)) return false;
  handledWorkspaceMutationEventIds.add(eventId);
  while (handledWorkspaceMutationEventIds.size > 2_000) {
    const oldest = handledWorkspaceMutationEventIds.values().next().value as
      string | undefined;
    if (!oldest) break;
    handledWorkspaceMutationEventIds.delete(oldest);
  }
  return true;
}
const {
  resumeRecoveredAutomaticAgentEdits,
  hasQueuedAgentEdits,
  reviewAgentEdit,
  reviewLongAgentEdit,
  discardAgentEdit,
  scheduleQueuedAgentEdits,
  stageAgentEditProposal,
  stageLibraryStructureProposal,
  stageLibraryEditProposal,
  stageLongCharacterEditProposal,
  stageLongDraftEditProposal,
  stageLongPlotDesignEditProposal,
  stageLongWorldbuildingEditProposal,
  dispose: disposeProposalCoordinator
} = useLazyProposalCoordinator({
  api: () => window.maomaoxiezuo,
  notifications: uiMessage,
  catalog: {
    snapshot: catalogSnapshot,
    projection: catalogProjection,
    catalogBook,
    findCatalogLibrary,
    loadSnapshot: loadCatalogSnapshot,
    ensureDocumentLoaded: (document) =>
      ensureCatalogDocumentLoaded(document, { notify: false }),
    applyAcceptedDocumentLocally: applyAcceptedAgentDocumentLocally,
    applyCreatedLibraryEntry,
    applySavedLibraryEntry,
    applyUpdatedLibrary: applyUpdatedCatalogLibrary,
    isConflict: isCatalogConflict,
    refreshBookAfterSave: refreshBookAfterSuccessfulDocumentSave
  },
  editor: {
    documents,
    drafts: editorDrafts,
    liveDocuments: liveWorkspaceDocuments,
    selectedDraftFileKinds,
    selectedExpertSectionIds,
    acceptingWorkspaceIds: acceptingAgentEditWorkspaceIds,
    savingDocumentIds,
    rememberWorkspaceMutationEvent,
    setDocumentAccepting: setAgentEditDocumentAccepting,
    setWorkspaceAccepting: setAgentEditWorkspaceAccepting
  },
  conversations: {
    active: activeConversation,
    activeLong: activeLongConversation,
    byKey: conversations,
    all: allConversations,
    remove: (key, options) => conversationStore.removeController(key, options),
    legacyDraftSectionKeys: legacyDraftSectionConversationKeys,
    forLongProposal: longConversationForProposalEvent
  },
  longWorkspace: {
    activeBookId: activeLongBookId,
    books: longBooks,
    refreshWorkspaceAfterProposal: refreshLongProposalWorkspace,
    saveActiveEditorChanges: saveActiveLongEditorChanges
  },
  navigation: {
    selectedResourceId,
    activeCreationResourceId,
    rightCollapsed
  }
});
proposalEditQueueBridge.hasQueued = hasQueuedAgentEdits;

const navigateToWorkspaceStage = useWorkspaceStageNavigator({
  conversations: allConversations,
  documents: liveWorkspaceDocuments,
  selectedResourceId,
  activeCreationResourceId,
  revealTextPane
});

function startWorkspaceSystemEvents(): () => void {
  const removeRoutes = registerWorkspaceSystemEventRoutes(systemEventCenter, {
    longBookAnalysis: longBookAnalysisFeature,
    longBookDecomposition: longBookDecompositionFeature,
    refreshDecompositionTarget: decompositionWorkspace.handle,
    shortBookAnalysis: shortBookAnalysisFeature,
    revisionAnalysis: revisionAnalysisFeature,
    subagentAuthoring: subagentAuthoringFeature,
    stageLongPlotDesignEditProposal,
    stageLongWorldbuildingEditProposal,
    stageLongCharacterEditProposal,
    stageLongDraftEditProposal,
    handleLongWorkspaceProposal: (event) =>
      longWorkspaceProposals.handleEvent(event),
    stageAgentEditProposal,
    stageLibraryStructureProposal,
    stageLibraryEditProposal,
    navigateToWorkspaceStage,
    refreshAfterExternalChange: () =>
      loadLongBookList().finally(workspaceLifecycle.requestFocusRefresh),
    allConversations,
    scheduleQueuedAgentEdits,
    onAsyncError(error) {
      console.error(
        "毛毛写作 long workspace proposal event could not be handled:",
        error
      );
    }
  });
  const removeNativeListener = window.maomaoxiezuo?.events.subscribe(
    (event) => {
      systemEventCenter.publish(event);
      scriptAdaptationRequests.handleEvent(event);
    }
  );
  let stopped = false;

  return () => {
    if (stopped) return;
    stopped = true;
    removeNativeListener?.();
    removeRoutes();
  };
}

const handleGlobalKeydown = useWorkspaceWindowMenus({
  busy: () => catalogMutationPending.value || longMutationPending.value,
  create: openCreateBookDialog,
  open: () =>
    handleResourceAction({ domain: "creation", action: "choose-open-book" }),
  settings: featureHost.openSettings,
  leftCollapsed: () => leftCollapsed.value,
  toggleLeft: () => {
    leftCollapsed.value = !leftCollapsed.value;
  },
  rightCollapsed: () => rightCollapsed.value,
  toggleRight: () => {
    rightCollapsed.value = !rightCollapsed.value;
  },
  canToggleRight: () => currentView.value === "workspace",
  escape: () => {
    closeCreateBookDialog();
    bookTransferDialogMode.value = null;
    libraryProjectDialog.value = null;
    libraryGroupDialog.value = null;
    keepSaveConflictDraft();
    closeBookDialog();
    closeShortStructureDialog();
    if (currentView.value === "settings") void featureHost.closeSettings();
  }
});

async function refreshWorkspaceOnWindowFocus(): Promise<void> {
  if (!window.maomaoxiezuo) return;
  const refreshCatalog = async (): Promise<void> => {
    if (await loadCatalogSnapshot()) {
      await retryPendingBookReconciliations({
        catalogAlreadyRefreshed: true
      });
    }
  };
  const tasks: Promise<unknown>[] = [loadAppAlerts(), refreshCatalog()];
  const bookId = activeLongBookId.value;
  if (bookId) {
    tasks.push(
      loadLongBookList({ notify: true }),
      refreshLongWorkspaceOnWindowFocus(bookId)
    );
  }
  const results = await Promise.allSettled(tasks);
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected"
  );
  if (failure) throw failure.reason;
}

const workspaceLifecycle = useWorkspaceLifecycleCoordinator({
  windowTarget: window,
  activeFeature,
  desktopAvailable: () => Boolean(window.maomaoxiezuo),
  handleKeydown: handleGlobalKeydown,
  reconcileLayout: reconcilePaneWidths,
  draftRecovery: draftRecoveryPersistence,
  hydrateConversationPreferences,
  loadGeneralSettings,
  startSystemEvents: startWorkspaceSystemEvents,
  startDesktopSideEffects: async () => {
    await Promise.all([loadAppAlerts(), featureHost.loadMarketplaceSession()]);
  },
  loadCatalog: loadCatalogSnapshot,
  ensureFeatureDependencies: featureHost.ensureActiveFeatureDependencies,
  scheduleDirtyDraftAutoSave: scheduleDirtyEditorDraftsForAutoSave,
  loadLongBookList: () => loadLongBookList({ notify: false }),
  refreshOnFocus: refreshWorkspaceOnWindowFocus,
  onDraftRecoveryLoaded: recordRecoveredDraftCount,
  notifyRecoveredDrafts,
  cleanupBeforeDraftRecovery: [
    disposeLayout,
    featureHost.dispose,
    disposeCatalogWorkspaceProjection,
    disposeLazyApprovalNavigationCoordinator,
    disposeShortBookLifecycle,
    disposeLongBookLifecycle,
    disposeShortConversation,
    disposeLongConversation,
    disposeConversationRuntimeRegistry,
    disposeLongProposalRuntime,
    disposeProposalCoordinator,
    disposeLongStructureTransactions,
    disposeShortWorkspaceStructure,
    disposeEditorAutoSave,
    disposeWorkspaceResources,
    disposeLongWorkspaceSession,
    disposeCatalogDocumentPersistence,
    () => catalogDocumentLoader.dispose(),
    () => catalogIndexStore.clear()
  ],
  cleanup: [
    disposeGeneralSettings,
    () =>
      conversationStore.dispose({
        flush: conversationPersistenceEnabled
      }),
    () => disposeAnalysisFeatures(),
    decompositionWorkspace.dispose,
    () => subagentAuthoringFeature.dispose()
  ],
  onError(error, operation) {
    console.error(`毛毛写作 workspace lifecycle ${operation} failed:`, error);
  }
});

onMounted(() => {
  externalControlBridgeDisposed = false;
  attachWorkspaceExternalControlBridge();
  void workspaceLifecycle
    .start()
    .then(async () => {
      if (document.documentElement.dataset.writing !== "web") return;
      const key = "maomao.writing.handoff";
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      let idea: unknown;
      try {
        idea = JSON.parse(raw);
      } catch {
        sessionStorage.removeItem(key);
        return;
      }
      if (
        !idea ||
        typeof idea !== "object" ||
        !("prompt" in idea) ||
        !("expiresAt" in idea) ||
        typeof idea.expiresAt !== "string"
      ) {
        sessionStorage.removeItem(key);
        return;
      }
      const { prompt, expiresAt } = idea;
      sessionStorage.removeItem(key);
      if (
        typeof prompt !== "string" ||
        !prompt.trim() ||
        prompt.length > 5000 ||
        !(Date.parse(expiresAt) > Date.now())
      )
        return;
      portalIdea = prompt;
      const current = isLongWorkspaceActive.value
        ? activeLongConversation.value
        : activeConversation.value;
      await dispatchWebnovelWorkflowPrompt({
        prompt: [current?.draft.value, prompt].filter(Boolean).join("\n\n"),
        sendImmediately: false
      });
    })
    .catch((error: unknown) => {
      console.error("毛毛写作 workspace startup failed:", error);
    });
});

onBeforeUnmount(() => {
  externalControlBridgeDisposed = true;
  disposeExternalControlBridge?.();
  disposeExternalControlBridge = undefined;
  scriptAdaptationRequests.dispose();
  void workspaceLifecycle.dispose();
});
</script>

<template>
  <ToastHost />
  <WorkspaceFeatureModules
    v-if="workspaceFeatureModule?.kind === 'settings'"
    :module="workspaceFeatureModule"
    :left-collapsed="leftCollapsed"
    @back="featureHost.closeSettings"
    @choose-workspace-directory="featureHost.chooseWorkspaceDirectory"
    @reset-workspace-directory="featureHost.resetWorkspaceDirectory"
    @export-diagnostics="exportDiagnostics"
    @update-permission-mode="updatePermissionMode"
    @update-auto-save="updateEditorAutoSave"
    @update-state-extraction-model-id="updateStateExtractionModelId"
    @update-language="updateAppLanguage"
    @update-show-context-usage="updateShowContextUsage"
    @update-text-attachment-max-characters="updateTextAttachmentMaxCharacters"
    @update-context-compaction="updateContextCompaction"
    v-on="generalSwitchEvents"
    @update-use-network-proxy="updateUseNetworkProxy"
    @update-workspace-pane-layout="updateWorkspacePaneLayout"
    @update-default-text-view-mode="updateDefaultTextViewMode"
    @update-body-text-format="updateBodyTextFormat"
    @update-more-features="updateMoreFeatures"
    @save-workspace-agents="saveWorkspaceAgentSettings"
    @retry-long-agents="loadLongAgentSettings"
    @save-long-agents="saveLongAgentSettings"
    @save-library-agents="saveLibraryAgentSettings"
    @reset-library-agent="resetLibraryAgentSettings"
    @load-model-usage="loadModelUsage"
    @load-models="loadModelSettings(true)"
    @save-models="saveModelSettings"
    @test-model="testModel"
  />
  <div
    v-else
    ref="desktopShell"
    class="desktop-shell"
    :class="[
      shellClasses,
      {
        'has-creation-actions': showCreationActions,
        'is-editor-agent-layout':
          generalSettings.workspacePaneLayout === 'editor-agent'
      }
    ]"
    :style="shellStyle"
    data-testid="desktop-shell"
  >
    <WorkspaceCreationActions
      v-if="showCreationActions"
      :key="creationBook?.id ?? 'return'"
      ref="creationBar"
      :book="inFusion ? undefined : creationBook"
      :back-title="returnTitle"
      :scripts="relatedScripts"
      :looking-up="lookingUp"
      :lookup-failed="lookupFailed"
      @lookup="lookup"
      :guide-open="guideBookId === creationBook?.id"
      :fusion-available="Boolean(desktopApi?.bookPlotFusion)"
      @back="returnToWriting"
      @fusion="openFusion"
      @analyze="startAdaptationAnalysis"
      @resume="resumeScreenplay"
      @guide="toggleScriptGuide"
    />
    <LeftSidebar
      v-if="!leftCollapsed"
      ref="leftSidebar"
      :sections="resourceTreeSections"
      :selected-id="selectedResourceId"
      :more-features-settings="generalSettings.moreFeatures"
      :long-book-analysis-running="longBookAnalysisRunning"
      :long-book-decomposition-running="longBookDecompositionRunning"
      :adaptation-import-open="
        activeFeature === 'long-book-decomposition' &&
        !!longBookDecompositionFeature.controller.value?.adaptationImportOpen
          .value
      "
      :revision-analysis-running="revisionAnalysisRunning"
      :short-book-analysis-running="shortBookAnalysisRunning"
      :library-entry-clipboard-domain="libraryEntryClipboardDomain"
      :active-primary-feature="
        chatAssistant.active.value
          ? 'chat-assistant'
          : isFusionSidebarActive
            ? 'smart-fusion'
            : activePrimaryFeature
      "
      :marketplace-display-name="marketplaceDisplayName"
      :long-tree-actions-disabled="longBookActionPending"
      @collapse="leftCollapsed = true"
      @open-fusion="openFusion"
      @create-book="openCreateBookDialog"
      @open-adaptation-import="
        featureHost.openWorkspaceDialog(
          'long-book-decomposition',
          'adaptation-import'
        )
      "
      @open-dialog="featureHost.openWorkspaceDialog"
      @open-chat-assistant="chatAssistant.open"
      @open-marketplace="featureHost.openMarketplace"
      @open-cloud-backup="featureHost.openCloudBackup"
      @open-device-sync="featureHost.openDeviceSync"
      @open-zhuque-detection="featureHost.openZhuqueDetection"
      @open-fanqie-download="featureHost.openFanqieDownload"
      @open-settings="featureHost.openSettings"
      @open-webnovel-onboarding="openWebnovelOnboarding"
      @select-resource="selectFromSidebar"
      @book-action="openUnifiedBookAction"
      @export-book="openBookExportDialog"
      @resource-action="handleResourceAction"
      @resource-node-action="handleResourceNodeAction"
      @reorder-creation-tree-node="handleReorderCreationTreeNode"
      @move-library-entry="requestCatalogLibraryEntryMove"
      @long-book-action="handleUnifiedLongBookAction"
      @create-expert-section="addExpertSection"
      @create-long-draft-section="requestCreateLongDraftSection"
      @long-draft-section-action="handleLongDraftSectionAction"
      @create-long-tree-item="handleCreateLongTreeItem"
      @long-tree-item-action="handleLongTreeItemAction"
      @delete-long-ledger-commit="requestDeleteLongLedgerCommit"
      @remove-expert-section="requestRemoveExpertSection"
      @expert-section-action="moveExpertSection"
      @create-character-item="requestCreateCharacterItem"
      @character-item-action="handleCharacterItemAction"
    />
    <div class="workspace-surface-content">
      <WorkspaceFeatureModules
        :writable-books="writableBooks"
        :active-book-key="activeWritableBookKey"
        v-if="workspaceFeatureModule"
        :module="workspaceFeatureModule"
        :story-block-api="desktopApi"
        :story-block-pack="storyBlockPack"
        :left-collapsed="leftCollapsed"
        @expand-left="leftCollapsed = false"
        @retry-agent-team="loadAgentTeamSettings"
        @create-agent-team="createAgentTeam"
        @rename-agent-team="renameAgentTeam"
        @delete-agent-team="deleteAgentTeam"
        @download-agent-team="downloadAgentTeam"
        @install-agent-team="installAgentTeam"
        @set-agent-team-enabled="setAgentTeamEnabled"
        @set-agent-team-member-model="setAgentTeamMemberModel"
        @set-agent-team-member-models="setAgentTeamMemberModels"
        @open-webnovel-onboarding="openWebnovelOnboarding"
        @save-agent-team="saveAgentTeamSettings"
        @choose-workspace-directory="featureHost.chooseWorkspaceDirectory"
        @reset-workspace-directory="featureHost.resetWorkspaceDirectory"
        @save-models="saveModelSettings"
        @test-model="testModel"
        @refresh-catalog="loadCatalogSnapshot"
        @open-identity-book="openIdentityBook"
        @open-image-settings="featureHost.openSettings('image-models')"
        @create-identity-book="featureHost.showConversation"
        @open-decomposition-ref="decompositionWorkspace.openRef"
        @open-decomposition-target="decompositionWorkspace.openTarget"
        @open-story-block-pack="decompositionWorkspace.openStoryBlockPack"
        @fuse-story-block-pack="fuseStoryBlockPack"
        @adapt-story-block-pack="adaptStoryBlockPack"
        @fuse-official-reference-block="fuseOfficialReferenceBlock"
        @adapt-official-reference-block="adaptOfficialReferenceBlock"
        @decompose-story-blocks="
          featureHost.openWorkspaceDialog(
            'long-book-decomposition',
            'story-blocks'
          )
        "
        @continue-writing="writingContinuation.start"
        @decompose-for-writing="
          featureHost.openWorkspaceDialog('long-book-decomposition')
        "
        @open-legacy-transformation="
          featureHost.openWorkspaceDialog('long-book-transformation')
        "
        @open-transformation-target="transformationWorkspace.openTarget"
        @open-material-group="decompositionWorkspace.openGroup"
        @open-material-entry="decompositionWorkspace.openEntry"
        @open-long-book="decompositionWorkspace.openLongBook"
        @open-material-pack="featureHost.openMaterialPack"
        @marketplace-session-change="featureHost.applyMarketplaceSession"
        @agent-team-catalog-change="
          settingsStore.markLoaded('agentTeams', $event)
        "
      />

      <LongWorkspaceModule
        v-if="activeFeature === 'long-workspace'"
        :tree-visit="treeVisit"
        :fusion-editor-selection="
          fusionEditorTarget?.open &&
          fusionEditorTarget.projectType === 'long' &&
          fusionEditorTarget.bookId === activeLongBookSummary?.id
            ? (fusionEditorTarget.longSelection ?? null)
            : null
        "
        :fusion-editor-target="
          fusionEditorTarget?.projectType === 'long' &&
          fusionEditorTarget.bookId === activeLongBookSummary?.id
            ? fusionEditorTarget.target
            : null
        "
        @composer-ready="focusPlanningDraft"
        :conversation-controller="activeLongConversation"
        :book="activeLongBookSummary"
        :selection="activeLongSelection"
        :workspace-index="activeLongWorkspaceIndex"
        :agent-profile="activeLongAgentProfile"
        :available-skill-references="activeLongSkillReferences"
        :available-material-references="activeLongMaterialReferences"
        :proposal-items="activeLongConversationProposalItems"
        :refresh-status="activeLongWorkspaceRefreshStatus"
        :runtime-available="hasDesktopRuntime"
        :send-context-ready="activeLongWorkspaceContextReady"
        :send-preflight-pending="longSendPreflightPending"
        :editor-locked="longEditorLocked"
        :editor-locked-reason="longEditorLockedReason"
        :loading="longWorkspaceLoading"
        :left-collapsed="leftCollapsed"
        :right-collapsed="rightCollapsed"
        :pane-layout="generalSettings.workspacePaneLayout"
        :default-text-view-mode="generalSettings.defaultTextViewMode"
        :auto-save-enabled="editorAutoSaveEnabled"
        :long-api="resolveLongWorkspaceApi()"
        :story-block-api="storyBlockLibraryApi"
        @update:draft="updateLongComposerDraft"
        @editor-port-change="updateLongWorkspaceEditorPort"
        @expand-left="leftCollapsed = false"
        @toggle-left="leftCollapsed = !leftCollapsed"
        @toggle-right="rightCollapsed = !rightCollapsed"
        @collapse-right="rightCollapsed = true"
        @new-conversation="newLongConversation"
        @open-drafting="openDraftingConversation"
        @open-role-conversation="openRoleConversation"
        @workflow-prompt="dispatchLongWorkflowPrompt"
        @select-conversation="selectLongConversation"
        @send="sendLongMessage"
        @request-approval-changes="requestApprovalChanges"
        @open-webnovel-onboarding="openWebnovelOnboarding"
        @stop="stopLongGeneration"
        @suggestion="useLongSuggestion"
        @select-model="selectLongModel"
        @select-thinking="selectLongThinking"
        @select-temperature="selectLongTemperature"
        @select-approval="selectLongApprovalMode"
        @review-edit="reviewLongAgentEdit"
        @locate-edit-proposal="locateAcceptedEditProposal"
        @approve-long-proposal="approveLongProposal"
        @discard-edit-proposal="discardAgentEdit"
        @reject-long-proposal="rejectLongProposal"
        @retry-long-proposal-preview="retryLongProposalPreview"
        @locate-long-proposal="locateAcceptedLongProposal"
        @retry-workspace-refresh="retryActiveLongWorkspaceRefresh"
        @open-plot-fusion="openBookPlotFusion"
        @open-plot-fusion-target="openBookPlotFusionTarget"
        @open-fusion-editor="
          activeLongBookSummary &&
          openBookPlotFusionEditor(activeLongBookSummary.id)
        "
        @close-fusion-editor="closeBookPlotFusionEditor"
        @plot-fusion-migrated="openMigratedPlotFusion"
        @saved="handleLongDocumentSaved"
        @context-change="handleLongFileContextChange"
        @select-character="selectLongCharacterTab"
        @select-plot-point="selectLongPlotPointTab"
        @select-entry-search-result="
          selectLongEntrySearchResult($event, navigateToApprovalTarget)
        "
        @rename-character="renameLongCharacter"
        @rename-structure-title="renameLongStructureTitle"
        @create-character="openLongCharacterCreate"
        @create-worldbuilding-item="openLongWorldbuildingItemCreate"
        @create-plot-point="openLongPlotPointCreate"
        @create-volume="openLongVolumeCreate"
        @preview-delete-structure="previewActiveLongNavigationStructure"
        @delete-structure="deleteActiveLongNavigationStructure"
        @save-volume-outline="saveLongVolumeOutline"
        @save-plot-point-content="saveLongPlotPointContent"
        @preview-mutation="previewActiveLongStructureMutation"
        @mutation="handleActiveLongStructureMutation"
      />

      <WritingWorkspaceModule
        v-if="activeFeature === 'conversation'"
        :tree-visit="treeVisit"
        :fusion-editor="
          fusionEditorTarget?.open &&
          fusionEditorTarget.projectType !== 'long' &&
          fusionEditorTarget?.bookId ===
            writingEditorViewModel.document.workspaceId
            ? fusionWritingEditorViewModel
            : null
        "
        :fusion-editor-target="
          fusionEditorTarget &&
          fusionEditorTarget.projectType !== 'long' &&
          fusionEditorTarget?.bookId ===
            writingEditorViewModel.document.workspaceId
            ? fusionEditorTarget.target
            : null
        "
        :conversation-controller="activeConversation"
        :conversation-context="writingConversationContext"
        :editor="writingEditorViewModel"
        :polish-busy="
          shortPolishActions.pending.value ||
          !writingConversationContext.canRewriteHistory
        "
        @polish="shortPolishActions.dispatch"
        :right-collapsed="rightCollapsed"
        :pane-layout="generalSettings.workspacePaneLayout"
        :adaptation-book="activeAdaptationBook"
        :guide-open="guideBookId === activeAdaptationBook?.id"
        :adaptation-source-available="adaptationSourceAvailable"
        :adaptation-source-changed="
          Boolean(
            adaptationOriginal &&
            activeAdaptationBook?.adaptationSource?.preparedSourceUpdatedAt &&
            adaptationOriginal.updatedAt >
              activeAdaptationBook.adaptationSource.preparedSourceUpdatedAt
          )
        "
        :adaptation-dirty="adaptationDirty"
        :refresh-adaptation="loadCatalogSnapshot"
        @adaptation-document="openAdaptationDocument"
        @adaptation-source="
          adaptationPackAvailable &&
          activeAdaptationBook?.adaptationSource?.storyBlockPackId
            ? openStoryBlockPack(
                activeAdaptationBook.adaptationSource.storyBlockPackId
              )
            : activeAdaptationBook?.adaptationSource?.bookId &&
              decompositionWorkspace.openLongBook(
                activeAdaptationBook.adaptationSource.bookId
              )
        "
        @restore-adaptation-source="openExistingSource"
        @configure-adaptation-models="featureHost.openSettings('custom-models')"
        @update:draft="updateComposerDraft"
        @new-conversation="featureHost.newConversation"
        @open-role-conversation="openShortRoleConversation"
        @workflow-prompt="prepareShortWorkflowPrompt"
        @select-conversation="selectConversation"
        @send="sendMessage"
        @request-approval-changes="requestApprovalChanges"
        @stop="stopGeneration"
        @suggestion="useSuggestion"
        @open-webnovel-onboarding="openWebnovelOnboarding"
        @toggle-left="leftCollapsed = !leftCollapsed"
        @toggle-right="rightCollapsed = !rightCollapsed"
        @select-model="selectModel"
        @select-thinking="selectThinking"
        @select-temperature="selectTemperature"
        @select-approval="selectApprovalMode"
        @review-edit="reviewAgentEdit"
        @locate-edit-proposal="locateAcceptedEditProposal"
        @discard-edit-proposal="discardAgentEdit"
        @clear-editor-references="clearEditorSelectionReferences"
        @remove-editor-reference="removeEditorSelectionReference"
        @locate-editor-reference="locateEditorSelectionReference"
        @collapse="rightCollapsed = true"
        @save="applyDocument"
        @live-change="handleLiveDocumentChange"
        @composition-change="setEditorComposing"
        @format-all-bodies="handleFormatAllBodies"
        @insert-selection="insertEditorSelectionReference"
        @select-section="selectEditorSection"
        @create-section="createEditorSection"
        @delete-section="deleteEditorSection"
        @select-draft-file="selectDraftFile"
        @select-entry-search-result="
          selectEditorEntrySearchResult($event, navigateToApprovalTarget)
        "
        @prepare-entry-search="prepareEditorEntrySearch"
        @plot-cards-changed="loadCatalogSnapshot"
        @select-plot-card="openBookPlotCard"
        @open-plot-fusion="openBookPlotFusion"
        @open-plot-fusion-target="openBookPlotFusionTarget"
        @open-fusion-editor="
          writingEditorViewModel.document.workspaceId &&
          openBookPlotFusionEditor(writingEditorViewModel.document.workspaceId)
        "
        @close-fusion-editor="closeBookPlotFusionEditor"
        @plot-fusion-migrated="openMigratedPlotFusion"
      />

      <div
        v-if="!leftCollapsed"
        class="pane-resizer pane-resizer-left"
        role="separator"
        :aria-label="t('resizeLeftSidebar')"
        aria-orientation="vertical"
        :aria-valuemin="LEFT_PANE_MIN"
        :aria-valuemax="LEFT_PANE_MAX"
        :aria-valuenow="leftPaneWidth"
        tabindex="0"
        @pointerdown="startPaneResize('left', $event)"
        @keydown="handleResizeKeydown('left', $event)"
      />
    </div>
  </div>

  <Teleport to="body">
    <ChatAssistantOverlay
      v-if="chatAssistant.visible.value"
      active
      :conversation-for-key="conversationForKey"
      :catalog-snapshot="catalogSnapshot"
      :long-books="longBooks"
      :runtime-available="hasDesktopRuntime"
      @minimize="chatAssistant.minimize"
    />
  </Teleport>

  <FuseStoryBlockPackDialog
    v-if="fusionPackDialog"
    :pack="fusionPackDialog"
    :books="fusionBooks"
    :busy="fusionPackBusy"
    @close="fusionPackDialog = undefined"
    @create-new="createFusionBookFromPack"
    @add-existing="addFusionPackToExistingBook"
  />

  <AdaptStoryBlockDialog
    v-if="adaptationPackDialog"
    :pack="adaptationPackDialog"
    :scripts="
      (catalogSnapshot?.books ?? []).filter(
        (book) => book.bookType === 'script'
      )
    "
    :busy="adaptationPackBusy"
    @close="adaptationPackDialog = undefined"
    @create="createCommercialScript"
    @open="openPackBoundScript"
  />

  <BookBindingsDialog
    v-if="bookBindingsTarget"
    :key="bookBindingsTarget.bookId"
  />

  <WorkspaceDialogLayer
    v-if="workspaceDialogModule"
    :module="workspaceDialogModule"
    @close-book-resource="closeBookDialog"
    @rename-book="renameBook"
    @remove-book="removeBook"
    @delete-book="deleteBook"
    @close-plot-structure="closeShortStructureDialog"
    @plot-structure-mutation="mutatePlotStructure"
    @character-structure-mutation="mutateCharacterStructure"
    @save-writing-context="saveWritingContext"
    @close-character-item="closeCharacterItemDialog"
    @submit-character-item="submitCharacterItemDialog"
    @close-export-short="closeBookExportDialog"
    @export-short="exportBookManuscript"
    @close-export-long="closeLongExportDialog"
    @export-long="exportLongBookManuscript"
    @close-library-removal="libraryRemovalDialog = null"
    @confirm-library-removal="confirmLibraryRemoval"
    @open-template-settings="openTemplateSettings"
    @close-create-book="closeCreateBookDialog"
    @submit-create-book="createCreativeBook"
    @migrate-legacy-plot-fusion="openMigratedPlotFusion"
    @close-book-transfer="bookTransferDialogMode = null"
    @select-book-transfer="handleBookTransferSelect"
    @close-continuation-import="closeContinuationImportDialog"
    @confirm-continuation-import="confirmContinuationImport"
    @close-legacy-sync="closeLegacySyncDialog"
    @confirm-legacy-sync="confirmLegacySync"
    @close-long-structure="closeLongStructureDialog"
    @long-structure-mutation="handleActiveLongStructureMutation"
    @save-long-agents-md="saveLongAgentsMd"
    @sync-long-worldbuilding="handleLongWorldbuildingSync"
    @close-create-long-character="closeLongCharacterCreate"
    @submit-create-long-character="createLongCharacter"
    @close-create-long-worldbuilding-item="closeLongWorldbuildingItemCreate"
    @submit-create-long-worldbuilding-item="createLongWorldbuildingItem"
    @close-create-long-plot-point="closeLongPlotPointCreate"
    @submit-create-long-plot-point="createLongPlotPoint"
    @close-create-long-chapter-card="closeLongChapterCardCreate"
    @submit-create-long-chapter-card="createLongChapterCard"
    @close-delete-long-draft="closeLongDraftSectionDelete"
    @confirm-delete-long-draft="confirmDeleteLongDraftSection"
    @close-delete-long-tree="closeLongTreeItemDelete"
    @confirm-delete-long-tree="confirmDeleteLongTreeItem"
    @close-delete-long-ledger-commit="closeDeleteLongLedgerCommit"
    @confirm-delete-long-ledger-commit="confirmDeleteLongLedgerCommit"
    @close-create-long-volume="closeLongVolumeCreate"
    @submit-create-long-volume="createLongVolume"
    @close-long-rename="closeLongBookRenameDialog"
    @submit-long-rename="renameLongBook"
    @close-long-removal="closeLongBookRemovalDialog"
    @confirm-long-removal="confirmLongBookRemoval"
    @close-library-project="libraryProjectDialog = null"
    @create-library="createCatalogLibrary"
    @create-library-entry="createCatalogLibraryEntry"
    @rename-library="renameCatalogLibrary"
    @rename-library-entry="renameCatalogLibraryEntry"
    @remove-library-entry="removeCatalogLibraryEntry"
    @close-library-package-export="libraryPackage.closeExport"
    @submit-library-package-export="libraryPackage.submitExport"
    @close-library-package-import="libraryPackage.closeImport"
    @choose-library-package-source="libraryPackage.chooseSource"
    @restart-library-package-import="libraryPackage.restartImport"
    @submit-library-package-import="libraryPackage.submitImport"
    @close-external-library-import="externalLibraryImport.close"
    @choose-external-library-import="externalLibraryImport.chooseSource"
    @submit-external-library-import="externalLibraryImport.submit"
    @close-library-entry-move="pendingLibraryEntryMove = null"
    @submit-library-entry-move="confirmCatalogLibraryEntryMove"
    @close-library-group="libraryGroupDialog = null"
    @submit-library-group="saveCatalogLibraryGroup"
    @keep-save-conflict="keepSaveConflictDraft"
    @reload-save-conflict="reloadSaveConflictFromDisk"
    @overwrite-save-conflict="overwriteSaveConflictOnDisk"
    @close-create-expert-section="closeCreateExpertSectionDialog"
    @submit-create-expert-section="confirmCreateExpertSection"
    @close-delete-expert-section="closeRemoveExpertSectionDialog"
    @confirm-delete-expert-section="confirmRemoveExpertSection"
    @close-startup-alert="closeStartupAlert"
  />

  <WebnovelOnboardingDialog
    v-if="webnovelOnboardingOpen"
    :open="webnovelOnboardingOpen"
    :books="onboardingBooks"
    :active-book-id="onboardingActiveBook?.bookId ?? null"
    :active-workspace-type="onboardingActiveBook?.workspaceType ?? null"
    :executing="webnovelOnboardingExecuting"
    @close="webnovelOnboardingOpen = false"
    @save="saveWebnovelOnboarding"
    @create-book="openCreateBookFromWorkflowHub"
  />
</template>
