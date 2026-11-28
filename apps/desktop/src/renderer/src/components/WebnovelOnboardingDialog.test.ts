// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences,
  useDualModelWorkflowPreferences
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

function mount() {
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
  const createBook = vi.fn();
  const view = renderBindings(WebnovelOnboardingDialog, {
    open: true,
    models,
    preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
    currentCategory: null,
    books: [book],
    activeBookId: book.id,
    activeWorkspaceType: book.workspaceType,
    agentTeamCatalog: { teams: [], bookBindings: {} },
    onSave: save,
    onClose: close,
    onCreateBook: createBook
  });
  cleanup.push(() => view.app.unmount());
  const state = (view.vm.$ as unknown as { setupState: Record<string, any> })
    .setupState;
  return { ...view, state, save, close, createBook };
}

describe("WebnovelOnboardingDialog", () => {
  it("opens on the workflow hub and has no book-creation draft", () => {
    const view = mount();
    expect(view.state.viewMode).toBe("hub");
    expect(
      view
        .nodes()
        .some((node) => node.props.class === "onboarding-dialog is-hub")
    ).toBe(true);
    expect("title" in view.state).toBe(false);
    expect("createWorkspaceType" in view.state).toBe(false);
  });

  it("uses the config grid mode while the setup tab is open", async () => {
    const view = mount();
    view.state.viewMode = "config";
    await view.vm.$nextTick();
    expect(
      view
        .nodes()
        .some((node) => node.props.class === "onboarding-dialog is-config")
    ).toBe(true);
  });

  it("allows global defaults with existing books and no selected target", async () => {
    const view = mount();
    view.state.viewMode = "config";
    view.state.selectedBookId = "";
    view.state.planning.modelId = "planner";
    await view.vm.$nextTick();
    const saveButton = view
      .nodes()
      .find((node) => node.text.includes("仅保存默认双模型"));
    expect(saveButton?.props.disabled).not.toBe(true);
    activate(saveButton!);
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({ bookPlan: { mode: "none" }, afterSave: "hub" })
    );
  });

  it("emits create-book save intent from the global create action", async () => {
    const view = mount();
    view.state.viewMode = "config";
    view.state.selectedBookId = "";
    view.state.planning.modelId = "planner";
    await view.vm.$nextTick();
    const createButton = view
      .nodes()
      .find((node) => node.text.includes("保存双模型并去开书"));
    activate(createButton!);
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({ afterSave: "create-book" })
    );
  });

  it("persists a draft before the config shortcut opens book creation", async () => {
    const view = mount();
    view.state.viewMode = "config";
    view.state.planning = { modelId: "draft-planner", thinkingLevel: "high" };
    await view.vm.$nextTick();
    const shortcut = view
      .nodes()
      .find(
        (node) => node.props.class === "subtle-button create-book-shortcut"
      );
    activate(shortcut!);
    expect(
      useDualModelWorkflowPreferences().preferences.value.planning
    ).toEqual({
      modelId: "draft-planner",
      thinkingLevel: "high"
    });
    expect(view.createBook).toHaveBeenCalledOnce();
  });

  it("delegates creation and saves an existing-book configuration", async () => {
    const view = mount();
    view.state.viewMode = "config";
    await view.state.saveAndApply();
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({
        bookPlan: {
          mode: "existing",
          bookId: "book-1",
          workspaceType: "long",
          trackPresetId: "none"
        }
      })
    );
    expect(view.createBook).not.toHaveBeenCalled();
  });

  it("can save global model defaults when no books exist", async () => {
    const view = mount();
    view.state.selectedBookId = "";
    view.state.viewMode = "config";
    await view.state.saveAndApply();
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({ bookPlan: { mode: "none" } })
    );
  });
});
