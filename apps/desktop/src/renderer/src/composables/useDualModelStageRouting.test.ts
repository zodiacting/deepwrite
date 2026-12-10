import { nextTick, ref, shallowRef } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useDualModelStageRouting } from "./useDualModelStageRouting";
import type { AgentConversationController } from "./useAgentConversation";
import { useDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";

describe("retired stage routing compatibility", () => {
  it.each(["short", "script", "long"])(
    "keeps the current %s model across stages, readiness and restored conversations",
    async () => {
      const stage = ref<"planning" | "drafting" | null>("planning");
      const selectedModelId = ref("author-choice");
      const thinkingLevel = ref("medium");
      const temperature = ref(0.6);
      const busy = ref(false);
      const models = ref([{ id: "old-planner" }, { id: "old-writer" }]);
      const conversation = shallowRef({
        selectedModelId,
        thinkingLevel,
        temperature,
        isBusy: busy,
        configuredModels: models,
        sessionId: ref("old-session")
      } as unknown as AgentConversationController);
      // Inject legacy enabled state directly, bypassing the normalizing storage API.
      const { preferences } = useDualModelWorkflowPreferences();
      const previous = preferences.value;
      preferences.value = {
        enabled: true,
        onboardingDismissed: true,
        planning: { modelId: "old-planner", thinkingLevel: "high" },
        drafting: {
          modelId: "old-writer",
          thinkingLevel: "off",
          temperature: 1
        }
      };
      const actions = {
        selectModel: vi.fn(),
        selectThinking: vi.fn(),
        selectTemperature: vi.fn()
      };
      const routing = useDualModelStageRouting({
        stageCategory: () => stage.value,
        conversation: () => conversation.value,
        ...actions
      });
      try {
        expect(routing.applyCurrent()).toBe(false);
        busy.value = true;
        stage.value = "drafting";
        await nextTick();
        busy.value = false;
        models.value = [...models.value];
        await nextTick();
        conversation.value = {
          ...conversation.value,
          sessionId: ref("restored-session")
        };
        stage.value = "planning";
        await nextTick();
        stage.value = "drafting";
        await nextTick();
        expect(routing.applyCurrent()).toBe(false);
        expect(selectedModelId.value).toBe("author-choice");
        expect(thinkingLevel.value).toBe("medium");
        expect(temperature.value).toBe(0.6);
        for (const action of Object.values(actions))
          expect(action).not.toHaveBeenCalled();
      } finally {
        preferences.value = previous;
        routing.stopWatching();
      }
    }
  );
});
