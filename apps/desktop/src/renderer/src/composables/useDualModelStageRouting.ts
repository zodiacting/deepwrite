import { computed } from "vue";
import type { ThinkingLevel } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "./useAgentConversation";
import type { DualModelStageCategory } from "../utils/dualModelWorkflowPreferences";

export interface DualModelStageRoutingContext {
  stageCategory(): DualModelStageCategory | null;
  conversation(): AgentConversationController | null;
  selectModel(modelId: string): void;
  selectThinking(level: ThinkingLevel): void;
  selectTemperature(value: number): void;
}

/** @deprecated Single-agent conversations always use their current model. */
export function useDualModelStageRouting(
  context: DualModelStageRoutingContext
) {
  const effectiveCategory = computed(context.stageCategory);
  return {
    effectiveCategory,
    applyCurrent: () => false,
    cancelPending: () => {},
    stopWatching: () => {}
  };
}
