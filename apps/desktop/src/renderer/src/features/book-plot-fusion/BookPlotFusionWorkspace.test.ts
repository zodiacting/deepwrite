// @vitest-environment deepwrite-renderer
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, shallowRef } from "vue";
import type { BookPlotFusionUpdateStateInput } from "@maomaoxiezuo/contracts/renderer";
import {
  activate,
  bindingButton,
  bindingText,
  settleBindings,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import { block, node, referenceBlock, state } from "./fusion.test-support";
import { getActiveFusionDrag } from "./plotFusionDrag";
import { getBookPlotFusionFocus } from "./focus";
import { fusionWidths } from "./useFusionColumns";
import type { FusionTargetOption } from "./types";
import longConversationSource from "./BookPlotFusionLongConversation.vue?raw";
import longWorkspaceModuleSource from "../../components/LongWorkspaceModule.vue?raw";
import { notifyBookPlotFusionPrefixWarning } from "../../composables/agent-conversation/book-plot-fusion-warning";
import LongPlanningActions from "../../components/LongPlanningActions.vue";
import BookPlotFusionWorkspace from "./BookPlotFusionWorkspace.vue";

const render = useBindingInteractions();
const source = referenceBlock("new", "归途");
async function workspace(
  projectType: "long" | "short" | "script" = "long",
  withLinkedTarget: boolean | "all" = false,
  withEditorSlot = false,
  fromTree = false,
  guide?: "empty" | "disabled" | "ready" | "chat"
) {
  let current = structuredClone(state);
  current.tree[0]!.styleAnchor = true;
  const mappedTarget: FusionTargetOption = {
    kind: projectType === "long" ? "long_arc" : "catalog_plot_card",
    targetId: "one",
    title: "转折"
  };
  if (withLinkedTarget)
    current.tree[0]!.targetLinks = [
      { kind: mappedTarget.kind, targetId: mappedTarget.targetId }
    ];
  if (withLinkedTarget === "all")
    current.tree[1]!.targetLinks = [...current.tree[0]!.targetLinks];
  if (guide === "empty") current.tree = [];
  if (guide === "disabled") current.tree.forEach((n) => (n.enabled = false));
  const updateState = vi.fn(
    async ({ patch, expectedRevision }: BookPlotFusionUpdateStateInput) => {
      expect(expectedRevision).toBe(current.revision);
      current = {
        ...current,
        blocks: patch.blocks ?? current.blocks,
        tree: patch.tree ?? current.tree,
        revision: expectedRevision + 1
      };
      return current;
    }
  );
  const api = {
    getState: vi.fn(async () => current),
    updateState,
    listLegacySessions: async () => ({ sessions: [] }),
    listSources: vi.fn(async () => [
      { kind: "decomposition", id: "job", title: "事件集" }
    ]),
    listDecompositionBlocks: async () => [source, current.blocks.a],
    prefetchReferenceBlocks: vi.fn(async () => ({})),
    previewBlock: vi.fn(async () => ({ text: "只读原文" }))
  };
  Object.assign(window, { maomaoxiezuo: { bookPlotFusion: api } });
  vi.stubGlobal("Document", EventTarget);
  const onExpandLeft = vi.fn();
  const draft = ref("未发送");
  const draftScope =
    shallowRef<import("@maomaoxiezuo/contracts/renderer").FusionDraftScope>();
  const onQuickPrompt = vi.fn(
    (value: string) => (draft.value += `\n\n${value}`)
  );
  const onWorkflowPrompt = vi.fn(
    (action: { prompt: string; prepareScope: () => boolean }) => {
      if (action.prepareScope()) draft.value = action.prompt;
    }
  );
  const editorOpen = ref(false);
  const selectedResourceId = ref("fusion-root");
  const projectId = ref("sandbox");
  const treeVisit = shallowRef(fromTree ? { bookId: "sandbox" } : undefined);
  const editorTarget = shallowRef<FusionTargetOption | null>(null);
  const onOpenTarget = vi.fn((target: FusionTargetOption) => {
    editorTarget.value = target;
    editorOpen.value = true;
  });
  const onOpenEditor = vi.fn(() => (editorOpen.value = true));
  const onCloseEditor = vi.fn(() => (editorOpen.value = false));
  const view = render(
    defineComponent({
      setup() {
        return () =>
          h(
            BookPlotFusionWorkspace,
            {
              book: { projectType, projectId: projectId.value, title: "测试" },
              treeVisit: treeVisit.value,
              draftScope,
              targets: [mappedTarget],
              leftCollapsed: true,
              editorOpen: editorOpen.value,
              editorAvailable: withEditorSlot,
              editorTarget: editorTarget.value,
              onExpandLeft,
              onQuickPrompt,
              onWorkflowPrompt,
              onOpenTarget,
              onOpenEditor,
              onCloseEditor
            },
            {
              conversation: () => [
                h("textarea", { value: draft.value }),
                guide &&
                  h(LongPlanningActions, {
                    workspaceIndex: null,
                    role: "planning",
                    disabled: false,
                    active: guide === "chat",
                    modelReady: false,
                    onPrompt: ({ value }) => onQuickPrompt(value)
                  })
              ],
              editor: () =>
                h(
                  "div",
                  { class: "test-editor" },
                  editorTarget.value?.title ?? "原有编辑器"
                )
            }
          );
      }
    })
  );
  await settleBindings();
  const all = (cls: string) =>
    view.nodes().filter((n) => String(n.props.class).split(" ").includes(cls));
  const one = (cls: string) => all(cls)[0]!;
  const chat = one("fusion-conversation-panel");
  const input = chat.children.find((n) => n.tag === "textarea")!;
  const focus = vi.spyOn(input, "focus");
  Object.assign(chat, { querySelector: () => input });
  return {
    ...view,
    projectId,
    treeVisit,
    draftScope,
    api,
    one,
    all,
    chat,
    input,
    focus,
    openEditor: () => (editorOpen.value = true),
    selectedResourceId,
    editorTarget,
    onOpenTarget,
    onOpenEditor,
    onCloseEditor,
    onExpandLeft,
    onQuickPrompt,
    onWorkflowPrompt,
    current: () => current
  };
}

describe("persistent three-column workspace", () => {
  it("keeps settings out of chat and closes them without touching the tree or draft", async () => {
    const ui = await workspace();
    expect(
      ui.one("fusion-status-bar").contains(ui.one("fusion-quick-actions"))
    ).toBe(true);
    expect(ui.chat.contains(ui.one("fusion-quick-actions"))).toBe(false);
    const panel = ui.one("fusion-settings-panel");
    expect(panel.props.hidden).toBe(true);
    await activate(ui.one("fusion-settings-trigger"));
    expect(panel.props.hidden).toBe(false);
    await activate(ui.one("fusion-settings"), "onKeydown", { key: "Escape" });
    expect(panel.props.hidden).toBe(true);
    expect(ui.input.props.value).toBe("未发送");
    expect(ui.api.updateState).not.toHaveBeenCalled();
  });
  it.each(["empty", "disabled", "ready"] as const)(
    "guides a %s novel tree without sending or enabling nodes",
    async (guide) => {
      const ui = await workspace("long", false, false, true, guide);
      expect(bindingText(ui.chat)).toContain("融梗成书方案");
      expect(bindingText(ui.chat)).not.toContain("新书灵感");
      await activate(ui.one("guide-start"));
      await settleBindings();
      if (guide === "ready") {
        expect(ui.onWorkflowPrompt).toHaveBeenCalledWith(
          expect.objectContaining({
            role: "planning",
            sendImmediately: false,
            prompt: expect.stringContaining("成书方案")
          })
        );
        expect(ui.draftScope.value?.nodeIds).toEqual(["n-a", "n-b"]);
      } else {
        expect(
          ui.one(guide === "empty" ? "fusion-books" : "fusion-inspector-scroll")
        ).toBeDefined();
        expect(ui.onWorkflowPrompt).not.toHaveBeenCalled();
        expect(ui.input.props.value).toBe("未发送");
      }
      expect(ui.api.updateState).not.toHaveBeenCalled();
      expect(ui.onQuickPrompt).not.toHaveBeenCalled();
    }
  );
  it("updates both entry points after appending a block during an existing chat", async () => {
    const ui = await workspace("long", "all", false, false, "chat");
    expect(bindingText(ui.one("fusion-quick-actions"))).toContain(
      "生成大纲与设定"
    );
    const row = ui.all("fusion-outline-row").at(-1)!;
    activate(ui.one("fusion-source-card"), "onDragstart");
    await activate(row, "onDrop", { currentTarget: row, clientY: 38 });
    await settleBindings();
    expect(bindingText(ui.one("fusion-quick-actions"))).toContain(
      "续纲与设定（1）"
    );
    await ui.choose(ui.root, "创作指令", "展开创作向导");
    expect(ui.one("fusion-conversation-panel")).toBe(ui.chat);
    expect(ui.onWorkflowPrompt).not.toHaveBeenCalled();
    expect(ui.input.props.value).toBe("未发送");
    await activate(ui.one("guide-start"));
    const added = ui.current().tree.find((n) => n.blockId === "new")!;
    expect(ui.draftScope.value).toMatchObject({
      nodeIds: [added.nodeId],
      fullTree: false,
      revision: ui.current().revision
    });
    expect(ui.api.updateState).toHaveBeenCalledOnce();
  });
  it("reopens the guide from an ongoing conversation and focuses the continuation without a new session", async () => {
    const ui = await workspace("long", true, false, true, "chat");
    expect(ui.all("guide-start")).toHaveLength(0);
    await ui.choose(ui.root, "创作指令", "展开创作向导");
    expect(bindingText(ui.one("guide-start"))).toContain("续纲与设定（1）");
    expect(ui.input.props.value).toBe("未发送");
    await activate(ui.one("guide-start"));
    expect(ui.draftScope.value?.nodeIds).toEqual(["n-b"]);
    await ui.choose(ui.root, "创作指令", "收起创作向导");
    expect(ui.all("guide-start")).toHaveLength(0);
    expect(ui.api.updateState).not.toHaveBeenCalled();
    expect(ui.onWorkflowPrompt).toHaveBeenCalledOnce();
    expect(ui.onQuickPrompt).not.toHaveBeenCalled();
  });
  it.each(["short", "script", "long"] as const)(
    "opens the %s tree without loading sources and expands the shelf in the same workspace",
    async (kind) => {
      const { api, one, all, treeVisit, chat, input } = await workspace(
        kind,
        false,
        false,
        true
      );
      const tree = one("fusion-tree");
      expect(api.listSources).not.toHaveBeenCalled();
      expect(all("fusion-panel-resizer")).toHaveLength(1);
      expect(bindingText(one("fusion-shelf-toggle"))).toContain("打开智能融梗");
      await activate(one("fusion-shelf-toggle"));
      await settleBindings();
      expect(api.listSources).toHaveBeenCalledOnce();
      expect(all("fusion-panel-resizer")).toHaveLength(2);
      expect(one("fusion-tree")).toBe(tree);
      treeVisit.value = { bookId: "sandbox" };
      await settleBindings();
      expect(all("fusion-panel-resizer")).toHaveLength(1);
      expect(one("fusion-conversation-panel")).toBe(chat);
      expect(input.props.value).toBe("未发送");
      expect(api.getState).toHaveBeenCalledOnce();
      expect(api.updateState).not.toHaveBeenCalled();
    }
  );
  it("keeps a novel plan scoped to both sources and a continuation scoped only to new events", async () => {
    const ui = await workspace("long", true);
    const current = ui.current();
    current.mainSourceId = "paste:a";
    current.blocks.off = block("off", "停用的参考");
    current.tree.push({ ...node("off", "off", null, 1), enabled: false });
    ui.api.getState.mockResolvedValue({ ...current, revision: 7 });
    ui.projectId.value = "novel";
    await settleBindings();
    const book = { projectType: "long" as const, projectId: "novel" };
    for (const [label, fullTree, nodeIds] of [
      ["续纲与设定（1）", false, ["n-b"]],
      ["融梗成书方案", true, ["n-a", "n-b"]]
    ] as const) {
      await activate(bindingButton(ui.root, label));
      await settleBindings();
      expect(ui.onWorkflowPrompt).toHaveBeenLastCalledWith(
        expect.objectContaining({ role: "planning", sendImmediately: false })
      );
      expect(ui.draftScope.value).toEqual({
        book,
        revision: 7,
        nodeIds,
        fullTree
      });
      expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual(nodeIds);
      expect(ui.input.props.value).toContain(fullTree ? "成书方案" : "子节点");
      ui.draftScope.value = undefined;
    }
    expect(ui.onQuickPrompt).not.toHaveBeenCalled();
    expect(ui.api.updateState).not.toHaveBeenCalled();
  });

  it("offers unlinked events as an editable continuation, without treating style, reference or disabled nodes as progress", async () => {
    const ui = await workspace("script");
    const current = ui.current();
    current.tree = [];
    for (let i = 1; i <= 13; i++) {
      const id = `id_${i}`;
      current.blocks[id] = block(id, `事件${i}`);
      const event = node(`node_${i}`, id, null, i - 1);
      if (i <= 8)
        event.targetLinks = [
          { kind: "catalog_stage_doc", targetId: "outline", relation: "source" }
        ];
      if (i === 9)
        event.targetLinks = [
          { kind: "catalog_stage_doc", targetId: "outline", relation: "style" }
        ];
      if (i === 12) event.enabled = false;
      if (i === 13) event.relation = "reference";
      current.tree.push(event);
    }
    ui.api.getState.mockResolvedValue({ ...current, revision: 2 });
    ui.projectId.value = "continued";
    await settleBindings();
    const action = ui
      .nodes()
      .find(
        (n) => n.tag === "button" && bindingText(n).includes("续纲与设定（3）")
      );
    expect(action).toBeDefined();
    await activate(action!);
    await settleBindings();
    expect(ui.api.updateState).not.toHaveBeenCalled();
    expect(ui.onQuickPrompt).not.toHaveBeenCalled();
    expect(ui.onWorkflowPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ role: "planning", sendImmediately: false })
    );
    const { prompt } = ui.onWorkflowPrompt.mock.calls[0]![0];
    expect(ui.input.props.value).toBe(prompt);
    expect(prompt).toMatch(/事件9.*事件10.*事件11/u);
    expect(prompt).not.toMatch(/事件8|事件12|事件13|Diff|Core/u);
    const book = { projectType: "script" as const, projectId: "continued" };
    expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual([
      "node_9",
      "node_10",
      "node_11"
    ]);
    await ui.choose(ui.root, "指定重点", "全树参考");
    expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
    expect(ui.draftScope.value).toBeUndefined();
    expect(ui.input.props.value).toBe(prompt);
  });

  it("drops the former book’s explicit focus when the same workspace switches books", async () => {
    const ui = await workspace("script");
    const old = { projectType: "script" as const, projectId: "sandbox" };
    await ui.choose(ui.root, "指定重点", "01 根节点");
    expect(getBookPlotFusionFocus(old)?.focusedNodeIds).toEqual(["n-a"]);
    ui.projectId.value = "next";
    await settleBindings();
    expect(getBookPlotFusionFocus(old)).toBeUndefined();
    expect(getBookPlotFusionFocus({ ...old, projectId: "next" })).toEqual({
      view: "fusion"
    });
  });
  it("forwards collapsed-left state and the expand action through the fusion conversation", () => {
    expect(longConversationSource).toContain(':left-collapsed="leftCollapsed"');
    expect(longConversationSource).toContain(':left-collapsed="leftCollapsed"');
    expect(longConversationSource).toContain(
      "@toggle-left=\"emit('toggleLeft')\""
    );
    expect(longWorkspaceModuleSource).toContain(
      ':left-collapsed="leftCollapsed"'
    );
    expect(longWorkspaceModuleSource).toContain(
      "@toggle-left=\"emit('toggleLeft')\""
    );
  });

  it("replaces only the source shelf with the existing editor slot and restores it on close", async () => {
    const { one, all, chat, openEditor } = await workspace("long");
    const tree = one("fusion-tree");
    openEditor();
    await settleBindings();
    expect(one("fusion-editor-drawer").contains(all("test-editor")[0]!)).toBe(
      true
    );
    expect(one("fusion-conversation-panel")).toBe(chat);
    expect(one("fusion-tree")).toBe(tree);
    expect(all("fusion-source-card")).toHaveLength(0);
    await activate(bindingButton(one("fusion-middle-panel"), "剧情块素材架"));
    await settleBindings();
    expect(all("fusion-editor-drawer")).toHaveLength(0);
    expect(all("fusion-source-card")).toHaveLength(2);
  });
  it.each(["short", "script", "long"] as const)(
    "opens the mapped %s target locally without changing global selection and focuses its bound node",
    async (projectType) => {
      const {
        one,
        all,
        chat,
        selectedResourceId,
        editorTarget,
        nodes,
        onOpenTarget
      } = await workspace(projectType, true, true);
      const tree = one("fusion-tree");
      const selectedBefore = selectedResourceId.value;
      const mappedTarget = nodes().find(
        (node) => node.tag === "button" && bindingText(node).trim() === "↗ 转折"
      );
      expect(mappedTarget).toBeDefined();
      await activate(mappedTarget!);
      await settleBindings();

      expect(onOpenTarget).toHaveBeenCalledWith({
        kind: projectType === "long" ? "long_arc" : "catalog_plot_card",
        targetId: "one",
        title: "转折"
      });
      expect(editorTarget.value).toMatchObject({ targetId: "one" });
      expect(one("fusion-editor-drawer").contains(all("test-editor")[0]!)).toBe(
        true
      );
      expect(one("fusion-conversation-panel")).toBe(chat);
      expect(one("fusion-tree")).toBe(tree);
      expect(selectedResourceId.value).toBe(selectedBefore);
      expect(
        getBookPlotFusionFocus({ projectType, projectId: "sandbox" })
      ).toEqual({ view: "fusion" });
      await activate(
        one("fusion-middle-tabs").children.find((n) => n.tag === "button")!
      );
      await settleBindings();
      expect(all("fusion-editor-drawer")).toHaveLength(0);
      expect(
        getBookPlotFusionFocus({ projectType, projectId: "sandbox" })
      ).toEqual({ view: "fusion" });
    }
  );

  it("keeps an explicit draft reference when inspecting and closing a different target", async () => {
    const ui = await workspace("script", true, true);
    const book = { projectType: "script" as const, projectId: "sandbox" };
    ui.draftScope.value = {
      book,
      nodeIds: ["n-b"],
      revision: ui.current().revision,
      fullTree: false
    };
    await activate(
      ui
        .nodes()
        .find((n) => n.tag === "button" && bindingText(n).trim() === "↗ 转折")!
    );
    await settleBindings();
    expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual(["n-b"]);
    await activate(bindingButton(ui.root, "剧情块素材架"));
    await settleBindings();
    expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual(["n-b"]);
  });

  it.each(["short", "script", "long"] as const)(
    "keeps conversation, shelf and tree in order for %s, with a single restore control",
    async (projectType) => {
      const { root, one, all, chat, nodes, onExpandLeft, api } =
        await workspace(projectType);
      const children = one("fusion-workspace-body").children;
      const middle = one("fusion-middle-panel"),
        tree = one("fusion-tree");
      expect(children.indexOf(chat)).toBeLessThan(children.indexOf(middle));
      expect(children.indexOf(middle)).toBeLessThan(children.indexOf(tree));
      expect(all("fusion-source-card")).toHaveLength(2);
      expect(bindingText(one("fusion-status-bar"))).toContain("#1 · 根节点");
      expect(bindingText(root)).not.toMatch(/左右对照|添加剧情块|右侧副栏/);
      expect(
        nodes().some((n) => n.props.role === "dialog" || n.tag === "select")
      ).toBe(false);
      await activate(one("fusion-outline-card"));
      await settleBindings();
      expect(tree.contains(one("fusion-inspector-scroll"))).toBe(true);
      expect(one("fusion-conversation-panel")).toBe(chat);
      expect(one("fusion-middle-panel")).toBe(middle);
      await activate(
        nodes().find((n) => n.props["aria-label"] === "下一节点")!
      );
      expect(bindingText(one("fusion-inspector-scroll"))).toContain("子节点");
      window.dispatchEvent(
        Object.assign(new Event("keydown"), { key: "Escape" })
      );
      await settleBindings();
      expect(all("fusion-inspector-scroll")).toHaveLength(0);
      await activate(bindingButton(root, "卡片映射"));
      expect(tree.contains(one("fusion-compare-scroll"))).toBe(true);
      const buttons = nodes().filter(
        (n) => n.props["aria-label"] === "展开左侧栏"
      );
      expect(buttons).toHaveLength(1);
      await activate(buttons[0]!);
      expect(onExpandLeft).toHaveBeenCalledOnce();
      expect(api.getState).toHaveBeenCalledOnce();
    }
  );
  it.each(["short", "script", "long"] as const)(
    "references the latest %s tree until the author explicitly pins a focus, independent of previews",
    async (projectType) => {
      const ui = await workspace(projectType);
      const book = { projectType, projectId: "sandbox" };
      const toggle = ui.one("fusion-focus-toggle");
      expect(bindingText(toggle)).toContain("全树参考");
      expect(toggle.props.title).toContain("新拖入");
      expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
      await activate(ui.one("fusion-outline-card"));
      await settleBindings();
      expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
      await ui.choose(ui.root, "指定重点", "01 根节点");
      expect(ui.draftScope.value).toEqual({
        book,
        fullTree: false,
        revision: 1,
        nodeIds: ["n-a"]
      });
      expect(bindingText(toggle)).toContain("重点 1 件");
      expect(toggle.props.title).toContain("根节点");
      await activate(
        ui.nodes().find((n) => n.props["aria-label"] === "下一节点")!
      );
      await settleBindings();
      expect(bindingText(ui.one("fusion-inspector-scroll"))).toContain(
        "子节点"
      );
      expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual(["n-a"]);
      await ui.choose(ui.root, "指定重点", "全树参考");
      expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
      expect(ui.input.props.value).toBe("未发送");
      await ui.choose(ui.root, "指定重点", "01.1 子节点");
      expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual(["n-b"]);
      ui.draftScope.value = undefined;
      await settleBindings();
      expect(bindingText(toggle)).toContain("全树参考");
      expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
      expect(ui.api.updateState).not.toHaveBeenCalled();
    }
  );
  it("only offers enabled events and keeps an explicit reference pinned across drops until reset", async () => {
    const ui = await workspace();
    const current = ui.current();
    current.tree[1]!.enabled = false;
    ui.projectId.value = "pinned";
    await settleBindings();
    const book = { projectType: "long" as const, projectId: "pinned" };
    await activate(
      ui.nodes().find((n) => n.props["aria-label"] === "指定重点")!
    );
    await settleBindings();
    expect(
      ui
        .nodes()
        .filter((n) => n.props.role === "option")
        .map(bindingText)
    ).toEqual(["全树参考", "01 根节点"]);
    await activate(bindingButton(ui.body, "01 根节点"));
    await settleBindings();
    const original = ui.draftScope.value;
    expect(original?.nodeIds).toEqual(["n-a"]);
    const row = ui.one("fusion-outline-row");
    activate(ui.one("fusion-source-card"), "onDragstart");
    await activate(row, "onDrop", { currentTarget: row, clientY: 38 });
    await settleBindings();
    expect(ui.current().revision).toBe(current.revision + 1);
    expect(ui.draftScope.value).toBe(original);
    expect(getBookPlotFusionFocus(book)?.focusedNodeIds).toEqual(["n-a"]);
    await ui.choose(ui.root, "指定重点", "全树参考");
    expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
    expect(ui.input.props.value).toBe("未发送");
  });
  it("pins a card request to its node but never overwrites an existing draft reference", async () => {
    const ui = await workspace();
    await activate(ui.one("fusion-outline-card"));
    await activate(bindingButton(ui.root, "卡片映射"));
    const create = bindingButton(ui.root, "由此节点生成作品卡片");
    await activate(create);
    expect(ui.draftScope.value?.nodeIds).toEqual(["n-a"]);
    await ui.choose(ui.root, "指定重点", "01.1 子节点");
    await activate(create);
    expect(ui.draftScope.value?.nodeIds).toEqual(["n-b"]);
    expect(ui.api.updateState).not.toHaveBeenCalled();
  });
  it("enlarges the inspector text without another read and returns to the same inspector", async () => {
    const { one, all, api } = await workspace();
    const preview = vi.spyOn(api, "previewBlock");
    await activate(one("fusion-outline-card"));
    await settleBindings();
    const inspector = one("fusion-inspector-scroll");
    await activate(bindingButton(inspector, "放大阅读"));
    expect(bindingText(one("fusion-source-preview"))).toContain("只读原文");
    expect(preview).toHaveBeenCalledOnce();
    await activate(one("fusion-source-preview"), "onCancel");
    await settleBindings();
    expect(all("fusion-source-preview")).toHaveLength(0);
    expect(one("fusion-inspector-scroll")).toBe(inspector);
    expect(api.updateState).not.toHaveBeenCalled();
  });
  it("appends and focuses a reference without sending, writing or losing the unsent draft", async () => {
    const { chat, one, onQuickPrompt, api, input, focus } = await workspace();
    for (const [selector, title] of [
      ["fusion-source-card", "归途"],
      ["fusion-outline-row", "根节点"]
    ] as const) {
      activate(one(selector), "onDragstart");
      await activate(chat, "onDragoverCapture");
      expect(bindingText(one("fusion-discuss-hint"))).toContain(title);
      await activate(chat, "onDropCapture");
      await settleBindings();
      expect(input.props.value).toContain(
        `请结合参考剧情块「${title}」（第一章）：`
      );
      expect(getActiveFusionDrag()).toBeNull();
    }
    expect(input.props.value).toMatch(/^未发送/);
    expect(input.props.value).not.toContain("原文");
    expect(focus).toHaveBeenCalledTimes(2);
    expect(onQuickPrompt).toHaveBeenCalledTimes(2);
    expect(api.updateState).not.toHaveBeenCalled();
  });
  it("drops from the actual shelf without opening an inspector and locates a repeated block", async () => {
    const { one, all, api, current } = await workspace();
    async function drop(clientY: number) {
      const row = one("fusion-outline-row");
      activate(one("fusion-source-card"), "onDragstart");
      await activate(row, "onDrop", { currentTarget: row, clientY });
      await settleBindings();
    }
    await drop(19);
    expect(current().tree.at(-1)).toMatchObject({
      parentId: "n-a",
      relation: "fusion_group",
      blockId: "new"
    });
    expect(all("fusion-inspector-scroll")).toHaveLength(0);
    expect(all("is-pulsing")).toHaveLength(1);
    expect(api.prefetchReferenceBlocks).toHaveBeenCalledWith({
      blocks: [source.sourceRef]
    });
    expect(api.previewBlock).not.toHaveBeenCalled();
    await drop(3);
    await drop(5);
    expect(current().tree).toHaveLength(3);
    expect(api.updateState).toHaveBeenCalledTimes(2);
    expect(api.prefetchReferenceBlocks).toHaveBeenCalledOnce();
    await activate(bindingButton(one("fusion-source-card"), "已在树中 · 定位"));
    expect(bindingText(one("fusion-inspector-scroll"))).toContain("归途");
  });
  it("exposes the mapping target during a node drag and links it once", async () => {
    const { one, root, current } = await workspace();
    activate(one("fusion-outline-row"), "onDragstart");
    await activate(bindingButton(root, "卡片映射"), "onDragover");
    await activate(one("fusion-compare-card"), "onDrop");
    await settleBindings();
    expect(current().tree[0]?.targetLinks).toEqual([
      { kind: "long_arc", targetId: "one" }
    ]);
    await activate(bindingButton(one("fusion-compare-card"), "↗ 根节点"));
    expect(bindingText(one("fusion-inspector-scroll"))).toContain("剧情点");
  });
  it("resizes with keyboard and pointer and folds to one separator on narrow screens", async () => {
    const { one, all } = await workspace();
    const [first, second] = all("fusion-panel-resizer");
    const width = Number(first!.props["aria-valuenow"]);
    await activate(first!, "onKeydown", { key: "ArrowLeft" });
    expect(first!.props["aria-valuenow"]).toBe(width + 12);
    activate(second!, "onPointerdown", {
      button: 0,
      pointerId: 4,
      clientX: 700
    });
    await activate(second!, "onPointermove", { pointerId: 4, clientX: 713 });
    expect(second!.props["aria-valuenow"]).toBe(327);
    activate(second!, "onPointerup");
    Object.assign(window, { innerWidth: 920 });
    window.dispatchEvent(new Event("resize"));
    await settleBindings();
    expect(all("fusion-panel-resizer")).toHaveLength(1);
    expect(one("fusion-workspace-body").props.style).toMatchObject({
      gridTemplateColumns: expect.stringContaining("38px")
    });
    await activate(one("fusion-ear"));
    expect(all("fusion-panel-resizer")).toHaveLength(2);
  });
  it("fits the actual workspace after subtracting navigation and both dividers", () => {
    for (const viewport of [1024, 1120, 1280, 1440, 1920]) {
      const width = Math.round(viewport * 0.76);
      const sizes = fusionWidths(width, viewport, false);
      expect(width - 12 - sizes.shelf - sizes.tree).toBeGreaterThanOrEqual(
        viewport >= 1440 ? 440 : viewport >= 1120 ? 340 : 300
      );
      expect(sizes.shelf).toBeGreaterThan(190);
      expect(sizes.shelfMax - sizes.shelfMin).toBeGreaterThanOrEqual(12);
      expect(sizes.treeMax - sizes.treeMin).toBeGreaterThanOrEqual(12);
      const collapsed = fusionWidths(width, viewport, true);
      expect(collapsed.tree).toBeGreaterThan(sizes.tree);
      expect(collapsed.tree + 38 + 6).toBeLessThan(
        sizes.shelf + sizes.tree + 12
      );
    }
    expect(fusionWidths(1480, 1920, false)).toMatchObject({
      shelf: 290,
      tree: 390
    });
    expect(fusionWidths(1000, 1280, false)).toMatchObject({
      shelf: 264,
      tree: 340
    });
  });
  it("confirms branch removal with the descendant count before writing", async () => {
    const confirm = vi.fn(() => false);
    const originalConfirm = window.confirm;
    window.confirm = confirm;
    const { one, api } = await workspace("long");
    await activate(one("fusion-outline-card"));
    await settleBindings();
    await activate(bindingButton(one("fusion-inspector-scroll"), "移除节点"));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("1 个子节点"));
    expect(api.updateState).not.toHaveBeenCalled();
    window.confirm = originalConfirm;
  });

  it("shows only the active work's accepted prefix warning in the status bar", async () => {
    const { one } = await workspace("long");
    notifyBookPlotFusionPrefixWarning({
      book: { projectType: "long", projectId: "sandbox" },
      warning: "热前缀预算不足，部分原文已降级为按需冷读。"
    });
    await settleBindings();
    expect(bindingText(one("fusion-status-bar"))).toContain("热前缀预算不足");
    notifyBookPlotFusionPrefixWarning({
      book: { projectType: "long", projectId: "another-book" },
      warning: "不应显示"
    });
    await settleBindings();
    expect(bindingText(one("fusion-status-bar"))).not.toContain("不应显示");
  });
});
