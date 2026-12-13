import { join } from "node:path";
import { withConfigurationLock } from "./configuration-lock";
import {
  ModelConfigInputSchema,
  ModelSettingsInputSchema,
  type AgentProviderRuntimeConfig,
  type SyncedModelChange,
  type SyncModelEntry,
  type ModelConfigInput,
  type OfficialModelBalance,
  type ModelSettings,
  type ModelSettingsInput
} from "@maomaoxiezuo/contracts";
import {
  DeepWriteFreeModelCatalogStore,
  type DeepWriteFreeModelCatalog
} from "./deepwrite-free-model-config";
import {
  DeepWriteOfficialModelCatalogStore,
  type DeepWriteOfficialModelCatalog
} from "./deepwrite-official-model-config";
import {
  ModelConfigPersistence,
  type ModelConfigState
} from "./model-config-persistence";
import {
  synchronizeState,
  toPublicSettings,
  withDeepWriteFreeApiKeys,
  type ModelConfigSnapshot
} from "./model-config-state";
import {
  changeOfficialToken,
  editModelSettings,
  setFreeModelEnabled,
  setOfficialModelEnabled
} from "./model-config-mutations";
import {
  applySyncedModelChanges,
  customSyncEntries
} from "./model-config-sync";
import {
  decryptModelKey,
  officialTokenSuffix,
  resolveDraftModel,
  resolveSavedModel
} from "./model-config-runtime";
import { synchronizeMaomaoWritingModels } from "./maomao-writing-models";
import {
  catalogFailureMessage,
  type MaomaoWritingModelService
} from "./services/maomaoWritingModelService";

interface FreeModelCatalogReader {
  initialize(): Promise<void>;
  getCatalog(): Promise<DeepWriteFreeModelCatalog>;
  refreshCatalog?(): Promise<DeepWriteFreeModelCatalog>;
}

interface OfficialModelCatalogReader {
  initialize(): Promise<void>;
  getCatalog(): Promise<DeepWriteOfficialModelCatalog>;
  refreshCatalog?(): Promise<DeepWriteOfficialModelCatalog>;
  queryBalance?(currentKeySuffix?: string): Promise<OfficialModelBalance>;
}

export interface ModelConfigStoreOptions {
  appVersion?: string;
  freeModelCatalog?: FreeModelCatalogReader;
  officialModelCatalog?: OfficialModelCatalogReader;
  writingModelCatalog?: Pick<
    MaomaoWritingModelService,
    "getCatalog" | "resolveRuntime"
  >;
}

interface CatalogRefreshOptions {
  refreshWriting?: boolean;
  refreshFree?: boolean;
  refreshOfficial?: boolean;
}

function publicSettings(state: ModelConfigSnapshot): ModelSettings {
  return {
    ...toPublicSettings(
      state.settings,
      state.secrets,
      state.freeCatalog,
      state.officialCatalog
    ),
    ...(state.maomaoWritingMessage
      ? { maomaoWritingMessage: state.maomaoWritingMessage }
      : {})
  };
}

export class ModelConfigStore {
  private readonly persistence: ModelConfigPersistence;
  private readonly settingsPath: string;
  private readonly freeModelCatalog: FreeModelCatalogReader;
  private readonly officialModelCatalog: OfficialModelCatalogReader;
  private writeChain: Promise<void> = Promise.resolve();
  private readonly writingModelCatalog: ModelConfigStoreOptions["writingModelCatalog"];

  constructor(userDataPath: string, options: ModelConfigStoreOptions = {}) {
    this.writingModelCatalog = options.writingModelCatalog;
    this.settingsPath = join(userDataPath, "config", "models.json");
    this.persistence = new ModelConfigPersistence(userDataPath);
    this.freeModelCatalog =
      options.freeModelCatalog ??
      new DeepWriteFreeModelCatalogStore(
        userDataPath,
        options.appVersion ? { appVersion: options.appVersion } : {}
      );
    this.officialModelCatalog =
      options.officialModelCatalog ??
      new DeepWriteOfficialModelCatalogStore(userDataPath);
  }

  async initialize(): Promise<void> {
    await Promise.all([
      this.freeModelCatalog.initialize(),
      this.officialModelCatalog.initialize()
    ]);
    await this.update();
  }

  async list(refreshWriting = false): Promise<ModelSettings> {
    return publicSettings(await this.update({ refreshWriting }));
  }

  async refreshFreeModels(): Promise<ModelSettings> {
    return publicSettings(await this.update({ refreshFree: true }));
  }

  async refreshOfficialModels(): Promise<ModelSettings> {
    return publicSettings(await this.update({ refreshOfficial: true }));
  }

  async queryOfficialBalance(): Promise<OfficialModelBalance> {
    if (!this.officialModelCatalog.queryBalance) {
      throw new Error("当前官方模型配置不支持余额查询。");
    }
    await this.writeChain;
    const { secrets } = await this.persistence.read();
    return this.officialModelCatalog.queryBalance(officialTokenSuffix(secrets));
  }

  async saveOfficialToken(rawApiKey: string): Promise<ModelSettings> {
    const apiKey = rawApiKey.trim();
    if (!apiKey) throw new Error("请输入官方令牌。");
    if (apiKey.length > 16_000) throw new Error("官方令牌长度超过限制。");
    return publicSettings(
      await this.update({}, (state) => changeOfficialToken(state, apiKey))
    );
  }

  async clearOfficialToken(): Promise<ModelSettings> {
    return publicSettings(
      await this.update({}, (state) => changeOfficialToken(state, null))
    );
  }

