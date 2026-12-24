// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";

import { plotFusionSourceId } from "@maomaoxiezuo/contracts/renderer";
import PlotFusionOutlineRail from "./PlotFusionOutlineRail.vue";
import PlotFusionNodeInspector from "./PlotFusionNodeInspector.vue";
import PlotFusionCardComparePane from "./PlotFusionCardComparePane.vue";
import { startFusionDrag, getActiveFusionDrag } from "./plotFusionDrag";
// @ts-expect-error Loaded as source text by the Vitest-only virtual module.
import layout from "virtual:deepwrite-renderer-styles";
import {
  activate,
  bindingButton,
  bindingText,
  useBindingInteractions
} from "../../components/bookBindings.test-support";

import { state, block } from "./fusion.test-support";

afterEach(() => vi.unstubAllGlobals());

describe("Fusion outline in the desktop shell", () => {
  it("spans the content columns instead of auto-placing in the zero-width navigation column", () => {
    // The Vue test host has no layout engine; guard the actual grid placement too.
    expect(layout).toMatch(
      /\.workspace-surface-content\s*>\s*\.book-plot-fusion-workspace\s*\{[^}]*grid-column:\s*2\s*\/\s*-1;/
    );
  });
});

describe("PlotFusionOutlineRail", () => {
  const render = useBindingInteractions();
  it("renders nested nodes, linked cards and emits selection", async () => {
    const select = vi.fn();
    const view = render(PlotFusionOutlineRail, {
      state,
      selectedNodeId: null,
      targets: [
        { kind: "catalog_plot_card", targetId: "plot-1", title: "第一张卡" }
      ],
      legacyMigratingSessionId: null,
      legacySessions: [],
      onSelect: select,
      onMove: vi.fn(),
      onOpenTarget: vi.fn(),
      onMigrateLegacy: vi.fn()
    });
    expect(
      view.nodes().some((node) => bindingText(node).includes("根节点"))
    ).toBe(true);
    expect(
      view.nodes().some((node) => bindingText(node).includes("子节点"))
    ).toBe(true);
    const rootButton = view
      .nodes()
      .find(
        (node) => node.tag === "button" && bindingText(node).includes("根节点")
      );
    expect(rootButton).toBeDefined();
    expect(bindingText(view.root)).toContain("01.1");
    expect(bindingText(view.root)).not.toMatch(/原文|启用/);
    await activate(rootButton!);
    expect(select).toHaveBeenCalledWith("n-a");
  });

  it("labels each node with its main/supporting source book and chapter", () => {
    const view = render(PlotFusionOutlineRail, {
      state: {
        ...state,
        mainSourceId: plotFusionSourceId(state.blocks.a!.sourceRef)
      },
      selectedNodeId: null,
      targets: [],
      legacyMigratingSessionId: null,
      legacySessions: [],
      onSelect: vi.fn(),
      onMove: vi.fn(),
      onOpenTarget: vi.fn(),
      onMigrateLegacy: vi.fn()
    });
    expect(bindingText(view.root)).toContain("主书 · 根节点 · 第一章");
    expect(bindingText(view.root)).toContain("配书 · 子节点 · 第一章");
  });

  it("offers legacy session migration from an empty outline", async () => {
    const migrate = vi.fn();
    const emptyState = { ...state, blocks: {}, tree: [] };
    const view = render(PlotFusionOutlineRail, {
      state: emptyState,
      selectedNodeId: null,
      legacyMigratingSessionId: null,
      targets: [],
      legacySessions: [
        {
          sessionId: "legacy-1",
          title: "旧融梗会话",
          createdAt: "2026-12-22T00:00:00.000Z",
          updatedAt: "2026-12-22T00:00:00.000Z",
          turnCount: 3,
          blockCount: 2,
          cacheRetention: "long"
        }
      ],
      onMigrateLegacy: migrate
    });
    const expandButton = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" &&
          bindingText(node).includes("导入历史融梗会话")
      );
    expect(expandButton).toBeDefined();
    await activate(expandButton!);
    const button = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" && bindingText(node).includes("旧融梗会话")
      );
    expect(button).toBeDefined();
    await activate(button!);
    expect(migrate).toHaveBeenCalledWith("legacy-1");
  });
});

