import { createRenderer, type Component, type Plugin } from "vue";

/** Minimal host for exercising real Vue rendering and component event handlers. */
export class BindingNode extends EventTarget {
  parent: BindingNode | null = null;
  children: BindingNode[] = [];
  props: Record<string, unknown> = {};
  text = "";
  value = "";
  tagName: string;
  nodeType = 1;
  style = { display: "", setProperty() {} };
  constructor(public tag = "div") {
    super();
    this.tagName = tag.toUpperCase();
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
