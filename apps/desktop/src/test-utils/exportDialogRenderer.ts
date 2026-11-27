import * as Vue from "vue";
import { parse, compileScript, compileTemplate } from "vue/compiler-sfc";
import ShortDialog from "../renderer/src/components/ExportShortManuscriptDialog.vue";
import LongDialog from "../renderer/src/components/ExportLongManuscriptDialog.vue";
import LibraryDialog from "../renderer/src/components/export/ExportLibraryPackageDialog.vue";
import Shell from "../renderer/src/components/export/ExportDialogShell.vue";
import Options from "../renderer/src/components/export/ExportOptionCards.vue";
import Checklist from "../renderer/src/components/export/ExportChecklist.vue";
import Scope from "../renderer/src/components/export/ExportScopeNotice.vue";
import Icon from "../renderer/src/components/AppIcon.vue";
import shortSource from "../renderer/src/components/ExportShortManuscriptDialog.vue?raw";
import longSource from "../renderer/src/components/ExportLongManuscriptDialog.vue?raw";
import librarySource from "../renderer/src/components/export/ExportLibraryPackageDialog.vue?raw";
import shellSource from "../renderer/src/components/export/ExportDialogShell.vue?raw";
import optionSource from "../renderer/src/components/export/ExportOptionCards.vue?raw";
import checklistSource from "../renderer/src/components/export/ExportChecklist.vue?raw";
import scopeSource from "../renderer/src/components/export/ExportScopeNotice.vue?raw";
import iconSource from "../renderer/src/components/AppIcon.vue?raw";
import {
  createRenderer,
  h,
  nextTick,
  reactive,
  ssrContextKey,
  type Component
} from "vue";
import { vi } from "vitest";

// Vitest's Node transform provides ssrRender only. Compile the real templates
// with Vue's own binding metadata so this host can dispatch rendered events.
for (const [component, source] of [
  [ShortDialog, shortSource],
  [LongDialog, longSource],
  [LibraryDialog, librarySource],
  [Shell, shellSource],
  [Options, optionSource],
  [Checklist, checklistSource],
  [Scope, scopeSource],
  [Icon, iconSource]
] as const) {
  const { descriptor } = parse(source);
  const script = compileScript(descriptor, { id: "export-test" });
  const compiled = compileTemplate({
    source: descriptor.template!.content,
    filename: "export-test.vue",
    id: "export-test",
    compilerOptions: { bindingMetadata: script.bindings ?? {} }
  });
  if (compiled.errors.length) throw new Error(String(compiled.errors));
  const code = compiled.code
    .replace(
      /import \{([^}]+)\} from "vue"/gu,
      (_match, bindings: string) =>
        `const {${bindings.replace(/ as /gu, ": ")}} = Vue;`
    )
    .replace("export function render", "function render");
  Object.assign(component, {
    render: new Function("Vue", `${code}; return render;`)(Vue)
  });
}

/** Minimal Vue host: exercises real component renders and events without Electron. */
export class ExportTestElement {
  children: ExportTestElement[] = [];
  parent: ExportTestElement | null = null;
  props: Record<string, unknown> = {};
  text = "";
  constructor(readonly tag: string) {}
  focus(): void {
    (
      document as unknown as { activeElement: ExportTestElement }
    ).activeElement = this;
  }
  querySelectorAll(): {
    length: number;
    item(index: number): ExportTestElement;
  } {
    const nodes = descendants(this).filter(
      (node) => ["input", "button"].includes(node.tag) && !node.props.disabled
    );
    return { length: nodes.length, item: (index) => nodes[index]! };
  }
}
function descendants(node: ExportTestElement): ExportTestElement[] {
  return node.children.flatMap((child) => [child, ...descendants(child)]);
}
export async function flushExportDialog(): Promise<void> {
  await nextTick();
  await nextTick();
  await nextTick();
}
export function mountExportDialog(
  component: Component,
  initial: Record<string, unknown>
) {
  const body = new ExportTestElement("body");
  const opener = new ExportTestElement("button");
  const documentState = { activeElement: opener };
  vi.stubGlobal("document", documentState);
  vi.stubGlobal("HTMLElement", ExportTestElement);
  const renderer = createRenderer<ExportTestElement, ExportTestElement>({
    patchProp: (node, key, _old, value) => {
      node.props[key] = value;
    },
    insert: (node, parent, anchor) => {
      if (node.parent)
        node.parent.children.splice(node.parent.children.indexOf(node), 1);
      node.parent = parent;
      const index = anchor ? parent.children.indexOf(anchor) : -1;
      parent.children.splice(
        index < 0 ? parent.children.length : index,
        0,
        node
      );
    },
    remove: (node) => {
      if (node.parent)
        node.parent.children.splice(node.parent.children.indexOf(node), 1);
      node.parent = null;
    },
    createElement: (tag) => new ExportTestElement(tag),
    createText: (text) =>
      Object.assign(new ExportTestElement("text"), { text }),
    createComment: (text) =>
      Object.assign(new ExportTestElement("comment"), { text }),
    setText: (node, text) => {
      node.text = text;
    },
    setElementText: (node, text) => {
      node.text = text;
      node.children = [];
    },
    parentNode: (node) => node.parent,
    nextSibling: (node) =>
      node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
    querySelector: () => body
  });
  const props = reactive(initial);
  const app = renderer.createApp({ render: () => h(component, props) });
  app.provide(ssrContextKey, { modules: new Set() });
  app.mount(new ExportTestElement("root"));
  const nodes = () => descendants(body);
  const find = (predicate: (node: ExportTestElement) => boolean) => {
    const node = nodes().find(predicate);
    if (!node) throw new Error("Export control not found");
    return node;
  };
  const fire = (
    node: ExportTestElement,
    name: string,
    event: Record<string, unknown> = {}
  ) => {
    const handler = node.props[name] as (event: unknown) => void;
    const value = {
      target: node,
      currentTarget: node,
      preventDefault() {},
      stopPropagation() {},
      ...event
    };
    if (Array.isArray(handler)) handler.forEach((fn) => fn(value));
    else handler(value);
  };
  return {
    props,
    nodes,
    find,
    fire,
    opener,
    text: () =>
      nodes()
        .map((node) => node.text)
        .join(" "),
    choose: (value: string, checked = true) => {
      const node = find(
        (node) => node.tag === "input" && node.props.value === value
      );
      fire(node, "onChange", { target: { checked, value } });
    },
    submit: () =>
      fire(
        find((node) => node.tag === "form"),
        "onSubmit"
      ),
    unmount: () => app.unmount()
  };
}