describe("drop targets and node details", () => {
  const render = useBindingInteractions();
  const props = {
    state,
    selectedNodeId: null,
    targets: [],
    legacySessions: [],
    legacyMigratingSessionId: null
  };
  const target = { kind: "long_arc" as const, targetId: "arc", title: "远行" };
  const payload = { kind: "source_block" as const, block: block("c", "抵达") };
  it.each([
    [2, "before"],
    [20, "child"],
    [38, "after"]
  ] as const)("previews and inserts at %s", async (clientY, placement) => {
    const onInsertBlock = vi.fn();
    const view = render(PlotFusionOutlineRail, { ...props, onInsertBlock });
    const row = view.nodes().find((n) => n.tag === "li")!;
    const event = { clientY, currentTarget: row };
    startFusionDrag({} as DragEvent, payload);
    await activate(row, "onDragover", event);
    expect(row.props["data-placement"]).toBe(placement);
    await activate(row, "onDragleave", event);
    expect(row.props["data-placement"]).toBeUndefined();
    await activate(row, "onDragover", event);
    await activate(row, "onDrop", event);
    expect(onInsertBlock).toHaveBeenCalledExactlyOnceWith(payload.block, {
      placement,
      parentId: placement === "child" ? "n-a" : null,
      anchorId: placement === "child" ? undefined : "n-a"
    });
    expect(getActiveFusionDrag()).toBeNull();
    expect(row.props["data-placement"]).toBeUndefined();
  });
  it("moves a tree node to the root tail and clears cancelled drags", async () => {
    const onMove = vi.fn();
    const view = render(PlotFusionOutlineRail, { ...props, onMove });
    const rows = view.nodes().filter((n) => n.tag === "li");
    const source = rows[1]!,
      tail = rows.at(-1)!;
    activate(source, "onDragstart");
    await activate(tail, "onDragover");
    expect(tail.props.class).toContain("is-over");
    await activate(source, "onDragend");
    expect(tail.props.class).not.toContain("is-over");
    activate(source, "onDragstart");
    await activate(tail, "onDrop");
    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      "n-b",
      null,
      undefined,
      "root_end"
    );
  });
  it("allows the entire empty state to accept the first drop", async () => {
    const onInsertBlock = vi.fn();
    const view = render(PlotFusionOutlineRail, {
      ...props,
      state: { ...state, tree: [], blocks: {} },
      onInsertBlock
    });
    startFusionDrag({} as DragEvent, payload);
    await activate(
      view.nodes().find((n) => n.props.class === "fusion-empty-state")!,
      "onDrop"
    );
    expect(onInsertBlock).toHaveBeenCalledWith(
      payload.block,
      expect.objectContaining({ placement: "root_end" })
    );
  });
  it("prefers notes and renders only exceptions", () => {
    const view = render(PlotFusionOutlineRail, {
      ...props,
      state: {
        ...state,
        tree: [
          {
            ...state.tree[0],
            instruction: "倒叙",
            enabled: false,
            rawTextOverride: "force_off",
            styleAnchor: true
          }
        ]
      }
    });
    const text = bindingText(view.root);
    expect(text).toContain("✎ 倒叙");
    expect(text).not.toContain("摘要");
    for (const label of ["文风基准", "已停用", "仅梗概"])
      expect(text).toContain(label);
  });
  it("labels targets and appends a shortcut without discarding the author's note", async () => {
    vi.stubGlobal("Document", EventTarget);
    const onPatch = vi.fn();
    const view = render(PlotFusionNodeInspector, {
      node: { ...state.tree[0], instruction: "原注" },
      block: state.blocks.a,
      previous: false,
      next: true,
      targets: [target],
      onPatch
    });
    expect(bindingText(view.root)).toContain("剧情点");
    expect(bindingText(view.root)).not.toContain("long_arc");
    await activate(bindingButton(view.root, "改主角立场"));
    expect(onPatch).toHaveBeenCalledWith({ instruction: "原注；改主角立场" });
  });
  it("shows cards even without selection; links via drop, opens a linked node via its chip", async () => {
    const onLink = vi.fn(),
      onSelect = vi.fn();
    const view = render(PlotFusionCardComparePane, {
      state: { ...state, tree: [{ ...state.tree[0], targetLinks: [target] }] },
      node: null,
      targets: [target],
      onLink,
      onSelect
    });
    startFusionDrag({} as DragEvent, payload);
    await activate(
      view.nodes().find((n) => n.tag === "article")!,
      "onDrop"
    );
    expect(onLink).toHaveBeenCalledWith(payload, target);
    await activate(bindingButton(view.root, "↗ 根节点"));
    expect(onSelect).toHaveBeenCalledWith("n-a");
  });
});
