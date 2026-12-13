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
  if (
    !payload ||
    typeof payload !== "object" ||
    !("llm" in payload) ||
    !Array.isArray(payload.llm) ||
    payload.llm.length > 2000
  )
    throw new Error("Invalid writing model list");
  const models: ModelConfigInput[] = [];
  let invalid = 0;
  let preferred = "";
  let recommended = "";
  for (const raw of payload.llm) {
    const row = MaomaoWritingModelsSchema.shape.llm.element.safeParse(raw);
    if (!row.success) {
      invalid++;
      continue;
    }
    const item = row.data;
    const writing = item.writing;
    if (!writing?.supportsTools || !writing.supportsStreaming) continue;
    const levels =
      item.capabilities?.llm?.reasoningEffortOptions?.filter(
        (value) => value !== "off"
      ) || [];
    const model = ModelConfigInputSchema.safeParse({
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
    if (!model.success) {
      invalid++;
      continue;
    }
    if (models.some((existing) => existing.id === model.data.id)) continue;
    models.push(model.data);
    if (writing.isDefault) preferred ||= model.data.id;
    if (writing.tags.includes("recommended")) recommended ||= model.data.id;
    if (models.length === 50) break;
  }
  if (invalid && !models.length)
    throw new Error("Invalid writing model entries");
  return {
    models,
    defaultModelId: preferred || recommended || models[0]?.id || "",
    message: invalid
      ? `已跳过 ${invalid} 项不兼容的云端模型配置。`
      : models.length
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
