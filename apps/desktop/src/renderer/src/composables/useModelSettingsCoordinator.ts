import { formatError, getErrorDetail } from "../i18n/errors";
import { createScopedTranslator } from "../i18n";
import type {
  MaomaoxiezuoApi,
  ModelConfigInput,
  ModelSettings,
  ModelSettingsInput,
  ModelUsageQueryInput
} from "@maomaoxiezuo/contracts";
import { useSettingsStore } from "../stores/settingsStore";
import { selectableModelSettings } from "../utils/selectableModelSettings";
import { useSiteOfficialModelSettings } from "./useSiteOfficialModelSettings";

const t = createScopedTranslator("workspace.modelSettingsCoordinator");

// Save and provider failure reasons need longer than the default toast to read.
const MODEL_ERROR_TOAST_MS = 8_000;

export interface ModelSettingsNotifications {
  error(message: string, options?: { duration?: number }): void;
  info(message: string): void;
  success(message: string): void;
  warning(message: string): void;
}

export interface ModelSettingsCoordinatorContext {
  api(): MaomaoxiezuoApi | undefined;
  settingsStore: ReturnType<typeof useSettingsStore>;
  notifications: ModelSettingsNotifications;
  onModelsLoaded(settings: ModelSettings): void;
}

function errorMessage(error: unknown, fallback: string): string {
  return formatError(error, fallback);
}

