import type { DeepWriteFreeModelCatalog } from "./deepwrite-free-model-config";
import type { DeepWriteOfficialModelCatalog } from "./deepwrite-official-model-config";
import type { ModelConfigStoreOptions } from "./model-config-store";
import type { ModelConfigInput } from "@maomaoxiezuo/contracts";

/** Faux smoke must not fetch provider credentials or depend on an OS keyring. */
export function modelSmokeOptions(
  environment: NodeJS.ProcessEnv = process.env
): Pick<
  ModelConfigStoreOptions,
  "freeModelCatalog" | "officialModelCatalog" | "writingModelCatalog"
> {
  if (
    environment.MAOMAOXIEZUO_SMOKE !== "1" ||
    environment.MAOMAOXIEZUO_SMOKE_SUITE === "decomposition-real-model"
  )
    return {};

  const catalog: DeepWriteFreeModelCatalog = {
    revision: "smoke",
    enabled: false,
    message: "",
    manifestAvailable: true,
    canDeprecateMissingModels: false,
    defaultModelId: "",
    models: [],
    apiKeys: {}
  };
  const officialCatalog: DeepWriteOfficialModelCatalog = {
    revision: "smoke",
    enabled: false,
    message: "",
    manifestAvailable: true,
    defaultModelId: "",
    models: []
  };
  const identityModel: ModelConfigInput = {
    id: "book_identity_smoke_model",
    label: "身份设计 Faux",
    provider: "maomao",
    modelId: "invalid-smoke-model",
    api: "openai-completions",
    baseUrl: "https://model.example.test/v1",
    managedBy: "maomao-writing",
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["medium"],
    temperatureOptions: [0.1, 0.7, 1],
    contextWindow: 128000,
    maxTokens: 8192
  };
  return {
    ...(environment.MAOMAOXIEZUO_SMOKE_SUITE === "book-identity"
      ? {
          writingModelCatalog: {
            getCatalog: async () => ({
              models: [structuredClone(identityModel)],
              defaultModelId: identityModel.id!,
              message: ""
            }),
            resolveRuntime: async () => {
              throw new Error("Identity Faux smoke must not call a provider.");
            }
          }
        }
      : {}),
    freeModelCatalog: {
      initialize: async () => undefined,
      getCatalog: async () => structuredClone(catalog)
    },
    officialModelCatalog: {
      initialize: async () => undefined,
      getCatalog: async () => structuredClone(officialCatalog)
    }
  };
}
