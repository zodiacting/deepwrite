import { shallowRef } from "vue";
import type {
  ModelConfig,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";

const THINKING_LEVELS = new Set([
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh"
]);

export const DUAL_MODEL_WORKFLOW_STORAGE_KEY =
  "deepwrite:dual-model-workflow:v1";

export interface DualModelSlotPreference {
  modelId: string | null;
  thinkingLevel?: ThinkingLevel;
  temperature?: number;
}

export interface DualModelWorkflowPreferences {
  enabled: boolean;
  planning: DualModelSlotPreference;
  drafting: DualModelSlotPreference;
  onboardingDismissed: boolean;
}

export type DualModelStageCategory = "planning" | "drafting";

export interface DualModelStageTarget {
  selectModel?: (modelId: string) => void;
  selectThinking?: (level: ThinkingLevel) => void;
  selectTemperature?: (temperature: number) => void;
}

export const DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES: DualModelWorkflowPreferences =
  {
    enabled: false,
    planning: { modelId: null },
    drafting: { modelId: null },
    onboardingDismissed: false
  };

export function applyDualModelStageSlot(
  _category: DualModelStageCategory,
  _models: readonly Pick<
    ModelConfig,
    | "id"
    | "defaultThinkingLevel"
    | "thinkingLevelOptions"
    | "temperatureOptions"
  >[],
  _target: DualModelStageTarget,
  _preferences: DualModelWorkflowPreferences = workflowPreferences.value
): boolean {
  // Retired workflow: old callers and saved slots cannot override the current model.
  return false;
}

interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function validSlot(value: unknown): value is DualModelSlotPreference {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const slot = value as Record<string, unknown>;
  return (
    (slot.modelId === null || typeof slot.modelId === "string") &&
    (slot.thinkingLevel === undefined ||
      (typeof slot.thinkingLevel === "string" &&
        THINKING_LEVELS.has(slot.thinkingLevel))) &&
    (slot.temperature === undefined ||
      (typeof slot.temperature === "number" &&
        Number.isFinite(slot.temperature) &&
        slot.temperature >= 0 &&
        slot.temperature <= 2))
  );
}

export function parseDualModelWorkflowPreferences(
  stored: string | null
): DualModelWorkflowPreferences {
  if (!stored) return structuredClone(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  try {
    const value: unknown = JSON.parse(stored);
    if (!value || typeof value !== "object" || Array.isArray(value))
      return structuredClone(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
    const candidate = value as Record<string, unknown>;
    if (
      typeof candidate.enabled !== "boolean" ||
      typeof candidate.onboardingDismissed !== "boolean" ||
      !validSlot(candidate.planning) ||
      !validSlot(candidate.drafting)
    ) {
      return structuredClone(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
    }
    return {
      enabled: false,
      onboardingDismissed: candidate.onboardingDismissed,
      planning: { ...candidate.planning },
      drafting: { ...candidate.drafting }
    };
  } catch {
    return structuredClone(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  }
}

export function loadDualModelWorkflowPreferences(
  storage: Pick<PreferenceStorage, "getItem">
): DualModelWorkflowPreferences {
  try {
    return parseDualModelWorkflowPreferences(
      storage.getItem(DUAL_MODEL_WORKFLOW_STORAGE_KEY)
    );
  } catch {
    return structuredClone(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  }
}

export function saveDualModelWorkflowPreferences(
  storage: Pick<PreferenceStorage, "setItem">,
  value: DualModelWorkflowPreferences
): boolean {
  try {
    storage.setItem(
      DUAL_MODEL_WORKFLOW_STORAGE_KEY,
      JSON.stringify({ ...value, enabled: false })
    );
    return true;
  } catch {
    return false;
  }
}

function browserStorage(): PreferenceStorage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

const storage = browserStorage();
const workflowPreferences = shallowRef(
  storage
    ? loadDualModelWorkflowPreferences(storage)
    : structuredClone(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES)
);

export function updateDualModelWorkflowPreferences(
  value: DualModelWorkflowPreferences
): boolean {
  workflowPreferences.value = { ...structuredClone(value), enabled: false };
  return storage
    ? saveDualModelWorkflowPreferences(storage, workflowPreferences.value)
    : false;
}

export function useDualModelWorkflowPreferences() {
  return {
    preferences: workflowPreferences,
    updatePreferences: updateDualModelWorkflowPreferences
  };
}

export function stageCategoryForShortStage(
  stageId: string | undefined | null
): DualModelStageCategory {
  return stageId === "draft" ? "drafting" : "planning";
}

export function stageCategoryForLongRoot(
  agentRoot: string | undefined | null
): DualModelStageCategory {
  return agentRoot === "draft" ? "drafting" : "planning";
}

export function resolveEffectiveStageCategory(
  base: DualModelStageCategory | null
): DualModelStageCategory | null {
  return base;
}
