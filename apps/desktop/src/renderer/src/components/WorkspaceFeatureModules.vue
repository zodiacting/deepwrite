<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import type {
  AgentTeamCatalogView,
  AgentTeamMemberModelInput,
  AgentTeamProfileCreateInput,
  AgentTeamProfileRenameInput,
  AgentTeamProfileSaveInput,
  AgentTeamProfileSetEnabledInput,
  AgentTeamProfileTargetInput,
  AppLanguage,
  ContextCompactionSettings,
  BodyTextFormatChange,
  GeneralPermissionMode,
  LibraryAgentDomain,
  LibraryAgentSettingsInput,
  LongAgentSettingsInput,
  MarketplaceSession,
  ModelConfigInput,
  ModelSettingsInput,
  ModelUsageQueryInput,
  MoreFeaturesSettings,
  TextViewMode,
  WorkspacePaneLayout,
  WorkspaceAgentSettingsInput
} from "@maomaoxiezuo/contracts";
import AppIcon from "./AppIcon.vue";
import {
  BookIdentityPage,
  CloudBackupPage,
  DeviceSyncPage,
  FanqieDownloadPage,
  LongBookAnalysisPage,
  LongBookDecompositionPage,
  StoryBlockLibraryPage,
  LongBookTransformationPage,
  LongMaterialPackPage,
  ShortBookAnalysisPage,
  RevisionAnalysisPage,
  StyleComparisonPage,
  SettingsPage,
  SkillMarketplacePage,
  ZhuqueDetectionPage,
  WorkspaceDirectoryFeature
} from "./lazyAppComponents";
import type { WorkspaceFeatureModule } from "./WorkspaceFeatureModules.types";
import type { WritableBook } from "../utils/bookAgentsMd";
import WorkspaceFeatureFrame from "./WorkspaceFeatureFrame.vue";

const t = createScopedTranslator("components.workspaceFeatureModules");
const identityT = createScopedTranslator("extras.bookIdentity");
const storyBlockT = createScopedTranslator("extras.storyBlockLibrary");
const decompositionT = createScopedTranslator("extras.longBookDecomposition");
const packT = createScopedTranslator("extras.longMaterialPack");
const fanqieT = createScopedTranslator("extras.fanqieDownload");

defineProps<{
  module: WorkspaceFeatureModule;
  leftCollapsed: boolean;
  storyBlockApi?:
    import("@maomaoxiezuo/contracts/renderer").MaomaoxiezuoApi | undefined;
  storyBlockPack?: { packId: string; token: number } | undefined;
  writableBooks?: readonly WritableBook[] | undefined;
  activeBookKey?: string | undefined;
}>();

