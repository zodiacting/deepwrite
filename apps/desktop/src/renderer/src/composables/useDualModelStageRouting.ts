import { computed, watch } from "vue";
import type { ThinkingLevel } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "./useAgentConversation";
import type { DualModelStageCategory } from "../utils/dualModelWorkflowPreferences";
import {
  applyDualModelStageSlot,
  resolveEffectiveStageCategory,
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
  let pending: {
    category: DualModelStageCategory;
    conversation: AgentConversationController;
    sessionId: string;
  } | null = null;
  const conversation = computed(context.conversation);
  const sessionId = computed(() => conversation.value?.sessionId.value);
  const effectiveCategory = computed(() =>
    resolveEffectiveStageCategory(context.stageCategory())
  );

  function applyCurrent(category = effectiveCategory.value): boolean {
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
    pending = null;
    return true;
  }

  const stopStageWatching = watch(
    [effectiveCategory, conversation, sessionId],
    ([category, target, targetSessionId]) => {
      pending = null;
      if (
        preferences.value.enabled &&
        category &&
        target &&
        targetSessionId &&
        !applyCurrent(category)
      )
        pending = {
          category,
          conversation: target,
          sessionId: targetSessionId
        };
    }
  );

  const stopReadinessWatching = watch(
    [
      () => conversation.value?.isBusy.value ?? false,
      () => conversation.value?.configuredModels.value,
      () => preferences.value.enabled
    ],
    () => {
      if (!preferences.value.enabled) {
        pending = null;
        return;
      }
      if (!pending) return;
      if (
        conversation.value !== pending.conversation ||
        sessionId.value !== pending.sessionId ||
        effectiveCategory.value !== pending.category
      ) {
        pending = null;
        return;
      }
      applyCurrent(pending.category);
    }
  );

  // Explicit user selection wins over a transition deferred by busy/model loading.
  function cancelPending(): void {
    pending = null;
  }

  function stopWatching(): void {
    stopStageWatching();
    stopReadinessWatching();
  }

  return { effectiveCategory, applyCurrent, cancelPending, stopWatching };
}
