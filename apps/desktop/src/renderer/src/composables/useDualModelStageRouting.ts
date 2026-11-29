import { watch } from "vue";
import type { ThinkingLevel } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "./useAgentConversation";
import type { DualModelStageCategory } from "../utils/dualModelWorkflowPreferences";
import {
  applyDualModelStageSlot,
  useDualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";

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
  let pendingCategory: DualModelStageCategory | null = null;

  function applyCurrent(category = context.stageCategory()): boolean {
    if (!category) return false;
    const conversation = context.conversation();
    if (!conversation || conversation.isBusy.value) return false;
    if (
      !applyDualModelStageSlot(
        category,
        conversation.configuredModels.value,
        context,
        preferences.value
      )
    )
      return false;
    pendingCategory = null;
    return true;
  }

  const stopStageWatching = watch(
    () => context.stageCategory(),
    (category, previous) => {
      if (!category) {
        pendingCategory = null;
        return;
      }
      if (category === previous) return;
      if (!preferences.value.enabled) {
        pendingCategory = null;
        return;
      }
      pendingCategory = applyCurrent(category) ? null : category;
    }
  );

  const stopReadinessWatching = watch(
    [
      () => context.conversation(),
      () => context.conversation()?.isBusy.value ?? false,
      () => context.conversation()?.configuredModels.value.length ?? 0,
      () => preferences.value.enabled
    ],
    () => {
      if (!preferences.value.enabled) {
        pendingCategory = null;
        return;
      }
      if (!pendingCategory) return;
      if (context.stageCategory() !== pendingCategory) {
        pendingCategory = null;
        return;
      }
      applyCurrent(pendingCategory);
    }
  );

  function stopWatching(): void {
    stopStageWatching();
    stopReadinessWatching();
  }

  return { applyCurrent, stopWatching };
}