const emit = defineEmits<{
  openIdentityBook: [
    book: import("@maomaoxiezuo/contracts").ChatAssistantProjectRef
  ];
  openImageSettings: [];
  createIdentityBook: [];
  openDecompositionRef: [
    ref: import("@maomaoxiezuo/contracts").DecompositionContentRef
  ];
  openStoryBlockPack: [packId: string];
  fuseStoryBlockPack: [
    input: {
      packId: string;
      packRevision: number;
      packTitle: string;
      blockCount: number;
      blockIds?: string[];
    }
  ];
  adaptStoryBlockPack: [
    pack: import("@maomaoxiezuo/contracts/renderer").StoryBlockPackSummary
  ];
  fuseOfficialReferenceBlock: [
    block: import("@maomaoxiezuo/contracts/renderer").PlotFusionBlock
  ];
  adaptOfficialReferenceBlock: [
    block: import("@maomaoxiezuo/contracts/renderer").PlotFusionBlock
  ];
  rewriteStoryBlockPack: [
    pack: import("@maomaoxiezuo/contracts/renderer").StoryBlockPackSummary
  ];
  decomposeStoryBlocks: [];
  openDecompositionTarget: [
    target: import("@maomaoxiezuo/contracts").DecompositionTarget
  ];
  continueWriting: [
    request: import("../composables/decompositionWritingContinuation").WritingContinuationRequest
  ];
  decomposeForWriting: [];
  openLegacyTransformation: [];
  openTransformationTarget: [
    target: import("@maomaoxiezuo/contracts/renderer").TransformationTarget
  ];
  openMaterialGroup: [groupId: string];
  openMaterialEntry: [entry: { libraryId: string; entryId: string }];
  openLongBook: [bookId: string];
  openMaterialPack: [bookId: string];
  expandLeft: [];
  back: [];
  updatePermissionMode: [mode: GeneralPermissionMode];
  updateAutoSave: [enabled: boolean];
  updateStateExtractionModelId: [modelId: string];
  updateVersionHistoryEnabled: [enabled: boolean];
  updateLanguage: [language: AppLanguage];
  updateShowContextUsage: [enabled: boolean];
  updateTextAttachmentMaxCharacters: [value: number];
  updateContextCompaction: [settings: ContextCompactionSettings];
  updateShowInMenuBar: [enabled: boolean];
  updateTaskNotification: [enabled: boolean];
  updateExternalControlEnabled: [enabled: boolean];
  updateUseNetworkProxy: [enabled: boolean];
  updateWorkspacePaneLayout: [layout: WorkspacePaneLayout];
  updateDefaultTextViewMode: [mode: TextViewMode];
  updateBodyTextFormat: [change: BodyTextFormatChange];
  updateMoreFeatures: [settings: MoreFeaturesSettings];
  saveWorkspaceAgents: [settings: WorkspaceAgentSettingsInput];
  retryLongAgents: [];
  saveLongAgents: [settings: LongAgentSettingsInput];
  saveLibraryAgents: [settings: LibraryAgentSettingsInput];
  resetLibraryAgent: [domain: LibraryAgentDomain];
  loadModelUsage: [input?: ModelUsageQueryInput];
  loadModels: [];
  saveModels: [settings: ModelSettingsInput];
  testModel: [model: ModelConfigInput];
  retryAgentTeam: [];
  createAgentTeam: [input: AgentTeamProfileCreateInput];
  renameAgentTeam: [input: AgentTeamProfileRenameInput];
  deleteAgentTeam: [input: AgentTeamProfileTargetInput];
  downloadAgentTeam: [input: AgentTeamProfileTargetInput];
  installAgentTeam: [];
  setAgentTeamEnabled: [input: AgentTeamProfileSetEnabledInput];
  setAgentTeamMemberModel: [input: AgentTeamMemberModelInput];
  setAgentTeamMemberModels: [inputs: AgentTeamMemberModelInput[]];
  openWebnovelOnboarding: [];
  saveAgentTeam: [input: AgentTeamProfileSaveInput];
  chooseWorkspaceDirectory: [];
  resetWorkspaceDirectory: [];
  refreshCatalog: [];
  marketplaceSessionChange: [session: MarketplaceSession];
  agentTeamCatalogChange: [catalog: AgentTeamCatalogView];
  exportDiagnostics: [];
}>();
</script>

