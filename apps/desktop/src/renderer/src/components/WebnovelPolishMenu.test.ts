// @vitest-environment deepwrite-renderer
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import WebnovelPolishMenu from "./WebnovelPolishMenu.vue";
import { locale } from "../i18n";
vi.mock("vue", async (original) => {
  const vue = await original<typeof import("vue")>();
  return {
    ...vue,
    Transition: vue.defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          slots.default?.()
    })
  };
});
const cleanup: (() => void)[] = [];
let doc: EventTarget & { activeElement?: BindingNode };
beforeEach(() => {
  doc = new EventTarget();
  vi.stubGlobal("document", doc);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
    vi.stubGlobal(name, BindingNode);
  Object.assign(BindingNode.prototype, {
    getBoundingClientRect: () => ({
      top: 40,
      bottom: 70,
      left: 50,
      right: 180,
      width: 130,
      height: 30
    }),
    contains(this: BindingNode, target: BindingNode) {
      for (let node: BindingNode | null = target; node; node = node.parent)
        if (node === this) return true;
      return false;
    },
    focus(this: BindingNode) {
      doc.activeElement = this;
    },
    scrollHeight: 320,
    clientHeight: 320,
    scrollTop: 0
  });
});
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
  locale.value = "zh-CN";
});
async function settle() {
  for (let i = 0; i < 4; i++) await nextTick();
}
function mount(props = {}) {
  const capture = vi.fn(),
    action = vi.fn();
  const view = renderBindings(WebnovelPolishMenu, {
    onCapture: capture,
    onAction: action,
    ...props
  });
  cleanup.push(() => view.app.unmount());
  const trigger = () =>
    view.nodes().find((node) => node.props.role === "combobox")!;
  const wrapper = () =>
    view.nodes().find((node) => node.props.class === "webnovel-polish-menu")!;
  const menu = () => view.nodes().find((node) => node.props.role === "listbox");
  return { ...view, trigger, wrapper, menu, capture, action };
}
describe("manuscript polish menu", () => {
  it("uses a screenplay label without changing the novel menu", () => {
    expect(mount({ screenplay: true }).trigger().props["aria-label"]).toBe(
      "剧本精修"
    );
    expect(mount().trigger().props["aria-label"]).toBe("网文精修");
  });
  it("captures the editor selection and prevents focus theft before opening all five actions", async () => {
    const view = mount();
    const preventDefault = vi.fn();
    activate(view.wrapper(), "onMousedownCapture", { preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(view.capture).toHaveBeenCalledOnce();
    activate(view.trigger());
    await settle();
    expect(view.menu()).toBeDefined();
    const options = view.nodes().filter((node) => node.props.role === "option");
    expect(options).toHaveLength(5);
    activate(options[4]!);
    await settle();
    expect(view.action).toHaveBeenCalledWith("set_style_anchor");
    expect(view.menu()).toBeUndefined();
  });
  it("supports keyboard capture, Escape, outside dismissal and English labels", async () => {
    locale.value = "en-US";
    const view = mount();
    expect(view.trigger().props["aria-label"]).toBe("Polish");
    activate(view.wrapper(), "onKeydownCapture", { key: "ArrowDown" });
    activate(view.trigger(), "onKeydown", { key: "ArrowDown" });
    await settle();
    expect(view.capture).toHaveBeenCalledOnce();
    activate(view.menu()!, "onKeydown", { key: "Escape" });
    await settle();
    expect(view.menu()).toBeUndefined();
    activate(view.trigger());
    await settle();
    const event = new Event("pointerdown");
    Object.defineProperty(event, "target", { value: new BindingNode() });
    doc.dispatchEvent(event);
    await settle();
    expect(view.menu()).toBeUndefined();
    expect(view.action).not.toHaveBeenCalled();
  });
  it.each(["disabled", "busy", "readonly"])(
    "disables capture and actions when %s",
    async (field) => {
      const view = mount({ [field]: true });
      expect(view.trigger().props.disabled).toBe(true);
      activate(view.wrapper(), "onMousedownCapture");
      activate(view.trigger());
      await settle();
      expect(view.capture).not.toHaveBeenCalled();
      expect(view.menu()).toBeUndefined();
    }
  );
  it("closes an already open menu as soon as the busy prop changes", async () => {
    const props = reactive({ busy: false });
    const view = renderBindings(WebnovelPolishMenu, props);
    cleanup.push(() => view.app.unmount());
    activate(view.nodes().find((node) => node.props.role === "combobox")!);
    await settle();
    expect(view.nodes().some((node) => node.props.role === "listbox")).toBe(
      true
    );
    // Root props are snapshots in the minimal host; update via the app vnode.
    const vnode = view.vm.$.vnode;
    vnode.component!.props.busy = true;
    await settle();
    expect(view.nodes().some((node) => node.props.role === "listbox")).toBe(
      false
    );
  });
});
