import { formatError, getErrorDetail } from "../i18n/errors";
import { createScopedTranslator } from "../i18n";
import {
  withAgentTeamEnabled,
  withAgentTeamMemberModel,
  withAgentTeamMemberModels,
  type AgentTeamMemberModelInput,
  type AgentTeamProfileCreateInput,
  type AgentTeamProfileRenameInput,
  type AgentTeamProfileSaveInput,
  type AgentTeamProfileSetEnabledInput,
  type AgentTeamProfileTargetInput,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts";
import { systemEventCenter } from "../events/systemEventCenter";
import type { useSettingsStore } from "../stores/settingsStore";
import type { ModelSettingsNotifications } from "./useModelSettingsCoordinator";

const t = createScopedTranslator("workspace");

export interface AgentTeamCatalogCoordinatorContext {
  api(): MaomaoxiezuoApi | undefined;
  settingsStore: ReturnType<typeof useSettingsStore>;
  notifications: ModelSettingsNotifications;
}

export function useAgentTeamCatalogCoordinator(
  context: AgentTeamCatalogCoordinatorContext
) {
  const { settingsStore, notifications: uiMessage } = context;
  let catalogRevision = 0;

  systemEventCenter.subscribe("agentTeams.prompt_saved", () => {
    const api = context.api();
    if (api) void restoreAgentTeamCatalog(api);
  });

  async function loadAgentTeamSettings(): Promise<void> {
    const api = context.api();
    if (!api) return;
    try {
      await settingsStore.ensureAgentTeamsLoaded(() => api.agentTeams.list());
    } catch (error: unknown) {
      uiMessage.error(
        formatError(
          error,
          t("settingsFeatureCoordinator.failedToLoadAgentTeamSettings")
        )
      );
    }
  }

  async function mutateAgentTeamCatalog(
    operation: () => ReturnType<MaomaoxiezuoApi["agentTeams"]["list"]>,
    successMessage: string,
    fallbackMessage: string
  ): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.agentTeamSaving) return;
    const revision = ++catalogRevision;
    settingsStore.agentTeamSaving = true;
    try {
      const snapshot = await operation();
      if (revision === catalogRevision)
        settingsStore.markLoaded("agentTeams", snapshot);
      uiMessage.success(successMessage);
    } catch (error: unknown) {
      uiMessage.error(formatError(error, fallbackMessage));
    } finally {
      settingsStore.agentTeamSaving = false;
    }
  }

  async function createAgentTeam(
    input: AgentTeamProfileCreateInput
  ): Promise<void> {
    const api = context.api();
    if (!api) return;
    await mutateAgentTeamCatalog(
      () => api.agentTeams.create(input),
      t("settingsFeatureCoordinator.agentTeamCreated"),
      t("settingsFeatureCoordinator.failedToCreateAgentTeam")
    );
  }

  async function renameAgentTeam(
    input: AgentTeamProfileRenameInput
  ): Promise<void> {
    const api = context.api();
    if (!api) return;
    await mutateAgentTeamCatalog(
      () => api.agentTeams.rename(input),
      t("settingsFeatureCoordinator.agentTeamRenamed"),
      t("settingsFeatureCoordinator.failedToRenameAgentTeam")
    );
  }

  async function deleteAgentTeam(
    input: AgentTeamProfileTargetInput
  ): Promise<void> {
    const api = context.api();
    if (!api) return;
    await mutateAgentTeamCatalog(
      () => api.agentTeams.delete(input),
      t("settingsFeatureCoordinator.agentTeamDeleted"),
      t("settingsFeatureCoordinator.failedToDeleteAgentTeam")
    );
  }

  /**
   * Switching a team on or off is quick and reversible, so it must not raise
   * the page-wide saving flag: every control binds that flag to `disabled`,
   * and a round trip would grey the whole page out and back. Show the result
   * at once, then settle on Main's snapshot; Main serializes catalog writes,
   * so only the newest reply needs to be applied.
   */
  async function setAgentTeamEnabled(
    input: AgentTeamProfileSetEnabledInput
  ): Promise<void> {
    const api = context.api();
    const catalog = settingsStore.agentTeamCatalog;
    const team = catalog?.teams.find(
      (candidate) => candidate.id === input.teamId
    );
    if (!api || !catalog || !team || settingsStore.agentTeamSaving) return;
    const revision = ++catalogRevision;
    settingsStore.markLoaded("agentTeams", {
      ...catalog,
      enabledTeamIds: withAgentTeamEnabled(
        catalog.enabledTeamIds,
        team,
        input.enabled,
        input.workspaceType
      )
    });
    try {
      const snapshot = await api.agentTeams.setEnabled(input);
      if (revision === catalogRevision) {
        settingsStore.markLoaded("agentTeams", snapshot);
      }
      uiMessage.success(
        input.enabled
          ? t("settingsFeatureCoordinator.teamEnabledItWillBeUsedForTheNext")
          : t("settingsFeatureCoordinator.teamDisabledItWillNoLongerBeUsedFor")
      );
    } catch (error: unknown) {
      uiMessage.error(
        formatError(
          error,
          t("settingsFeatureCoordinator.failedToUpdateTeamStatus")
        )
      );
      if (revision === catalogRevision) await restoreAgentTeamCatalog(api);
    }
  }

  /** Drop the optimistic switch state by reading Main's authoritative catalog. */
  async function restoreAgentTeamCatalog(api: MaomaoxiezuoApi): Promise<void> {
    const revision = catalogRevision;
    try {
      const snapshot = await api.agentTeams.list();
      if (revision === catalogRevision)
        settingsStore.markLoaded("agentTeams", snapshot);
    } catch {
      // Keep the current view; the failure toast has already been shown.
    }
  }

  async function saveAgentTeamSettings(
    input: AgentTeamProfileSaveInput
  ): Promise<void> {
    const api = context.api();
    if (!api) return;
    await mutateAgentTeamCatalog(
      () => api.agentTeams.save(input),
      t("settingsFeatureCoordinator.agentTeamSaved"),
      t("settingsFeatureCoordinator.failedToSaveAgentTeamSettings")
    );
  }

  async function setAgentTeamMemberModel(
    input: AgentTeamMemberModelInput
  ): Promise<void> {
    const api = context.api();
    const catalog = settingsStore.agentTeamCatalog;
    if (!api || !catalog) return;
    const revision = ++catalogRevision;
    settingsStore.markLoaded("agentTeams", {
      ...catalog,
      memberModelBindings: withAgentTeamMemberModel(
        catalog.memberModelBindings,
        input
      )
    });
    try {
      const snapshot = await api.agentTeams.setMemberModel(input);
      if (revision === catalogRevision)
        settingsStore.markLoaded("agentTeams", snapshot);
    } catch (error: unknown) {
      uiMessage.error(
        formatError(
          error,
          t("settingsFeatureCoordinator.failedToSaveAgentTeamSettings")
        )
      );
      if (revision === catalogRevision) await restoreAgentTeamCatalog(api);
    }
  }

  async function setAgentTeamMemberModels(
    inputs: AgentTeamMemberModelInput[]
  ): Promise<void> {
    const api = context.api();
    const catalog = settingsStore.agentTeamCatalog;
    if (!api || !catalog || inputs.length === 0) return;
    const revision = ++catalogRevision;
    settingsStore.markLoaded("agentTeams", {
      ...catalog,
      memberModelBindings: withAgentTeamMemberModels(
        catalog.memberModelBindings,
        inputs
      )
    });
    try {
      const snapshot = await api.agentTeams.setMemberModels({
        bindings: inputs
      });
      if (revision === catalogRevision)
        settingsStore.markLoaded("agentTeams", snapshot);
      uiMessage.success(
        t("settingsFeatureCoordinator.agentTeamMemberModelsSet")
      );
    } catch (error: unknown) {
      uiMessage.error(
        formatError(
          error,
          t("settingsFeatureCoordinator.failedToSaveAgentTeamSettings")
        )
      );
      if (revision === catalogRevision) await restoreAgentTeamCatalog(api);
    }
  }

  async function downloadAgentTeam(
    input: AgentTeamProfileTargetInput
  ): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.agentTeamSaving) return;
    settingsStore.agentTeamSaving = true;
    try {
      const result = await api.agentTeams.download(input);
      if (result.status === "saved") {
        uiMessage.success(
          t("settingsFeatureCoordinator.agentTeamArchiveDownloaded")
        );
      }
    } catch (error: unknown) {
      uiMessage.error(
        formatError(
          error,
          t("settingsFeatureCoordinator.failedToDownloadAgentTeam")
        )
      );
    } finally {
      settingsStore.agentTeamSaving = false;
    }
  }

  async function installAgentTeam(): Promise<void> {
    const api = context.api();
    if (
      !api ||
      settingsStore.agentTeamSaving ||
      settingsStore.agentTeamInstalling
    )
      return;
    settingsStore.agentTeamInstalling = true;
    try {
      const result = await api.agentTeams.install();
      if (result.status === "installed") {
        settingsStore.markLoaded("agentTeams", result.catalog);
        uiMessage.success(
          t("settingsFeatureCoordinator.agentTeamInstalled", {
            teamName: result.teamName
          })
        );
      }
    } catch (error: unknown) {
      const fallback = t("settingsFeatureCoordinator.failedToInstallAgentTeam");
      const detail = getErrorDetail(error);
      uiMessage.error(detail ? `${fallback} ${detail}` : fallback);
    } finally {
      settingsStore.agentTeamInstalling = false;
    }
  }

  return {
    loadAgentTeamSettings,
    createAgentTeam,
    renameAgentTeam,
    deleteAgentTeam,
    setAgentTeamEnabled,
    setAgentTeamMemberModel,
    setAgentTeamMemberModels,
    saveAgentTeamSettings,
    downloadAgentTeam,
    installAgentTeam
  };
}
