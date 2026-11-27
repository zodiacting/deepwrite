import { watch } from "vue";
import type { ThinkingLevel } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "./useAgentConversation";
import type { DualModelStageCategory } from "../utils/dualModelWorkflowPreferences";
import { useDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";

export interface DualModelStageRoutingContext {
  stageCategory(): DualModelStageCategory | null;
  conversation(): AgentConversationController | null;
  selectModel(modelId: string): void;
  selectThinking(level: ThinkingLevel): void;
  selectTemperature(value: number): void;
}

export function useDualModelStageRouting(
  context: DualModelStageRoutingContext
) {
  const { preferences } = useDualModelWorkflowPreferences();

  function applyCurrent(category = context.stageCategory()): boolean {
    if (!category || !preferences.value.enabled) return false;
    const conversation = context.conversation();
    if (!conversation || conversation.isBusy.value) return false;
    const slot = preferences.value[category];
    if (!slot.modelId) return false;
    const model = conversation.configuredModels.value.find(
      (candidate) => candidate.id === slot.modelId
    );
    if (!model) return false;

    const thinkingLevel =
      slot.thinkingLevel === "off" ||
      (slot.thinkingLevel &&
        model.thinkingLevelOptions.includes(slot.thinkingLevel))
        ? slot.thinkingLevel
        : model.defaultThinkingLevel;
    const temperature =
      slot.temperature !== undefined &&
      model.temperatureOptions.includes(slot.temperature)
        ? slot.temperature
        : (model.temperatureOptions[1] ?? 0.7);
    context.selectModel(model.id);
    context.selectThinking(thinkingLevel);
    if (thinkingLevel === "off") context.selectTemperature(temperature);
    return true;
  }

  const stopWatching = watch(
    () => context.stageCategory(),
    (category, previous) => {
      if (category && category !== previous) applyCurrent(category);
    }
  );

  return { applyCurrent, stopWatching };
}
