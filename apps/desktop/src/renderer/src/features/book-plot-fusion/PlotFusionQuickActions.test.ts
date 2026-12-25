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
    6
  );
  expect(buttons.every((node) => node.props.disabled)).toBe(true);
  expect(bindingText(view.root)).toContain("先拖入或添加剧情块");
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
  expect(actions).toHaveLength(6);
  expect(bindingText(view.root)).not.toContain("融梗成书方案");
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
    expect(bindingText(view.root)).toContain("至少启用一个");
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
  await view.choose(view.root, "更多动作", "因果与爽点审计");
  expect(onPrompt.mock.calls[2]?.[0]).toMatchObject({
    role: "review",
    fullTree: true
  });
});
