import { createHash } from "node:crypto";
import {
  MaomaoWritingModelsSchema,
  ModelConfigInputSchema,
  type ModelConfigInput
} from "@maomaoxiezuo/contracts";
import type { DiskModelSettings } from "./free-model-settings-state";

export interface MaomaoWritingCatalog {
  models: ModelConfigInput[];
  defaultModelId: string;
  message: string;
}

/**
 * Renderer-visible cloud model settings must never contain the deployment
 * address. The real origin is resolved in Main from the login credential when
 * the model is used.
 */
export const MAOMAO_CLOUD_MODEL_PUBLIC_BASE_URL =
  "https://maomao-cloud.invalid";

export function parseMaomaoWritingCatalog(
  payload: unknown
): MaomaoWritingCatalog {
  const { llm } = MaomaoWritingModelsSchema.parse(payload);
  const available = llm.filter(
    (item) => item.writing?.supportsTools && item.writing.supportsStreaming
  );
  const models = available.slice(0, 50).map((item) => {
    const writing = item.writing!;
    const levels =
      item.capabilities?.llm?.reasoningEffortOptions?.filter(
        (value) => value !== "off"
      ) || [];
    return ModelConfigInputSchema.parse({
      id:
        "maomao-writing-" +
        createHash("sha256").update(item.value).digest("hex").slice(0, 24),
      label: (item.providerName
        ? `${item.label} · ${item.providerName}`
        : item.label
      ).slice(0, 120),
      provider: "maomao",
      modelId: item.value,
      api:
        writing.protocol === "responses"
          ? "openai-responses"
          : "openai-completions",
      baseUrl: MAOMAO_CLOUD_MODEL_PUBLIC_BASE_URL,
      reasoning: levels.length > 0,
      defaultThinkingLevel: levels.includes("medium")
        ? "medium"
        : levels[0] || "off",
      thinkingLevelOptions: levels.length ? levels : ["low", "medium", "high"],
      temperatureOptions: [0.1, 0.7, 1],
      contextWindow: writing.contextWindow,
      maxTokens: writing.maxTokens,
      supportsDeveloperRole: writing.systemRole === "developer",
      managedBy: "maomao-writing",
      input: writing.inputPrice,
      output: writing.outputPrice
    });
  });
  const preferred =
    available.find((item) => item.writing?.isDefault) ||
    available.find((item) => item.writing?.tags.includes("recommended")) ||
    available[0];
  return {
    models,
    defaultModelId:
      models.find((item) => item.modelId === preferred?.value)?.id ||
      models[0]?.id ||
      "",
    message: models.length
      ? ""
      : "云端暂无支持流式输出和工具调用的 writing 模型，请检查云端线路配置。"
  };
}

export function synchronizeMaomaoWritingModels(
  settings: DiskModelSettings,
  catalog: MaomaoWritingCatalog,
  preferredDefault = settings.defaultModelId
): DiskModelSettings {
  const models = catalog.models.slice(0, 100);
  return {
    ...settings,
    models,
    defaultModelId: models.some((model) => model.id === preferredDefault)
      ? preferredDefault
      : catalog.defaultModelId || models[0]?.id || ""
  };
}
