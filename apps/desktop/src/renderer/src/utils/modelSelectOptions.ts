import { type ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import type { PopupSelectOption } from "../types/popupSelect";

const t = createScopedTranslator("workspace.conversationModelOptions");

export interface ModelSelectOption extends PopupSelectOption {
  value: string;
  group: { key: string; label: string };
}

/** Shared provider ordering and labels for every text-model selector. */
export function buildModelSelectOptions(
  models: readonly Pick<
    ModelConfig,
    "id" | "label" | "provider" | "managedBy"
  >[]
): ModelSelectOption[] {
  return models
    .filter((model) => model.managedBy === "maomao-writing")
    .map((model) => ({
      value: model.id,
      label: model.label,
      group: { key: "cloud", label: t("cloudModels") }
    }));
}
