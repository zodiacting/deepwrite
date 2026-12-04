// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import AgentTeamDualModelBar from "./AgentTeamDualModelBar.vue";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences,
  useDualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";

const models: ModelConfig[] = [
  {
    id: "planning-model",
    label: "规划模型",
    provider: "openai",
    modelId: "planner-v1",
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    reasoning: true,
    defaultThinkingLevel: "medium",
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.2, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing"
  },
  {
    id: "gemini-flash-model",
    label: "Gemini Flash",
    provider: "google",
    modelId: "gemini-2.5-flash",
    api: "google-generative-ai",
    baseUrl: "https://example.test/v1",
    reasoning: true,
    defaultThinkingLevel: "medium",
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.2, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing"
  },
  {
    id: "writer-flagship-model",
    label: "旗舰写作模型",
    provider: "openai",
    modelId: "writer-flagship-v1",
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    reasoning: true,
    defaultThinkingLevel: "medium",
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.2, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing"
  }
];

const members = [
  {
    id: "planner",
    name: "02 分卷与章纲节拍师",
    parentAgentId: "long",
    role: "planning" as const
  },
  {
    id: "writer",
    name: "03 商业正文主笔",
    parentAgentId: "long",
    role: "drafting" as const
  },
  {
    id: "reviewer",
    name: "04 毒点与追读审稿编辑",
    parentAgentId: "long",
    role: "planning" as const
  }
];

const cleanups: Array<() => void> = [];

beforeEach(() => {
  updateDualModelWorkflowPreferences(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  const documentTarget = new EventTarget();
  vi.stubGlobal("document", documentTarget);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
    vi.stubGlobal(name, BindingNode);
});

afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mount() {
  const applyBatch = vi.fn();
  const view = renderBindings(AgentTeamDualModelBar, {
    teamId: "team-a",
    members,
    models,
    boundCount: 1,
    runtimeAvailable: true,
    onApplyBatch: applyBatch
  });
  cleanups.push(() => view.app.unmount());
  const state = (
    view.vm.$ as unknown as { setupState: Record<string, unknown> }
  ).setupState as {
    planning: Record<string, unknown>;
    drafting: Record<string, unknown>;
    presetIds: Record<string, string>;
    selectModel(kind: string, slot: unknown, value: string): void;
    selectPreset(kind: string, slot: unknown, value: string): void;
    updateThinking(kind: string, slot: unknown, value: string): void;
    updateTemperature(kind: string, slot: unknown, value: number): void;
  };
  return { ...view, state, applyBatch };
}

describe("AgentTeamDualModelBar", () => {
  it("defaults new planning and drafting model choices to recommended presets", async () => {
    const view = mount();
    view.state.selectModel("planning", view.state.planning, "planning-model");
    view.state.selectModel(
      "drafting",
      view.state.drafting,
      "gemini-flash-model"
    );
    await nextTick();

    expect(view.state.planning).toMatchObject({
      modelId: "planning-model",
      thinkingLevel: "high"
    });
    expect(view.state.drafting).toMatchObject({
      modelId: "gemini-flash-model",
      thinkingLevel: "off",
      temperature: 1
    });
    expect(view.state.presetIds).toEqual({
      planning: "deep",
      drafting: "vivid"
    });
    expect(
      view.nodes().some((node) => node.text.includes("检测到轻量快模型"))
    ).toBe(true);
  });

  it("initializes role slots from the shared dual-model preferences", () => {
    updateDualModelWorkflowPreferences({
      enabled: true,
      onboardingDismissed: true,
      planning: { modelId: "planning-model", thinkingLevel: "low" },
      drafting: {
        modelId: "writer-flagship-model",
        thinkingLevel: "off",
        temperature: 0.7
      }
    });
    const view = mount();
    expect(view.state.planning).toMatchObject({
      modelId: "planning-model",
      thinkingLevel: "low"
    });
    expect(view.state.drafting).toMatchObject({
      modelId: "writer-flagship-model",
      thinkingLevel: "off",
      temperature: 0.7
    });
  });

  it("applies steady, logic, and custom drafting settings to emitted bindings", async () => {
    const view = mount();
    view.state.selectModel("planning", view.state.planning, "planning-model");
    view.state.selectModel(
      "drafting",
      view.state.drafting,
      "writer-flagship-model"
    );
    view.state.selectPreset("drafting", view.state.drafting, "steady");
    expect(view.state.drafting).toMatchObject({
      thinkingLevel: "off",
      temperature: 0.7
    });
    view.state.selectPreset("drafting", view.state.drafting, "logic");
    expect(view.state.drafting.thinkingLevel).toBe("low");
    view.state.selectPreset("drafting", view.state.drafting, "custom");
    view.state.updateThinking("drafting", view.state.drafting, "off");
    view.state.updateTemperature("drafting", view.state.drafting, 0.7);
    await nextTick();

    const apply = view
      .nodes()
      .find((node) => node.props.class === "apply-button");
    expect(apply).toBeDefined();
    activate(apply!);
    expect(view.applyBatch).toHaveBeenCalledWith([
      expect.objectContaining({
        memberId: "planner",
        modelId: "planning-model",
        thinkingLevel: "high"
      }),
      expect.objectContaining({
        memberId: "writer",
        modelId: "writer-flagship-model",
        thinkingLevel: "off",
        temperature: 0.7
      }),
      expect.objectContaining({
        memberId: "reviewer",
        modelId: "planning-model",
        thinkingLevel: "low"
      })
    ]);
    expect(useDualModelWorkflowPreferences().preferences.value).toEqual({
      enabled: true,
      onboardingDismissed: true,
      planning: { modelId: "planning-model", thinkingLevel: "high" },
      drafting: {
        modelId: "writer-flagship-model",
        thinkingLevel: "off",
        temperature: 0.7
      }
    });
  });

  it("hides the lightweight model tip for a flagship drafting model", async () => {
    const view = mount();
    view.state.selectModel(
      "drafting",
      view.state.drafting,
      "gemini-flash-model"
    );
    await nextTick();
    expect(
      view.nodes().some((node) => node.text.includes("检测到轻量快模型"))
    ).toBe(true);

    view.state.selectModel(
      "drafting",
      view.state.drafting,
      "writer-flagship-model"
    );
    await nextTick();
    expect(
      view.nodes().some((node) => node.text.includes("检测到轻量快模型"))
    ).toBe(false);
  });
});
