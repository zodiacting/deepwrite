// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import {
  renderBindings,
  activate,
  BindingNode
} from "../../components/bookBindings.test-support";
import RevisionResultPanel from "./RevisionResultPanel.vue";
import { useRevisionAnalysis } from "./useRevisionAnalysis";
import type { WritableBook } from "../../utils/bookAgentsMd";
vi.mock("../../components/PopupSelect.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: ["modelValue", "options", "accessibleLabel", "disabled"],
      emits: ["update:modelValue"],
      setup(props) {
        return () =>
          h("button", {
            class: "test-selector",
            value: props.modelValue,
            options: props.options,
            disabled: props.disabled,
            "aria-label": props.accessibleLabel
          });
      }
    })
  };
});
vi.mock("../../components/MarkdownContent.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return { default: defineComponent({ setup: () => () => h("div") }) };
});
vi.mock("../../ui-feedback", () => ({
  uiMessage: { error: vi.fn(), info: vi.fn(), success: vi.fn() }
}));
const cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
function mount(books?: WritableBook[], activeBookKey?: string) {
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  Object.assign(BindingNode.prototype, {
    getRootNode: () => ({ activeElement: null })
  });
  const controller = useRevisionAnalysis({
    api: () => ({}) as MaomaoxiezuoApi
  });
  controller.result.value = {
    title: "Rule",
    body: "Use actions",
    description: "",
    report: ""
  };
  const persist = vi
    .spyOn(controller, "persistToBookAgentsMd")
    .mockResolvedValue(true);
  const view = renderBindings(RevisionResultPanel, {
    controller,
    catalogSnapshot: null,
    ...(books ? { writableBooks: books } : {}),
    ...(activeBookKey ? { activeBookKey } : {})
  });
  cleanup.push(() => {
    view.app.unmount();
    controller.dispose();
  });
  const target = () =>
    view.nodes().find((node) => node.props["aria-label"] === "目标作品");
  const save = () =>
    view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" &&
          ["写入本书写作规范", "正在写入…"].includes(node.text)
      );
  return { ...view, controller, persist, target, save };
}
const books: WritableBook[] = [
  { id: "same", title: "Short", workspaceType: "short" },
  { id: "same", title: "Long", workspaceType: "long" }
];
describe("revision result book rules controls", () => {
  it("preserves the previous panel layout when optional book props are absent", () => {
    const view = mount();
    expect(view.target()).toBeUndefined();
    expect(view.save()).toBeUndefined();
  });
  it("defaults to the active book, distinguishes equal IDs by workspace type, and permits an empty description", async () => {
    const view = mount(books, "long:same");
    expect(view.target()!.props.value).toBe("long:same");
    expect(view.target()!.props.options).toEqual([
      { value: "short:same", label: "Short" },
      { value: "long:same", label: "Long" }
    ]);
    expect(view.save()!.props.disabled).toBe(false);
    activate(view.save()!);
    await nextTick();
    expect(view.persist).toHaveBeenCalledWith(books[1]);
  });
  it("falls back to the first book and disables saving for no books, empty title/body, or a pending save", async () => {
    const view = mount(books, "missing");
    expect(view.target()!.props.value).toBe("short:same");
    view.controller.result.value!.body = " ";
    await nextTick();
    expect(view.save()!.props.disabled).toBe(true);
    view.controller.result.value!.body = "Rule";
    view.controller.savingBookRules.value = true;
    await nextTick();
    expect(view.save()!.props.disabled).toBe(true);
    const noBooks = mount([]);
    expect(noBooks.save()!.props.disabled).toBe(true);
    expect(noBooks.target()!.props.disabled).toBe(true);
  });
});
