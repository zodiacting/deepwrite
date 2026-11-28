import { nextTick, ref, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentConversationController } from "./useAgentConversation";
import { useDualModelStageRouting } from "./useDualModelStageRouting";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences,
  useDualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";

const model = {
  id: "reasoner",
  defaultThinkingLevel: "medium",
  thinkingLevelOptions: ["low", "medium", "high"],
  temperatureOptions: [0.2, 0.7, 1]
};

function setup() {
  const stage = ref<"planning" | "drafting" | null>("planning");
  const busy = ref(false);
  const controller = {
    configuredModels: ref([model]),
    isBusy: busy
  } as unknown as AgentConversationController;
  const actions = {
    selectModel: vi.fn(),
    selectThinking: vi.fn(),
    selectTemperature: vi.fn()
  };
  updateDualModelWorkflowPreferences({
    ...DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
    enabled: true,
    planning: { modelId: "reasoner", thinkingLevel: "high" },
    drafting: { modelId: "reasoner", thinkingLevel: "off", temperature: 0.7 }
  });
  const conversation = shallowRef<AgentConversationController | null>(
    controller
  );
  const routing = useDualModelStageRouting({
    stageCategory: () => stage.value,
    conversation: () => conversation.value,
    ...actions
  });
  return { stage, busy, controller, conversation, actions, ...routing };
}

afterEach(() => {
  updateDualModelWorkflowPreferences(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
});

describe("useDualModelStageRouting", () => {
  it("switches on planning/drafting transitions with supported parameters", async () => {
    const test = setup();
    expect(test.applyCurrent()).toBe(true);
    expect(test.actions.selectModel).toHaveBeenLastCalledWith("reasoner");
    expect(test.actions.selectThinking).toHaveBeenLastCalledWith("high");
    test.stage.value = "drafting";
    await nextTick();
    expect(test.actions.selectThinking).toHaveBeenLastCalledWith("off");
    expect(test.actions.selectTemperature).toHaveBeenLastCalledWith(0.7);
    test.stopWatching();
  });

  it("does not fight manual changes within the same stage", async () => {
    const test = setup();
    test.stage.value = "drafting";
    await nextTick();
    expect(test.actions.selectModel).toHaveBeenCalledTimes(1);
    test.actions.selectModel("manual");
    test.actions.selectModel.mockClear();
    test.actions.selectThinking.mockClear();
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    expect(test.actions.selectThinking).not.toHaveBeenCalled();
    test.stopWatching();
  });

  it("retries a deferred planning transition once idle", async () => {
    const test = setup();
    test.stage.value = "drafting";
    await nextTick();
    vi.clearAllMocks();
    test.busy.value = true;
    test.stage.value = "planning";
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    test.busy.value = false;
    await nextTick();
    expect(test.actions.selectModel).toHaveBeenCalledExactlyOnceWith(
      "reasoner"
    );
    expect(test.actions.selectThinking).toHaveBeenCalledExactlyOnceWith("high");
    test.stopWatching();
  });

  it("retries planning when the conversation becomes available", async () => {
    const test = setup();
    test.stage.value = "drafting";
    await nextTick();
    vi.clearAllMocks();
    test.conversation.value = null;
    test.stage.value = "planning";
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    test.conversation.value = test.controller;
    await nextTick();
    expect(test.actions.selectModel).toHaveBeenCalledExactlyOnceWith(
      "reasoner"
    );
    expect(test.actions.selectThinking).toHaveBeenCalledExactlyOnceWith("high");
    test.stopWatching();
  });

  it("discards stale planning when returning to drafting before idle", async () => {
    const test = setup();
    test.stage.value = "drafting";
    await nextTick();
    vi.clearAllMocks();
    test.busy.value = true;
    test.stage.value = "planning";
    await nextTick();
    test.stage.value = "drafting";
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    test.busy.value = false;
    await nextTick();
    expect(test.actions.selectThinking).toHaveBeenCalledExactlyOnceWith("off");
    expect(test.actions.selectThinking).not.toHaveBeenCalledWith("high");
    test.stopWatching();
  });

  it("preserves a manual model change across busy toggles without a transition", async () => {
    const test = setup();
    test.stage.value = "drafting";
    await nextTick();
    test.actions.selectModel("manual");
    vi.clearAllMocks();
    test.busy.value = true;
    await nextTick();
    test.busy.value = false;
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    expect(test.actions.selectThinking).not.toHaveBeenCalled();
    test.stopWatching();
  });

  it("clears pending transitions when disabled, including after re-enabling", async () => {
    const test = setup();
    test.stage.value = "drafting";
    await nextTick();
    vi.clearAllMocks();
    test.busy.value = true;
    test.stage.value = "planning";
    await nextTick();
    const { preferences } = useDualModelWorkflowPreferences();
    preferences.value = { ...preferences.value, enabled: false };
    await nextTick();
    test.busy.value = false;
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    preferences.value = { ...preferences.value, enabled: true };
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    test.stopWatching();
  });

  it("skips busy conversations and unavailable model ids", async () => {
    const test = setup();
    test.busy.value = true;
    expect(test.applyCurrent()).toBe(false);
    test.busy.value = false;
    updateDualModelWorkflowPreferences({
      ...DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
      enabled: true,
      planning: { modelId: "missing" }
    });
    expect(test.applyCurrent()).toBe(false);
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    test.stopWatching();
  });

  it("does nothing while disabled", async () => {
    const test = setup();
    updateDualModelWorkflowPreferences(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
    test.stage.value = "drafting";
    await nextTick();
    expect(test.actions.selectModel).not.toHaveBeenCalled();
    test.stopWatching();
  });
});