export function useModelSettingsCoordinator(
  context: ModelSettingsCoordinatorContext
) {
  const { settingsStore, notifications: uiMessage } = context;
  let modelUsageRequestSequence = 0;
  let modelSettingsRequestSequence = 0;
  let lastPublishedModelSettings: ModelSettings | null = null;

  function applyLoadedModelSettings(settings: ModelSettings): void {
    if (settingsStore.modelSettings !== settings) {
      settingsStore.markLoaded("models", settings);
    }
    if (lastPublishedModelSettings === settings) return;
    lastPublishedModelSettings = settings;
    context.onModelsLoaded(selectableModelSettings(settings));
  }

  async function loadModelSettings(refresh = false): Promise<void> {
    const api = context.api();
    if (!api) return;
    const requestSequence = ++modelSettingsRequestSequence;
    const previousSettings = settingsStore.modelSettings;
    try {
      const settings = refresh
        ? await api.models.list()
        : await settingsStore.ensureModelsLoaded(() => api.models.list());
      if (
        requestSequence !== modelSettingsRequestSequence ||
        (settingsStore.modelSettings !== previousSettings &&
          settingsStore.modelSettings !== settings)
      ) {
        return;
      }
      settingsStore.modelError = null;
      applyLoadedModelSettings(settings);
      if (settings.maomaoWritingMessage)
        uiMessage.warning(settings.maomaoWritingMessage);
    } catch (error) {
      if (requestSequence !== modelSettingsRequestSequence) return;
      settingsStore.modelError =
        getErrorDetail(error) ?? t("failedToLoadOfficialModels");
      uiMessage.warning(settingsStore.modelError);
    }
  }

  async function refreshModelSettings(): Promise<void> {
    settingsStore.invalidate("models");
    await loadModelSettings();
    if (settingsStore.modelError) {
      uiMessage.error(settingsStore.modelError);
    }
  }

  async function loadAppAlerts(): Promise<void> {
    const api = context.api()?.appAlerts;
    if (!api) return;
    try {
      const snapshot = await api.get();
      settingsStore.modelAlertMessages = [...snapshot.modelMessages];
      if (snapshot.shouldShowDesktop) {
        settingsStore.startupAlertMessages = [...snapshot.desktopMessages];
        settingsStore.startupAlertRevision = snapshot.desktopRevision;
      }
    } catch (error: unknown) {
      console.warn(
        "DeepWrite app alerts could not be loaded:",
        errorMessage(error, "unknown error")
      );
    }
  }

  function closeStartupAlert(): void {
    const revision = settingsStore.startupAlertRevision;
    settingsStore.startupAlertMessages = [];
    settingsStore.startupAlertRevision = "";
    const api = context.api()?.appAlerts;
    if (!revision || !api) return;
    void api.acknowledgeDesktop(revision).catch((error: unknown) => {
      console.warn(
        "DeepWrite desktop alert acknowledgement could not be saved:",
        errorMessage(error, "unknown error")
      );
    });
  }

  async function loadModelUsage(
    input: ModelUsageQueryInput = settingsStore.modelUsageQuery
  ): Promise<void> {
    const api = context.api()?.modelUsage;
    if (!api) return;
    const query = {
      ...(input.startAt ? { startAt: input.startAt } : {}),
      ...(input.endAt ? { endAt: input.endAt } : {}),
      ...(input.modelConfigIds?.length
        ? { modelConfigIds: [...input.modelConfigIds] }
        : {}),
      ...(input.managedBy ? { managedBy: input.managedBy } : {}),
      ...(input.modules?.length ? { modules: [...input.modules] } : {})
    } satisfies ModelUsageQueryInput;
    const requestSequence = ++modelUsageRequestSequence;
    settingsStore.modelUsageLoading = true;
    settingsStore.modelUsageError = null;
    try {
      const dashboard = await api.query(query);
      if (requestSequence !== modelUsageRequestSequence) return;
      settingsStore.modelUsageDashboard = dashboard;
      settingsStore.modelUsageQuery = query;
    } catch (error: unknown) {
      if (requestSequence !== modelUsageRequestSequence) return;
      settingsStore.modelUsageError = errorMessage(
        error,
        t("failedToLoadModelUsage")
      );
      uiMessage.warning(settingsStore.modelUsageError);
    } finally {
      if (requestSequence === modelUsageRequestSequence) {
        settingsStore.modelUsageLoading = false;
      }
    }
  }

  async function queryOfficialModelUsage(api: MaomaoxiezuoApi) {
    return api.modelUsage.query({ managedBy: "deepwrite-official" });
  }

  async function queryOfficialBalance(api: MaomaoxiezuoApi) {
    try {
      return await api.models.queryOfficialBalance();
    } catch (error: unknown) {
      uiMessage.warning(
        errorMessage(error, t("failedToQueryOfficialModelSpending"))
      );
      return null;
    }
  }

  async function loadOfficialModels(): Promise<void> {
    const api = context.api();
    if (!api) return;
    try {
      const snapshot = await settingsStore.ensureOfficialModelsLoaded(
        async () => {
          const settings = await api.models.refreshOfficial();
          const [usageDashboard, balance] = await Promise.all([
            queryOfficialModelUsage(api),
            queryOfficialBalance(api)
          ]);
          return { settings, usageDashboard, balance };
        }
      );
      applyLoadedModelSettings(snapshot.settings);
    } catch (error: unknown) {
      uiMessage.error(errorMessage(error, t("failedToLoadOfficialModels")));
    }
  }

  async function saveOfficialToken(apiKey: string): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.officialModelsSaving) return;
    settingsStore.officialModelsSaving = true;
    try {
      const settings = await api.models.saveOfficialToken(apiKey);
      const [usageDashboard, balance] = await Promise.all([
        queryOfficialModelUsage(api),
        queryOfficialBalance(api)
      ]);
      settingsStore.markLoaded("officialModels", {
        settings,
        usageDashboard,
        balance
      });
      applyLoadedModelSettings(settings);
      uiMessage.success(
        t("officialTokenSavedSecurelyOfficialModelsAreReadyTo")
      );
    } catch (error: unknown) {
      uiMessage.error(errorMessage(error, t("failedToSaveOfficialToken")));
    } finally {
      settingsStore.officialModelsSaving = false;
    }
  }

  async function clearOfficialToken(): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.officialModelsSaving) return;
    settingsStore.officialModelsSaving = true;
    try {
      const settings = await api.models.clearOfficialToken();
      const [usageDashboard, balance] = await Promise.all([
        queryOfficialModelUsage(api),
        queryOfficialBalance(api)
      ]);
      settingsStore.markLoaded("officialModels", {
        settings,
        usageDashboard,
        balance
      });
      applyLoadedModelSettings(settings);
      uiMessage.info(t("officialTokenRemovedUsageHistoryRemainsInTheLocal"));
    } catch (error: unknown) {
      uiMessage.error(errorMessage(error, t("failedToRemoveOfficialToken")));
    } finally {
      settingsStore.officialModelsSaving = false;
    }
  }

  async function setOfficialModelEnabled(
    modelId: string,
    enabled: boolean
  ): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.officialModelsSaving) return;
    settingsStore.officialModelsSaving = true;
    try {
      const settings = await api.models.setOfficialModelEnabled(
        modelId,
        enabled
      );
      settingsStore.markLoaded("officialModels", {
        settings,
        usageDashboard: settingsStore.officialModelUsageDashboard,
        balance: settingsStore.officialModelBalance
      });
      applyLoadedModelSettings(settings);
      uiMessage.success(
        enabled
          ? t("modelEnabledAndAddedToModelSettings")
          : t("modelDisabledAndHiddenFromModelSettings")
      );
    } catch (error: unknown) {
      uiMessage.error(errorMessage(error, t("failedToUpdateModelStatus")));
    } finally {
      settingsStore.officialModelsSaving = false;
    }
  }

  async function saveModelSettings(
    settings: ModelSettingsInput
  ): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.modelSaving) return;
    settingsStore.modelSaving = true;
    settingsStore.modelError = null;
    settingsStore.modelTestMessage = null;
    try {
      const saved = await api.models.save(settings);
      applyLoadedModelSettings(saved);
      settingsStore.modelTestMessage = t(
        "modelSettingsSavedAndAppliedToSubsequentConversations"
      );
      uiMessage.success(settingsStore.modelTestMessage);
    } catch (error: unknown) {
      settingsStore.modelError =
        getErrorDetail(error) ?? t("failedToSaveModelSettings");
      uiMessage.error(settingsStore.modelError, {
        duration: MODEL_ERROR_TOAST_MS
      });
    } finally {
      settingsStore.modelSaving = false;
    }
  }

  async function refreshFreeModels(): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.freeModelsRefreshing) return;
    settingsStore.freeModelsRefreshing = true;
    settingsStore.modelError = null;
    try {
      const settings = await api.models.refreshFree();
      applyLoadedModelSettings(settings);
      uiMessage.success(t("freeModelListRefreshed"));
    } catch (error: unknown) {
      settingsStore.modelError = errorMessage(
        error,
        t("failedToRefreshFreeModelSettings")
      );
      uiMessage.error(settingsStore.modelError);
    } finally {
      settingsStore.freeModelsRefreshing = false;
    }
  }

  async function setFreeModelEnabled(
    modelId: string,
    enabled: boolean
  ): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.freeModelsSaving) return;
    settingsStore.freeModelsSaving = true;
    try {
      const settings = await api.models.setFreeModelEnabled(modelId, enabled);
      applyLoadedModelSettings(settings);
      uiMessage.success(
        enabled
          ? t("freeModelEnabledAndAddedToModelSettings")
          : t("freeModelDisabledAndHiddenFromModelSettings")
      );
    } catch (error: unknown) {
      uiMessage.error(errorMessage(error, t("failedToUpdateFreeModelStatus")));
    } finally {
      settingsStore.freeModelsSaving = false;
    }
  }

  async function testModel(model: ModelConfigInput): Promise<void> {
    const api = context.api();
    if (!api || settingsStore.testingModelId) return;
    settingsStore.testingModelId = model.id;
    settingsStore.modelError = null;
    settingsStore.modelTestMessage = null;
    try {
      const result = await api.models.test(model);
      settingsStore.modelTestMessage = result.message;
      if (
        Number.isInteger(result.contextWindow) &&
        Number.isInteger(result.maxTokens)
      ) {
        settingsStore.lastModelTestCapacity = {
          modelId: result.modelId,
          contextWindow: result.contextWindow,
          maxTokens: result.maxTokens
        };
      }
      uiMessage.success(result.message);
    } catch (error: unknown) {
      const headline = t("modelConnectionTestFailed");
      const reason = getErrorDetail(error);
      settingsStore.modelError =
        reason && reason !== headline
          ? t("modelConnectionTestFailedWithReason", { reason })
          : headline;
      uiMessage.error(settingsStore.modelError, {
        duration: MODEL_ERROR_TOAST_MS
      });
    } finally {
      settingsStore.testingModelId = null;
    }
  }

  const siteOfficialModelSettings = useSiteOfficialModelSettings({
    api: context.api,
    settingsStore,
    notifications: uiMessage,
    applyLoadedModelSettings,
    loadModelSettings
  });

  return {
    ...siteOfficialModelSettings,
    loadModelSettings,
    refreshModelSettings,
    loadAppAlerts,
    closeStartupAlert,
    loadModelUsage,
    loadOfficialModels,
    saveOfficialToken,
    clearOfficialToken,
    setOfficialModelEnabled,
    saveModelSettings,
    refreshFreeModels,
    setFreeModelEnabled,
    testModel
  };
}
