import { invalidatePlotFusionRuntimeCaches } from "../extras/agents/plot-fusion/runtime-cache";
import { MaomaoCloudTeamCatalog } from "./services/maomaoCloudTeamCatalog";
import { maomaoCloudSkillService } from "./services/maomaoCloudSkillService";
import type { CommandEnvelope, CommandResult } from "@maomaoxiezuo/contracts";
import { createCloudBackupFeature } from "../extras/cloud-backup/create-service";
import { createDesktopDeviceSync } from "../extras/device-sync";
import { AgentTeamConfigStore } from "./agent-team-config-store";
import { AppAlertStore } from "./app-alert-store";
import { AppearanceService } from "./appearance-service";
import { createExtrasAgentService } from "../extras/agents";
import { GeneralSettingsStore } from "./general-settings-store";
import { VoiceService } from "./voice/voice-service";
import { ImageService } from "./image/image-service";
import { imageSmokeOptions } from "./image/image-smoke-transport";
import { CoverRenderService } from "../extras/book-identity/cover-render-service";
import { voiceSmokeOptions } from "./smoke-voice-transport";
import { modelSmokeOptions } from "./smoke-model-config";
import { LibraryAgentConfigStore } from "./library-agent-config-store";
import { LongAgentConfigStore } from "./long-agent-config-store";
import { ModelConfigStore } from "./model-config-store";
import { maomaoWritingModelService } from "./services/maomaoWritingModelService";
import { maomaoAuthService } from "./services/maomaoAuthService";
import { ModelUsageStore } from "./model-usage-store";
import { SoftwareTokenUsageReporter } from "./software-token-usage-reporter";
import type { StartupLog } from "./startup-log";
import { UpdateService } from "./update-service";
import { WorkspaceAgentConfigStore } from "./workspace-agent-config-store";
import { WorkspaceDirectoryStore } from "./workspace-directory-store";
import { installationDirectory } from "./installation-directory-guard";
import { join } from "node:path";

interface DesktopServiceOptions {
  userDataPath: string;
  appVersion: string;
  command: (command: CommandEnvelope) => Promise<CommandResult>;
  busy: () => boolean;
  installUpdate: () => void;
  confirmUpdateInstall: () => Promise<boolean>;
}

/** Construction has no network dependency; optional refreshes start separately. */
export function createDesktopServices(options: DesktopServiceOptions) {
  maomaoAuthService.onSessionChange(invalidatePlotFusionRuntimeCaches);
  const { userDataPath, command } = options;
  const modelConfigStore = new ModelConfigStore(userDataPath, {
    appVersion: options.appVersion,
    ...(process.env.MAOMAOXIEZUO_SMOKE !== "1"
      ? { writingModelCatalog: maomaoWritingModelService }
      : {}),
    ...modelSmokeOptions()
  });
  const modelUsageStore = new ModelUsageStore(userDataPath);
  const workspaceDirectoryStore = new WorkspaceDirectoryStore(
    userDataPath,
    installationDirectory(process.execPath)
  );
  const workspaceDirectory = async () =>
    (await workspaceDirectoryStore.list()).path;
  const imageService = new ImageService(
    userDataPath,
    process.env.MAOMAOXIEZUO_SMOKE === "1" ? imageSmokeOptions() : undefined
  );
  const agentTeamConfigStore = new AgentTeamConfigStore(
    userDataPath,
    process.env.MAOMAOXIEZUO_SMOKE === "1"
      ? undefined
      : new MaomaoCloudTeamCatalog(maomaoCloudSkillService),
    (modelId) => modelConfigStore.resolve(modelId)
  );
  return {
    imageService,
    coverRenderService: new CoverRenderService(command, imageService),
    modelConfigStore,
    modelUsageStore,
    softwareTokenUsageReporter: new SoftwareTokenUsageReporter(
      userDataPath,
      modelUsageStore
    ),
    workspaceAgentConfigStore: new WorkspaceAgentConfigStore(userDataPath),
    agentTeamConfigStore,
    libraryAgentConfigStore: new LibraryAgentConfigStore(userDataPath),
    longAgentConfigStore: new LongAgentConfigStore(userDataPath),
    extrasAgentService: createExtrasAgentService(userDataPath, {
      auth: maomaoAuthService,
      getAccountId: async () => {
        const status = await maomaoAuthService.getStatus();
        return status.authenticated ? (status.user?.id ?? null) : null;
      }
    }),
    workspaceDirectoryStore,
    appearanceService: new AppearanceService(userDataPath),
    generalSettingsStore: new GeneralSettingsStore(userDataPath),
    voiceService: new VoiceService(
      userDataPath,
      process.env.MAOMAOXIEZUO_SMOKE === "1" ? voiceSmokeOptions() : undefined
    ),
    updateService: new UpdateService(options.installUpdate, {
      installMarkerPath: join(userDataPath, "update-install.json"),
      confirmInstall: options.confirmUpdateInstall
    }),
    appAlertStore: new AppAlertStore(userDataPath),
    cloudBackupService: createCloudBackupFeature(
      userDataPath,
      workspaceDirectory,
      command
    ),
    deviceSyncService: createDesktopDeviceSync(userDataPath, {
      workspaceDirectory,
      command,
      busy: options.busy,
      models: modelConfigStore
    })
  };
}

export function refreshDesktopServices(
  services: ReturnType<typeof createDesktopServices>,
  log: StartupLog
): void {
  void services.softwareTokenUsageReporter
    .reportAtStartup()
    .catch((error: unknown) => {
      log.write("usage-report.failed", { error });
    });
  void services.modelConfigStore.initialize().catch((error: unknown) => {
    log.write("model-config.failed", { error });
  });
  void services.modelConfigStore
    .list()
    .then((settings) =>
      services.modelUsageStore.syncConfiguredModels(settings.models)
    )
    .catch((error: unknown) => {
      log.write("model-usage.failed", { error });
    });
}
