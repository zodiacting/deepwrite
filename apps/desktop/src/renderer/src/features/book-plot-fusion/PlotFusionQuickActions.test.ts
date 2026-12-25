// @vitest-environment deepwrite-renderer
import { expect, it, vi } from "vitest";
import {
  activate,
  bindingButton,
  bindingText,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import { state } from "./fusion.test-support";
import PlotFusionQuickActions from "./PlotFusionQuickActions.vue";

const renderBindings = useBindingInteractions();

it("keeps contextual actions visible but disabled before a source node exists", () => {
  const view = renderBindings(PlotFusionQuickActions, {
    projectType: "short",
    state: { ...state, blocks: {}, tree: [] }
  });
  expect(bindingText(view.root)).not.toContain("融梗成书方案");
  const buttons = view.nodes().filter((node) => node.tagName === "BUTTON");
  expect(buttons.filter((node) => node.props.role !== "combobox")).toHaveLength(
    1
  );
  expect(buttons.every((node) => node.props.disabled)).toBe(true);
  expect(
    buttons.find((button) => button.props.role !== "combobox")!.props.title
  ).toContain("先拖入或添加剧情块");
});

it("dispatches the selected native creation action for a non-empty fusion tree", async () => {
  vi.stubGlobal("Document", EventTarget);
  const onPrompt = vi.fn();
  const view = renderBindings(PlotFusionQuickActions, {
    projectType: "script",
    state,
    onPrompt
  });
  const buttons = view.nodes().filter((node) => node.tagName === "BUTTON");
  const actions = buttons.filter((button) => button.props.role !== "combobox");
  expect(actions).toHaveLength(1);
  expect(bindingText(view.root)).not.toContain("融梗成书方案");
  expect(
    buttons.some((button) => button.props["aria-label"] === "创作指令")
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
  await view.choose(view.root, "创作指令", "提取人物卡");
  expect(onPrompt.mock.calls[1]?.[0]).toMatchObject({
    role: "planning",
    fullTree: false
  });
  expect(onPrompt.mock.calls[1]?.[0].prompt).toContain("人物");
  await view.choose(view.root, "创作指令", "按文风试写正文");
  expect(onPrompt.mock.calls[2]?.[0]).toMatchObject({
    role: "drafting",
    fullTree: false
  });
  await view.choose(view.root, "创作指令", "卖点与开篇体检");
  expect(onPrompt.mock.calls[3]?.[0]).toMatchObject({
    role: "review",
    fullTree: true
  });
});

it.each(["empty", "disabled"])(
  "does not start a novel plan for an %s tree",
  async (kind) => {
    const onPrompt = vi.fn();
    const view = renderBindings(PlotFusionQuickActions, {
      projectType: "long",
      state: {
        ...state,
        tree:
          kind === "empty"
            ? []
            : state.tree.map((node) => ({ ...node, enabled: false }))
      },
      onPrompt
    });
    const plan = bindingButton(view.root, "融梗成书方案");
    expect(plan.props.disabled).toBe(true);
    expect(plan.props.title).toContain("至少启用一个");
    await activate(plan);
    expect(onPrompt).not.toHaveBeenCalled();
  }
);

it("offers a novel plan and a direct outline without requiring a plan first", async () => {
  vi.stubGlobal("Document", EventTarget);
  const onPrompt = vi.fn();
  const view = renderBindings(PlotFusionQuickActions, {
    projectType: "long",
    state: { ...state, mainSourceId: null },
    onPrompt
  });
  const primary = view
    .nodes()
    .filter((node) => String(node.props.class).includes("is-primary-action"));
  expect(primary.map((node) => bindingText(node).trim())).toEqual([
    "融梗成书方案",
    "生成大纲与设定"
  ]);
  await activate(primary[1]!);
  expect(onPrompt.mock.calls[0]?.[0]).toMatchObject({
    role: "planning",
    fullTree: true,
    prompt: expect.stringMatching(/剧情卡.*人物与设定.*成书方案.*草稿/u)
  });
  await activate(primary[0]!);
  expect(onPrompt.mock.calls[1]?.[0]).toMatchObject({
    role: "planning",
    fullTree: true,
    prompt: expect.stringMatching(
      /成书方案.*主角.*改写备注.*主书.*结局.*不修改作品/u
    )
  });
  expect(onPrompt.mock.calls[1]?.[0].prompt).not.toContain("原文");
  await view.choose(view.root, "创作指令", "因果与爽点审计");
  expect(onPrompt.mock.calls[2]?.[0]).toMatchObject({
    role: "review",
    fullTree: true
  });
});

it("keeps manual continuation available without inferring progress from an unlinked tree", async () => {
  vi.stubGlobal("Document", EventTarget);
  const onPrompt = vi.fn();
  const view = renderBindings(PlotFusionQuickActions, {
    projectType: "long",
    state,
    onPrompt
  });
  for (const label of ["融梗成书方案", "生成大纲与设定", "续纲与设定"])
    await view.choose(view.root, "创作指令", label);
  expect(onPrompt.mock.calls.map(([action]) => action.key)).toEqual([
    "quickBookPlan",
    "quickOutline",
    "quickContinue"
  ]);
  expect(onPrompt.mock.calls[2]![0]).toMatchObject({
    role: "planning",
    fullTree: true,
    prompt: expect.stringMatching(/衔接位置.*确认.*不修改旧稿/u)
  });
});

it("retains full outline in the menu when the shortcut focuses new events", async () => {
  vi.stubGlobal("Document", EventTarget);
  const onPrompt = vi.fn();
  const linked = structuredClone(state);
  linked.tree[0]!.targetLinks = [{ kind: "long_outline", targetId: "book" }];
  const view = renderBindings(PlotFusionQuickActions, {
    projectType: "long",
    state: linked,
    onPrompt
  });
  expect(bindingText(view.root)).toContain("续纲与设定（1）");
  expect(bindingText(view.root)).not.toContain("生成大纲与设定");
  await view.choose(view.root, "创作指令", "生成大纲与设定");
  await view.choose(view.root, "创作指令", "续纲与设定（1）");
  expect(onPrompt.mock.calls[0]![0]).toMatchObject({
    fullTree: true,
    key: "quickOutline"
  });
  expect(onPrompt.mock.calls[1]![0]).toMatchObject({
    fullTree: false,
    focusedNodeIds: ["n-b"]
  });
});