<template>
  <SettingsPage
    v-if="module.kind === 'settings'"
    :initial-category="module.initialCategory"
    :workspace-directory-path="module.workspaceDirectoryPath"
    :workspace-directory-loading="module.workspaceDirectoryLoading"
    @choose-workspace-directory="emit('chooseWorkspaceDirectory')"
    @reset-workspace-directory="emit('resetWorkspaceDirectory')"
    :permission-mode="module.permissionMode"
    :auto-save-enabled="module.autoSaveEnabled"
    :state-extraction-model-id="module.stateExtractionModelId"
    :version-history-enabled="module.versionHistoryEnabled"
    :language="module.language"
    :show-context-usage="module.showContextUsage"
    :text-attachment-max-characters="module.textAttachmentMaxCharacters"
    :context-compaction="module.contextCompaction"
    :show-in-menu-bar="module.showInMenuBar"
    :task-notification="module.taskNotification"
    :external-control-enabled="module.externalControlEnabled ?? false"
    :use-network-proxy="module.useNetworkProxy"
    :workspace-pane-layout="module.workspacePaneLayout"
    :default-text-view-mode="module.defaultTextViewMode"
    :body-text-formats="module.bodyTextFormats"
    :more-features-settings="module.moreFeaturesSettings"
    :workspace-agent-settings="module.workspaceAgentSettings"
    :creative-plot-stages="module.creativePlotStages"
    :long-agent-settings="module.longAgentSettings"
    :workspace-agent-loading="module.workspaceAgentLoading"
    :workspace-agent-saving="module.workspaceAgentSaving"
    :long-agent-loading="module.longAgentLoading"
    :long-agent-saving="module.longAgentSaving"
    :long-agent-error="module.longAgentError"
    :library-agent-settings="module.libraryAgentSettings"
    :library-agent-loading="module.libraryAgentLoading"
    :library-agent-saving="module.libraryAgentSaving"
    :model-usage-dashboard="module.modelUsageDashboard"
    :model-usage-loading="module.modelUsageLoading"
    :model-settings="module.modelSettings"
    :model-loading="module.modelLoading"
    :model-saving="module.modelSaving"
    :model-error="module.modelError"
    :model-test-message="module.modelTestMessage"
    :testing-model-id="module.testingModelId"
    :runtime-available="module.runtimeAvailable"
    @export-diagnostics="emit('exportDiagnostics')"
    @back="emit('back')"
    @update-permission-mode="emit('updatePermissionMode', $event)"
    @update-auto-save="emit('updateAutoSave', $event)"
    @update-state-extraction-model-id="
      emit('updateStateExtractionModelId', $event)
    "
    @update-version-history-enabled="
      emit('updateVersionHistoryEnabled', $event)
    "
    @update-language="emit('updateLanguage', $event)"
    @update-show-context-usage="emit('updateShowContextUsage', $event)"
    @update-text-attachment-max-characters="
      emit('updateTextAttachmentMaxCharacters', $event)
    "
    @update-context-compaction="emit('updateContextCompaction', $event)"
    @update-show-in-menu-bar="emit('updateShowInMenuBar', $event)"
    @update-task-notification="emit('updateTaskNotification', $event)"
    @update-external-control-enabled="
      emit('updateExternalControlEnabled', $event)
    "
    @update-use-network-proxy="emit('updateUseNetworkProxy', $event)"
    @update-workspace-pane-layout="emit('updateWorkspacePaneLayout', $event)"
    @update-default-text-view-mode="emit('updateDefaultTextViewMode', $event)"
    @update-body-text-format="emit('updateBodyTextFormat', $event)"
    @update-more-features="emit('updateMoreFeatures', $event)"
    @save-workspace-agents="emit('saveWorkspaceAgents', $event)"
    @retry-long-agents="emit('retryLongAgents')"
    @save-long-agents="emit('saveLongAgents', $event)"
    @save-library-agents="emit('saveLibraryAgents', $event)"
    @reset-library-agent="emit('resetLibraryAgent', $event)"
    @load-model-usage="emit('loadModelUsage', $event)"
    @load-models="emit('loadModels')"
    @save-models="emit('saveModels', $event)"
    @test-model="emit('testModel', $event)"
  />

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'agent-team'"
    class="agent-team-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="agent-team-expand-sidebar"
    :label="t('writingGuide')"
    @expand-left="emit('expandLeft')"
  >
    <p class="settings-field-hint">
      {{ t("singleAgentSettingsHint") }}
      <button
        type="button"
        class="secondary-button"
        @click="emit('openWebnovelOnboarding')"
      >
        {{ t("writingGuide") }}
      </button>
    </p>
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'directory'"
    class="workspace-settings-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="workspace-settings-expand-sidebar"
    :label="t('workspaceFolder')"
    @expand-left="emit('expandLeft')"
  >
    <WorkspaceDirectoryFeature
      :path="module.path"
      :loading="module.loading"
      @choose="emit('chooseWorkspaceDirectory')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'revision-analysis'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="t('revisionAnalysis')"
    @expand-left="emit('expandLeft')"
  >
    <RevisionAnalysisPage
      @open-entry="emit('openMaterialEntry', $event)"
      v-if="module.controller"
      :controller="module.controller"
      :writable-books="writableBooks"
      :active-book-key="activeBookKey"
      :models="module.models"
      :catalog-snapshot="module.catalogSnapshot"
      @refresh-catalog="emit('refreshCatalog')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'short-book-analysis'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="t('shortStoryAnalysis')"
    @expand-left="emit('expandLeft')"
  >
    <ShortBookAnalysisPage
      @open-entry="emit('openMaterialEntry', $event)"
      v-if="module.controller"
      :controller="module.controller"
      :models="module.models"
      :catalog-snapshot="module.catalogSnapshot"
      :writable-books="writableBooks"
      :active-book-key="activeBookKey"
      @refresh-catalog="emit('refreshCatalog')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'long-book-analysis'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="t('novelAnalysis')"
    @expand-left="emit('expandLeft')"
  >
    <LongBookAnalysisPage
      @open-entry="emit('openMaterialEntry', $event)"
      v-if="module.controller"
      :controller="module.controller"
      :models="module.models"
      :catalog-snapshot="module.catalogSnapshot"
      :writable-books="writableBooks"
      :active-book-key="activeBookKey"
      @refresh-catalog="emit('refreshCatalog')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'book-identity'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="identityT('title')"
    @expand-left="emit('expandLeft')"
  >
    <BookIdentityPage
      :models="module.models"
      :preferred-model-id="module.preferredModelId"
      @open-book="emit('openIdentityBook', $event)"
      @open-settings="emit('openImageSettings')"
      @create="emit('createIdentityBook')"
      @refresh-catalog="emit('refreshCatalog')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'long-material-pack'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="packT('title')"
    @expand-left="emit('expandLeft')"
  >
    <LongMaterialPackPage
      :models="module.models"
      :preferred-model-id="module.preferredModelId"
      @open-group="emit('openMaterialGroup', $event)"
      @open-entry="emit('openMaterialEntry', $event)"
      @open-long-book="emit('openLongBook', $event)"
      @refresh-catalog="emit('refreshCatalog')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'style-comparison'"
    class="style-comparison-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="marketplace-expand-sidebar"
    :label="t('styleComparison')"
    @expand-left="emit('expandLeft')"
  >
    <StyleComparisonPage
      :models="module.models"
      :preferred-model-id="module.preferredModelId"
      :writable-books="writableBooks"
      :active-book-key="activeBookKey"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'long-book-transformation'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="decompositionT('legacyTransformationTasks')"
    @expand-left="emit('expandLeft')"
  >
    <LongBookTransformationPage
      :models="module.models"
      :preferred-model-id="module.preferredModelId"
      :initial-job-id="module.initialJobId"
      @refresh-catalog="emit('refreshCatalog')"
      @open-target="emit('openTransformationTarget', $event)"
      @continue-writing="emit('continueWriting', $event)"
      @decompose="emit('decomposeForWriting')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'story-block-library'"
    class="story-block-library-frame"
    :left-collapsed="leftCollapsed"
    expand-button-class="workspace-settings-expand-sidebar"
    :label="storyBlockT('title')"
    @expand-left="emit('expandLeft')"
  >
    <StoryBlockLibraryPage
      :api="storyBlockApi"
      :initial-pack="storyBlockPack"
      @fuse-pack="emit('fuseStoryBlockPack', $event)"
      @adapt-pack="emit('adaptStoryBlockPack', $event)"
      @fuse-official-block="emit('fuseOfficialReferenceBlock', $event)"
      @adapt-official-block="emit('adaptOfficialReferenceBlock', $event)"
      @rewrite-pack="emit('rewriteStoryBlockPack', $event)"
      @decompose="emit('decomposeStoryBlocks')"
    />
  </WorkspaceFeatureFrame>

  <WorkspaceFeatureFrame
    v-else-if="module.kind === 'long-book-decomposition'"
    class="long-book-analysis-main-view"
    :left-collapsed="leftCollapsed"
    expand-button-class="long-book-analysis-expand-sidebar"
    :label="decompositionT('title')"
    @expand-left="emit('expandLeft')"
  >
    <LongBookDecompositionPage
      v-if="module.controller"
      :controller="module.controller"
      :models="module.models"
      :catalog-snapshot="module.catalogSnapshot"
      @refresh-catalog="emit('refreshCatalog')"
      @open="emit('openDecompositionRef', $event)"
      @open-target="emit('openDecompositionTarget', $event)"
      @open-story-block-pack="emit('openStoryBlockPack', $event)"
      @open-material-pack="emit('openMaterialPack', $event)"
      @continue-writing="emit('continueWriting', $event)"
      @open-legacy-transformation="emit('openLegacyTransformation')"
    />
  </WorkspaceFeatureFrame>

  <main
    v-else-if="module.kind === 'marketplace'"
    class="marketplace-main-view"
    :aria-label="t('skillMarketplace')"
  >
    <button
      v-if="leftCollapsed"
      class="icon-button marketplace-expand-sidebar"
      type="button"
      :aria-label="t('expandSidebar')"
      @click="emit('expandLeft')"
    >
      <AppIcon name="panel-left" :size="18" />
    </button>
    <SkillMarketplacePage />
  </main>

  <main
    v-else-if="module.kind === 'device-sync'"
    class="marketplace-main-view"
    :aria-label="t('deviceSync')"
  >
    <button
      v-if="leftCollapsed"
      class="pane-toggle-button"
      :aria-label="t('expandSidebarLabel')"
      @click="emit('expandLeft')"
    >
      <AppIcon name="panel-left" :size="18" />
    </button>
    <DeviceSyncPage
      :prepare-sync="module.prepareSync"
      :refresh-sync="module.refreshSync"
      @refresh-catalog="emit('refreshCatalog')"
    />
  </main>

  <main
    v-else-if="module.kind === 'cloud-backup'"
    class="marketplace-main-view"
    :aria-label="t('cloudBackup')"
  >
    <button
      v-if="leftCollapsed"
      class="icon-button marketplace-expand-sidebar"
      type="button"
      :aria-label="t('expandSidebar')"
      @click="emit('expandLeft')"
    >
      <AppIcon name="panel-left" :size="18" />
    </button>
    <CloudBackupPage active @refresh-catalog="emit('refreshCatalog')" />
  </main>

  <main
    v-else-if="module.kind === 'zhuque-detection'"
    class="zhuque-detection-main-view"
    :aria-label="t('aITextDetection')"
  >
    <button
      v-if="leftCollapsed"
      class="icon-button zhuque-detection-expand-sidebar"
      type="button"
      :aria-label="t('expandSidebar')"
      @click="emit('expandLeft')"
    >
      <AppIcon name="panel-left" :size="18" />
    </button>
    <ZhuqueDetectionPage />
  </main>

  <main
    v-else-if="module.kind === 'fanqie-download'"
    class="marketplace-main-view"
    :aria-label="fanqieT('title')"
  >
    <button
      v-if="leftCollapsed"
      class="icon-button marketplace-expand-sidebar"
      type="button"
      :aria-label="t('expandSidebar')"
      @click="emit('expandLeft')"
    >
      <AppIcon name="panel-left" :size="18" />
    </button>
    <FanqieDownloadPage />
  </main>
</template>