  async setOfficialModelEnabled(
    modelId: string,
    enabled: boolean
  ): Promise<ModelSettings> {
    return publicSettings(
      await this.update({}, (state) =>
        setOfficialModelEnabled(state, modelId, enabled)
      )
    );
  }

  async setFreeModelEnabled(
    modelId: string,
    enabled: boolean
  ): Promise<ModelSettings> {
    return publicSettings(
      await this.update({}, (state) =>
        setFreeModelEnabled(state, modelId, enabled)
      )
    );
  }

  async save(rawInput: ModelSettingsInput): Promise<ModelSettings> {
    const input = ModelSettingsInputSchema.parse(rawInput);
    this.assertCloudWritingModels(input.models);
    return publicSettings(
      await this.update({}, (state) => editModelSettings(input, state))
    );
  }

  async listSyncModels(): Promise<SyncModelEntry[]> {
    const { settings, secrets } = await this.update();
    return customSyncEntries(settings.models, secrets);
  }

  async applySyncedModels(changes: SyncedModelChange[]): Promise<void> {
    await this.update({}, (state) => applySyncedModelChanges(state, changes));
  }

  async resolve(
    modelId?: string
  ): Promise<AgentProviderRuntimeConfig | undefined> {
    const state = await this.update();
    const model = state.settings.models.find(
      (entry) => entry.id === (modelId || state.settings.defaultModelId)
    );
    if (model?.provider === "maomao" && this.writingModelCatalog)
      return this.writingModelCatalog.resolveRuntime(model);
    if (this.writingModelCatalog)
      throw new Error(
        state.maomaoWritingMessage ||
          "当前模型不可用，请在设置中刷新云端模型后重新选择。"
      );
    return resolveSavedModel(state, modelId);
  }

  async resolveDraft(
    rawModel: ModelConfigInput
  ): Promise<AgentProviderRuntimeConfig> {
    const model = ModelConfigInputSchema.parse(rawModel);
    this.assertCloudWritingModels([model]);
    if (model.provider === "maomao" && this.writingModelCatalog)
      return this.writingModelCatalog.resolveRuntime(model);
    return resolveDraftModel(model, await this.update());
  }

  private assertCloudWritingModels(models: readonly ModelConfigInput[]): void {
    if (
      this.writingModelCatalog &&
      models.some((model) => model.managedBy !== "maomao-writing")
    ) {
      throw new Error("当前仅支持服务器启用的云端 writing 模型。");
    }
  }

  async resolveDraftApiKey(input: {
    id?: string;
    apiKey?: string;
    clearApiKey?: boolean;
  }): Promise<string> {
    const provided = input.apiKey?.trim() ?? "";
    if (provided) return provided;
    if (input.clearApiKey || !input.id?.trim()) return "";
    await this.writeChain;
    const { secrets } = await this.persistence.read();
    return decryptModelKey(secrets.encryptedApiKeys[input.id.trim()]);
  }

  private async update(
    options: CatalogRefreshOptions = {},
    mutate?: (state: ModelConfigSnapshot) => ModelConfigState
  ): Promise<ModelConfigSnapshot> {
    const operation = this.writeChain.then(async () => {
      const [freeCatalog, officialCatalog] = await Promise.all([
        options.refreshFree && this.freeModelCatalog.refreshCatalog
          ? this.freeModelCatalog.refreshCatalog()
          : this.freeModelCatalog.getCatalog(),
        options.refreshOfficial && this.officialModelCatalog.refreshCatalog
          ? this.officialModelCatalog.refreshCatalog()
          : this.officialModelCatalog.getCatalog()
      ]);
      return withConfigurationLock(this.settingsPath, async () => {
        const { state: stored, persistedV3 } =
          await this.persistence.readWithStatus();
        const storedDigest =
          persistedV3 && !mutate ? JSON.stringify(stored) : undefined;
        const prepared: ModelConfigSnapshot = {
          ...stored,
          freeCatalog,
          officialCatalog,
          secrets: withDeepWriteFreeApiKeys(freeCatalog, stored.secrets)
        };
        const requested = mutate ? mutate(prepared) : prepared;
        const [synchronizedSettings, secrets] = synchronizeState(
          requested.settings,
          requested.secrets,
          freeCatalog,
          officialCatalog
        );
        let settings = synchronizedSettings;
        let maomaoWritingMessage = "";
        if (this.writingModelCatalog) {
          const catalog = await this.writingModelCatalog
            .getCatalog(options.refreshWriting)
            .catch((error: unknown) => {
              maomaoWritingMessage = catalogFailureMessage(error);
              return null;
            });
          // A failed read is not a revocation. Keep disk untouched and never
          // expose a previous login's configuration or acknowledge a lost edit.
          if (!catalog) {
            if (mutate) throw new Error(maomaoWritingMessage);
            return {
              ...prepared,
              settings: { ...settings, models: [], defaultModelId: "" },
              maomaoWritingMessage
            };
          }
          maomaoWritingMessage = catalog.message;
          settings = synchronizeMaomaoWritingModels(
            settings,
            catalog,
            requested.settings.defaultModelId
          );
        }
        // Only commit to disk when migrating, mutating, or catalog sync changed state.
        if (
          !storedDigest ||
          storedDigest !== JSON.stringify({ settings, secrets })
        ) {
          await this.persistence.write({ settings, secrets });
        }
        return {
          settings,
          secrets,
          freeCatalog,
          officialCatalog,
          maomaoWritingMessage
        };
      });
    });
    // Failed operations must not poison later saves, and may not publish state.
    this.writeChain = operation.then(
      () => undefined,
      () => undefined
    );
    return await operation;
  }
}
