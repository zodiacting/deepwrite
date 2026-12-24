// @vitest-environment deepwrite-renderer
import { expect, it, vi } from "vitest";
import type {
  BookPlotFusionNode,
  BookPlotFusionState,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import {
  activate,
  bindingText,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import PlotFusionQuickActions from "./PlotFusionQuickActions.vue";

const renderBindings = useBindingInteractions();

function block(): PlotFusionBlock {
  return {
    blockId: "source-1",
    sourceRef: {
      kind: "paste",
      pasteId: "source-1",
      title: "原始事件",
      chapterLabel: "第一章",
      text: "作者提供的参考事件。"
    },
    title: "原始事件",
    summary: "人物因选择而承担后果。",
    charCount: 12,
    estimatedTokens: 4,
    meta: { characters: [], tags: [] }
  };
}

function state(tree: BookPlotFusionNode[] = []): BookPlotFusionState {
  return {
    version: 1,
    revision: 1,
    includeRawText: true,
    blockedNames: [],
    mainSourceOverrides: [],
    cacheRetention: "long",
    blocks: tree.length ? { "source-1": block() } : {},
    tree,
    legacyDrafts: [],
    activeLegacyDraftId: null,
    updatedAt: "2026-12-22T00:00:00.000Z"
  };
}

it("keeps contextual actions visible but disabled before a source node exists", () => {
  const view = renderBindings(PlotFusionQuickActions, { state: state() });
  const buttons = view.nodes().filter((node) => node.tagName === "BUTTON");
  expect(buttons.filter((node) => node.props.role !== "combobox")).toHaveLength(
    6
  );
  expect(buttons.every((node) => node.props.disabled)).toBe(true);
  expect(bindingText(view.root)).toContain("先拖入或添加剧情块");
});

it("dispatches the selected native creation action for a non-empty fusion tree", async () => {
  const fusionState = state([
    {
      nodeId: "node-1",
      blockId: "source-1",
      parentId: null,
      order: 0,
      relation: "sequence",
      enabled: true,
      rawTextOverride: "inherit",
      styleAnchor: false,
      instruction: "",
      targetLinks: []
    }
  ]);
  vi.stubGlobal("Document", EventTarget);
  const onPrompt = vi.fn();
  const view = renderBindings(PlotFusionQuickActions, {
    state: fusionState,
    onPrompt
  });
  const buttons = view.nodes().filter((node) => node.tagName === "BUTTON");
  const actions = buttons.filter((button) => button.props.role !== "combobox");
  expect(actions).toHaveLength(6);
  expect(
    buttons.some((button) => button.props["aria-label"] === "更多动作")
  ).toBe(true);
  const outline = buttons.find((node) =>
    bindingText(node).includes("生成大纲与剧情卡")
  );
  expect(outline).toBeDefined();
  await activate(outline!);
  expect(onPrompt).toHaveBeenCalledOnce();
  expect(onPrompt.mock.calls[0]?.[0]).toMatchObject({
    role: "planning",
    fullTree: true
  });
  expect(onPrompt.mock.calls[0]?.[0].prompt).toContain("大纲");
  await view.choose(view.root, "更多动作", "提取人物卡");
  expect(onPrompt.mock.calls[1]?.[0]).toMatchObject({
    role: "planning",
    fullTree: false
  });
  expect(onPrompt.mock.calls[1]?.[0].prompt).toContain("人物");
  const draft = buttons.find((node) =>
    bindingText(node).includes("按文风试写正文")
  );
  expect(draft).toBeDefined();
  await activate(draft!);
  expect(onPrompt.mock.calls[2]?.[0]).toMatchObject({
    role: "drafting",
    fullTree: false
  });
  const audit = buttons.find((node) =>
    bindingText(node).includes("卖点与开篇体检")
  );
  expect(audit).toBeDefined();
  await activate(audit!);
  expect(onPrompt.mock.calls[3]?.[0]).toMatchObject({
    role: "review",
    fullTree: true
  });
});
