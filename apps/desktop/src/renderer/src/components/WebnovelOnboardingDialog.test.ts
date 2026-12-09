// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import WebnovelOnboardingDialog from "./WebnovelOnboardingDialog.vue";

const book = {
  id: "book-1",
  title: "已有长篇",
  workspaceType: "long" as const,
  linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] }
};
const cleanup: Array<() => void> = [];
const models = [
  {
    id: "planner",
    label: "Planner",
    provider: "openai",
    modelId: "planner-v1",
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    reasoning: true,
    defaultThinkingLevel: "medium" as const,
    thinkingLevelOptions: ["low", "medium", "high"] as const,
    temperatureOptions: [0.2, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing" as const
  }
];

afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mount(books = [book]) {
  updateDualModelWorkflowPreferences(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Node", BindingNode);
  vi.stubGlobal("HTMLElement", BindingNode);
  vi.stubGlobal("HTMLButtonElement", BindingNode);
  const save = vi.fn();
  const close = vi.fn();
  const view = renderBindings(WebnovelOnboardingDialog, {
    open: true,
    models,
    preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
    currentCategory: null,
    books,
    activeBookId: book.id,
    activeWorkspaceType: book.workspaceType,
    agentTeamCatalog: { teams: [], bookBindings: {} },
    onSave: save,
    onClose: close
  });
  cleanup.push(() => view.app.unmount());
  const state = (
    view.vm.$ as unknown as {
      setupState: {
        selectedBookId: string;
        planning: { modelId: string | null; thinkingLevel?: "high" };
        trackPresetId: string;
        narrativeMode: string;
        saveAndApply(): void;
      };
    }
  ).setupState;
  return { ...view, state, save, close };
}

describe("WebnovelOnboardingDialog", () => {
  it("shows stage models without a team configuration view", () => {
    const view = mount();
    const text = view
      .nodes()
      .map((node) => node.text)
      .join(" ");
    expect(text).toContain("写作智能体与阶段模型");
    expect(text).not.toContain("云端智能体团队");
    expect(text).not.toContain("同步应用到当前云端团队");
    expect(view.nodes().some((node) => node.tagName === "NAV")).toBe(false);
    expect(
      view.nodes().some((node) => node.tagName === "WEBNOVELWORKFLOWHUB")
    ).toBe(false);
    expect("viewMode" in view.state).toBe(false);
  });

  it("saves global defaults without requiring a target book", async () => {
    const view = mount();
    view.state.selectedBookId = "";
    view.state.planning.modelId = "planner";
    await view.vm.$nextTick();
    const saveButton = view
      .nodes()
      .find((node) => node.text.includes("保存配置"));
    expect(saveButton?.props.disabled).not.toBe(true);
    activate(saveButton!);
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({
        bookPlan: { mode: "none" },
        afterSave: "close"
      })
    );
  });

  it("saves selected-book stage models and skills without team changes", async () => {
    const view = mount();
    view.state.trackPresetId = "qidian_serial";
    view.state.planning = { modelId: "draft-planner", thinkingLevel: "high" };
    await view.vm.$nextTick();
    view.state.saveAndApply();
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({
        bookPlan: {
          mode: "existing",
          bookId: "book-1",
          workspaceType: "long",
          trackPresetId: "qidian_serial",
          narrativeMode: "shortdrama_adapted"
        },
        afterSave: "close",
        selectedTeamId: null,
        selectedTeam: null,
        syncTeam: false,
        teamBindings: [],
        preferences: expect.objectContaining({
          planning: expect.objectContaining({ modelId: "draft-planner" })
        })
      })
    );
  });

  it("preserves the selected narrative track in the existing-book plan", () => {
    const view = mount();
    view.state.narrativeMode = "standard_webnovel";
    view.state.saveAndApply();
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({
        bookPlan: expect.objectContaining({
          mode: "existing",
          narrativeMode: "standard_webnovel"
        })
      })
    );
  });

  it("allows saving global-only settings when no books exist", () => {
    const view = mount([]);
    view.state.selectedBookId = "";
    const saveButton = view
      .nodes()
      .find((node) => node.text.includes("保存配置"));
    expect(saveButton?.props.disabled).not.toBe(true);
    activate(saveButton!);
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({ bookPlan: { mode: "none" } })
    );
  });
});
