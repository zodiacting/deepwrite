import type {
  AppLanguage,
  BodyTextFormats,
  AgentTeamCatalogView,
  CatalogSnapshot,
  ContextCompactionSettings,
  CreativePlotStage,
  GeneralPermissionMode,
  LibraryAgentSettings,
  LongAgentSettings,
  ModelConfig,
  MarketplaceSession,
  ModelSettings,
  MoreFeaturesSettings,
  ModelUsageDashboard,
  SkillLibrary,
  TextViewMode,
  WorkspacePaneLayout,
  WorkspaceAgentSettings
} from "@maomaoxiezuo/contracts";
import type { LongBookAnalysisController } from "../extras/long-book-analysis/useLongBookAnalysis";
import type { SubagentAuthoringController } from "../composables/useSubagentAuthoring";

export interface SettingsFeatureModule {
  kind: "settings";
  initialCategory: string;
  workspaceDirectoryPath: string | null;
  workspaceDirectoryLoading: boolean;
  permissionMode: GeneralPermissionMode;
  autoSaveEnabled: boolean;
  stateExtractionModelId: string;
  versionHistoryEnabled: boolean;
  language: AppLanguage;
  showContextUsage: boolean;
  textAttachmentMaxCharacters: number;
  contextCompaction: ContextCompactionSettings;
  showInMenuBar: boolean;
  taskNotification: boolean;
  externalControlEnabled?: boolean;
  useNetworkProxy: boolean;
  workspacePaneLayout: WorkspacePaneLayout;
  defaultTextViewMode: TextViewMode;
  bodyTextFormats: BodyTextFormats;
  moreFeaturesSettings: MoreFeaturesSettings;
  workspaceAgentSettings: readonly WorkspaceAgentSettings[];
  creativePlotStages: readonly CreativePlotStage[];
  longAgentSettings: LongAgentSettings | null;
  workspaceAgentLoading: boolean;
  workspaceAgentSaving: boolean;
  longAgentLoading: boolean;
  longAgentSaving: boolean;
  longAgentError: string | null;
  libraryAgentSettings: LibraryAgentSettings | null;
  libraryAgentLoading: boolean;
  libraryAgentSaving: boolean;
  modelUsageDashboard: ModelUsageDashboard | null;
  modelUsageLoading: boolean;
  modelSettings: ModelSettings | null;
  modelLoading: boolean;
  modelSaving: boolean;
  modelError: string | null;
  modelTestMessage: string | null;
  testingModelId: string | null;
  runtimeAvailable: boolean;
}

export interface AgentTeamFeatureModule {
  kind: "agent-team";
  installing?: boolean;
  navigationEpoch: number;
  catalog: AgentTeamCatalogView | null;
  models: readonly ModelConfig[];
  skills: readonly SkillLibrary[];
  preferredModelId: string | null;
  loading: boolean;
  saving: boolean;
  loadError: string | null;
  runtimeAvailable: boolean;
  authoring: SubagentAuthoringController | null;
}

export interface DirectoryFeatureModule {
  kind: "directory";
  path: string | null;
  loading: boolean;
}

export interface LongBookAnalysisFeatureModule {
  kind: "long-book-analysis";
  controller: LongBookAnalysisController | null;
  models: readonly ModelConfig[];
  catalogSnapshot: CatalogSnapshot | null;
}

export interface MarketplaceFeatureModule {
  kind: "marketplace";
  catalogSnapshot: CatalogSnapshot | null;
  session: MarketplaceSession | null;
}

export interface DeviceSyncFeatureModule {
  kind: "device-sync";
  prepareSync(): Promise<boolean>;
  refreshSync(): Promise<void>;
}

export interface CloudBackupFeatureModule {
  kind: "cloud-backup";
}

export interface ZhuqueDetectionFeatureModule {
  kind: "zhuque-detection";
}

export interface FanqieDownloadFeatureModule {
  kind: "fanqie-download";
}

export type WorkspaceFeatureModule =
  | { kind: "story-block-library" }
  | {
      kind: "long-book-decomposition";
      controller:
        | import("../extras/long-book-decomposition/useLongBookDecomposition").LongBookDecompositionController
        | null;
      models: readonly ModelConfig[];
      catalogSnapshot: CatalogSnapshot | null;
    }
  | {
      kind: "long-book-transformation";
      models: readonly ModelConfig[];
      preferredModelId: string | null;
      initialJobId: string | null;
    }
  | {
      kind: "revision-analysis";
      controller:
        | import("../extras/revision-analysis/useRevisionAnalysis").RevisionAnalysisController
        | null;
      models: readonly ModelConfig[];
      catalogSnapshot: CatalogSnapshot | null;
    }
  | {
      kind: "short-book-analysis";
      controller:
        | import("../extras/short-book-analysis/useShortBookAnalysis").ShortBookAnalysisController
        | null;
      models: readonly ModelConfig[];
      catalogSnapshot: CatalogSnapshot | null;
    }
  | SettingsFeatureModule
  | AgentTeamFeatureModule
  | DirectoryFeatureModule
  | {
      kind: "style-comparison" | "book-identity" | "long-material-pack";
      models: readonly ModelConfig[];
      preferredModelId: string | null;
    }
  | LongBookAnalysisFeatureModule
  | MarketplaceFeatureModule
  | DeviceSyncFeatureModule
  | CloudBackupFeatureModule
  | ZhuqueDetectionFeatureModule
  | FanqieDownloadFeatureModule;
