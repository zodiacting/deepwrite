// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  type DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import { BindingNode, renderBindings } from "./bookBindings.test-support";
import WebnovelOnboardingDialog from "./WebnovelOnboardingDialog.vue";
import { webnovelOnboardingPrompt } from "../utils/webnovelOnboardingPrompts";

const model: ModelConfig = {
  id: "writer-model",
  label: "写作模型",
  provider: "openai",
  modelId: "writer-v1",
  api: "openai-completions",
  baseUrl: "https://example.test/v1",
  reasoning: true,
  defaultThinkingLevel: "medium",
  thinkingLevelOptions: ["low", "medium", "high"],
  temperatureOptions: [0.2, 0.7, 1],
  hasApiKey: true,
  managedBy: "maomao-writing"
};
const targets = [
  {
    teamId: "team-a",
    parentAgentId: "long",
    memberId: "planner",
    role: "planning" as const
  },
  {
    teamId: "team-a",
    parentAgentId: "long",
    memberId: "writer",
    role: "drafting" as const
  }
];
const cleanup: Array<() => void> = [];

let documentTarget: EventTarget & { activeElement?: BindingNode };
beforeEach(() => {
  documentTarget = new EventTarget();
  vi.stubGlobal("document", documentTarget);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
    vi.stubGlobal(name, BindingNode);
});
afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mount(models = [model]) {
  const save = vi.fn();
  const close = vi.fn();
  const starterPrompt = vi.fn();
  const view = renderBindings(WebnovelOnboardingDialog, {
    open: true,
    models,
    preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
    currentCategory: "planning",
    teamTargets: targets,
    onSave: save,
    onClose: close,
    onStarterPrompt: starterPrompt
  });
  cleanup.push(() => view.app.unmount());
  const state = (
    view.vm.$ as unknown as { setupState: Record<string, unknown> }
  ).setupState;
  const bodyNodes = view.nodes().filter((node) => node instanceof BindingNode);
  return { ...view, state, bodyNodes, save, close, starterPrompt };
}

describe("WebnovelOnboardingDialog", () => {
  it("shows three jumpable steps and atomically prepares member role bindings", async () => {
    const view = mount();
    expect(
      view.bodyNodes.some((node) => node.text.includes("配好双模型"))
    ).toBe(true);
    view.state.step = 2;
    await nextTick();
    expect(
      view
        .nodes()
        .some(
          (node) =>
            node instanceof BindingNode &&
            node.text.includes("新手三步日更流程")
        )
    ).toBe(true);
    view.state.step = 3;
    view.state.planning = { modelId: "writer-model", thinkingLevel: "high" };
    view.state.drafting = {
      modelId: "writer-model",
      thinkingLevel: "off",
      temperature: 0.7
    };
    view.state.autoSwitch = true;
    view.state.syncTeam = true;
    (view.state.saveAndApply as () => void)();
    expect(view.save).toHaveBeenCalledWith({
      preferences: expect.objectContaining({
        enabled: true,
        planning: { modelId: "writer-model", thinkingLevel: "high" },
        drafting: {
          modelId: "writer-model",
          thinkingLevel: "off",
          temperature: 0.7
        }
      } satisfies Partial<DualModelWorkflowPreferences>),
      teamBindings: [
        {
          teamId: "team-a",
          parentAgentId: "long",
          memberId: "planner",
          modelId: "writer-model",
          thinkingLevel: "high"
        },
        {
          teamId: "team-a",
          parentAgentId: "long",
          memberId: "writer",
          modelId: "writer-model",
          thinkingLevel: "off",
          temperature: 0.7
        }
      ]
    });
  });

  it("fills a starter prompt and closes, and explains the no-model case", () => {
    const view = mount();
    (view.state.choosePrompt as (key: string) => void)("starterTwo");
    expect(view.starterPrompt).toHaveBeenCalledWith(
      webnovelOnboardingPrompt("zh-CN", "starterTwo")
    );
    expect(view.close).toHaveBeenCalledOnce();
    const empty = mount([]);
    expect(empty.bodyNodes.some((node) => node.text.includes("暂无模型"))).toBe(
      true
    );
  });
});
