import { createRenderer } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { useSidebarOrderDrag } from "./useSidebarOrderDrag";

const runtime = vi.hoisted(() => ({
  start: vi.fn(),
  click: vi.fn(),
  stop: vi.fn()
}));
vi.mock("./sidebarOrderDragRuntime", () => ({
  createSidebarOrderDrag: () => runtime
}));

class Row extends EventTarget {
  isConnected = true;
}
const renderer = createRenderer({
  patchProp() {},
  insert() {},
  remove() {},
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  setText() {},
  setElementText() {},
  parentNode: () => null,
  nextSibling: () => null
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function fixture() {
  vi.stubGlobal("Element", Row);
  vi.stubGlobal("HTMLElement", Row);
  vi.stubGlobal("window", new EventTarget());
  let facade!: ReturnType<typeof useSidebarOrderDrag>;
  const app = renderer.createApp({
    setup() {
      facade = useSidebarOrderDrag({
        sections: () => [],
        pinnedNodes: () => [],
        domainForPinnedNode: () => "creation",
        longTreeActionsDisabled: () => false,
        onReorderLibrary() {},
        onReorderCreationNode() {}
      });
      return () => null;
    }
  });
  app.mount({});
  const pointer = {
    button: 0,
    isPrimary: true,
    pointerId: 1,
    clientX: 10,
    clientY: 10,
    target: new Row(),
    currentTarget: new Row()
  } as unknown as PointerEvent;
  return { app, facade, pointer };
}

it("does not replay a released gesture after loading and disposes the loaded runtime", async () => {
  const { app, facade, pointer } = fixture();
  try {
    facade.start(pointer);
    window.dispatchEvent(
      Object.assign(new Event("pointerup"), { pointerId: 1 })
    );
    await vi.dynamicImportSettled();
    expect(runtime.start).not.toHaveBeenCalled();
    facade.start(pointer);
    expect(runtime.start).toHaveBeenCalledWith(pointer);
    const click = {} as MouseEvent;
    facade.click(click);
    expect(runtime.click).toHaveBeenCalledWith(click);
  } finally {
    app.unmount();
  }
  expect(runtime.stop).toHaveBeenCalledOnce();
});

it("does not start a pending gesture after the sidebar unmounts", async () => {
  const { app, facade, pointer } = fixture();
  facade.start(pointer);
  app.unmount();
  await vi.dynamicImportSettled();
  expect(runtime.start).not.toHaveBeenCalled();
});
