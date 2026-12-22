import { afterEach, beforeEach, expect, vi } from "vitest";
import { createRenderer, nextTick, type Component, type Plugin } from "vue";
import { dismissUiMessage, uiMessageItems } from "../ui-feedback";

/** Minimal host for exercising real Vue rendering and component event handlers. */
export class BindingNode extends EventTarget {
  parent: BindingNode | null = null;
  children: BindingNode[] = [];
  props: Record<string, unknown> = {};
  text = "";
  value = "";
  tagName: string;
  nodeType = 1;
  classList = { add() {}, remove() {} };
  style = { display: "", setProperty() {} };
  constructor(public tag = "div") {
    super();
    this.tagName = tag.toUpperCase();
  }
  get ownerDocument() {
    return document;
  }
  focus() {}
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  getBoundingClientRect() {
    return { top: 0, bottom: 40, height: 40, width: 300, left: 0, right: 300 };
  }
  getRootNode() {
    return this;
  }
  getClientRects() {
    return [1];
  }
  querySelectorAll() {
    return [];
  }
}
function detach(node: BindingNode) {
  if (node.parent)
    node.parent.children.splice(node.parent.children.indexOf(node), 1);
  node.parent = null;
}
export function renderBindings(
  component: Component,
  props = {},
  plugin?: Plugin
) {
  const body = new BindingNode("body");
  const renderer = createRenderer<BindingNode, BindingNode>({
    patchProp: (el, key, _previous, value) => {
      el.props[key] = value;
    },
    insert(node, parent, anchor) {
      detach(node);
      parent.children.splice(
        anchor ? parent.children.indexOf(anchor) : parent.children.length,
        0,
        node
      );
      node.parent = parent;
    },
    remove: detach,
    createElement: (tag) => new BindingNode(tag),
    createText: (text) => Object.assign(new BindingNode("#text"), { text }),
    createComment: () => new BindingNode("#comment"),
    setText: (node, text) => {
      node.text = text;
    },
    setElementText: (node, text) => {
      node.text = text;
    },
    parentNode: (node) => node.parent,
    nextSibling: (node) =>
      node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
    querySelector: () => body
  });
  const root = new BindingNode();
  const app = renderer.createApp(component, props);
  if (plugin) app.use(plugin);
  const vm = app.mount(root);
  const nodes = () => {
    function walk(node: BindingNode): BindingNode[] {
      return [node, ...node.children.flatMap(walk)];
    }
    return [...walk(body), ...walk(root)];
  };
  return { app, vm, body, root, nodes };
}
export function activate(
  node: BindingNode,
  event = "onClick",
  payload: unknown = {}
) {
  const handler = node.props[event];
  if (typeof handler !== "function")
    throw new Error(`Missing ${event} handler`);
  return handler({
    stopPropagation() {},
    preventDefault() {},
    ...(payload as object)
  });
}

export function bindingText(node: BindingNode): string {
  return node.text + node.children.map(bindingText).join("");
}

export function bindingDescendants(node: BindingNode): BindingNode[] {
  return [node, ...node.children.flatMap(bindingDescendants)];
}

export function findBinding(
  scope: BindingNode,
  label: string,
  matches: (node: BindingNode) => boolean
) {
  const result = bindingDescendants(scope).filter(matches);
  expect(result, label).toHaveLength(1);
  return result[0]!;
}

export function bindingButton(scope: BindingNode, label: string) {
  return findBinding(
    scope,
    label,
    (node) => node.tag === "button" && bindingText(node).trim() === label
  );
}

export function clickBinding(button: BindingNode) {
  expect(button.props.disabled).not.toBe(true);
  activate(button);
}

export function inputBinding(node: BindingNode, value: string) {
  node.value = value;
  node.dispatchEvent(new Event("input"));
}

export async function settleBindings() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

/** Mount components with their real popup, teleport and form bindings. */
export function useBindingInteractions() {
  const unmounts: Array<() => void> = [];
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn");
    vi.stubGlobal(
      "document",
      Object.assign(new EventTarget(), {
        activeElement: null,
        body: { offsetHeight: 0 }
      })
    );
    vi.stubGlobal(
      "window",
      Object.assign(new EventTarget(), {
        innerWidth: 1000,
        innerHeight: 700,
        getComputedStyle: () => ({})
      })
    );
    vi.stubGlobal("HTMLButtonElement", BindingNode);
    vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => {
      frame(0);
      return 0;
    });
  });
  afterEach(async () => {
    try {
      unmounts.splice(0).forEach((unmount) => unmount());
      await settleBindings();
      expect(warn).not.toHaveBeenCalled();
      expect(
        uiMessageItems.value.filter(({ kind }) => kind === "error")
      ).toEqual([]);
    } finally {
      for (const { id } of uiMessageItems.value) dismissUiMessage(id);
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });
  return (component: Component, props?: object) => {
    const view = renderBindings(component, props);
    unmounts.push(() => view.app.unmount());
    async function choose(scope: BindingNode, label: string, option: string) {
      clickBinding(
        findBinding(
          scope,
          label,
          (node) =>
            node.props.role === "combobox" && node.props["aria-label"] === label
        )
      );
      await settleBindings();
      const options = bindingDescendants(view.body).filter(
        (node) => node.props.role === "option"
      );
      const picked = options.filter(
        (node) => bindingText(node).trim() === option
      );
      expect(picked, option).toHaveLength(1);
      clickBinding(picked[0]!);
      await settleBindings();
    }
    return { ...view, choose };
  };
}
