// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES } from "../utils/dualModelWorkflowPreferences";
import { BindingNode, renderBindings } from "./bookBindings.test-support";
import WebnovelOnboardingDialog from "./WebnovelOnboardingDialog.vue";

const book = {
  id: "book-1",
  title: "已有长篇",
  workspaceType: "long" as const,
  linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] }
};
const cleanup: Array<() => void> = [];

afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mount() {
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
    models: [],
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
    expect("title" in view.state).toBe(false);
    expect("createWorkspaceType" in view.state).toBe(false);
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
