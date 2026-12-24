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
import { locale } from "../i18n";
import WebnovelOnboardingDialog, {
  type OnboardingWritableBook
} from "./WebnovelOnboardingDialog.vue";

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
  locale.value = "zh-CN";
});

function mount(books: readonly OnboardingWritableBook[] = [book]) {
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
    books,
    activeBookId: book.id,
    activeWorkspaceType:
      books.find((candidate) => candidate.id === book.id)?.workspaceType ??
      null,
    onSave: save,
    onCreateBook: createBook,
    onClose: close
  });
  cleanup.push(() => view.app.unmount());
  const state = (
    view.vm.$ as unknown as {
      setupState: {
        selectedBookId: string;
        trackPresetId: string;
        narrativeMode: string;
        saveAndApply(): void;
      };
    }
  ).setupState;
  return { ...view, state, save, close, createBook };
}

describe("WebnovelOnboardingDialog", () => {
  it("shows book skills and narrative settings without model or team controls", () => {
    const view = mount();
    const text = view
      .nodes()
      .map((node) => node.text)
      .join(" ");
    expect(text).toContain("写作引导");
    expect(text).not.toMatch(/双模型|阶段模型|规划模型|正文.*模型/);
    expect(text).not.toContain("云端智能体团队");
    expect(text).not.toContain("同步应用到当前云端团队");
    expect(view.nodes().some((node) => node.tagName === "NAV")).toBe(false);
    expect(
      view.nodes().some((node) => node.tagName === "WEBNOVELWORKFLOWHUB")
    ).toBe(false);
    expect("viewMode" in view.state).toBe(false);
  });

  it.each(["zh-CN", "en-US"] as const)(
    "opens book creation instead of saving model defaults without a book (%s)",
    async (language) => {
      locale.value = language;
      const view = mount([]);
      await view.vm.$nextTick();
      const button = view
        .nodes()
        .find(
          (node) =>
            node.text === (language === "en-US" ? "Create book" : "新建作品")
        );
      expect(button).toBeDefined();
      activate(button!);
      expect(view.createBook).toHaveBeenCalledOnce();
      expect(view.save).not.toHaveBeenCalled();
      expect(
        view
          .nodes()
          .map((node) => node.text)
          .join(" ")
      ).not.toMatch(
        /双模型|阶段模型|Dual.Model|Stage [Mm]odel|Planning model|Drafting.*model/
      );
    }
  );

  it.each(["short", "script", "long"] as const)(
    "saves %s book skills and narrative settings without model changes",
    async (workspaceType) => {
      const view = mount([{ ...book, workspaceType }]);
      view.state.trackPresetId = "qidian_serial";
      view.state.narrativeMode = "shortdrama_adapted";
      await view.vm.$nextTick();
      view.state.saveAndApply();
      expect(view.save).toHaveBeenCalledWith(
        expect.objectContaining({
          bookPlan: {
            mode: "existing",
            bookId: "book-1",
            workspaceType,
            trackPresetId: "qidian_serial",
            narrativeMode: "shortdrama_adapted"
          },
          afterSave: "close"
        })
      );
      expect(view.save.mock.lastCall?.[0]).not.toHaveProperty("preferences");
      expect(view.save.mock.lastCall?.[0]).not.toHaveProperty("teamBindings");
    }
  );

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

  it("ignores a save request when no book is selected", () => {
    const view = mount([]);
    view.state.saveAndApply();
    expect(view.save).not.toHaveBeenCalled();
  });
});
