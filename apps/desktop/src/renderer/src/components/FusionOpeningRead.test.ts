// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { LineupStory } from "../utils/fusionLineupReview";
import { activate, renderBindings } from "./bookBindings.test-support";
import FusionOpeningRead from "./FusionOpeningRead.vue";

const cleanup: Array<() => void> = [];
afterEach(() => cleanup.splice(0).forEach((unmount) => unmount()));

const story: LineupStory = {
  title: "西厢钥匙",
  synopsis: "两次出现钥匙，但是否相关留给作者判断。",
  hook: "钥匙落在门边。",
  next: "读者还等着她做什么？",
  units: [
    {
      n: 1,
      setup: "父亲要卖掉铺子。",
      scene: "她把西厢钥匙交给账房。",
      payoff: "账房替她留住了铺子。"
    },
    {
      n: 3,
      setup: "街口下起雨。",
      scene: "另一个人捡到一把钥匙。",
      payoff: "他把钥匙交给巡夜人。"
    },
    {
      n: 8,
      setup: "年关将近。",
      scene: "她拿出西厢钥匙，准备开门。",
      payoff: "孩子们在屋里收到压岁钱。"
    }
  ]
};

function mount(disabled = false, revised = true) {
  const onEdit = vi.fn();
  const view = renderBindings(FusionOpeningRead, {
    story,
    disabled,
    revised,
    onEdit
  });
  cleanup.push(() => view.app.unmount());
  return { ...view, onEdit };
}

it("reads plan arcs in order without adding an inferred relation", async () => {
  const ui = mount();
  const nodes = ui.nodes();
  expect(nodes.some((node) => "data-read-arc" in node.props)).toBe(false);

  const details = nodes.find((node) => node.tag === "details")!;
  await activate(details, "onToggle", { target: { open: true } });
  await nextTick();

  const arcs = ui.nodes().filter((node) => "data-read-arc" in node.props);
  expect(arcs.map((node) => node.props["data-read-arc"])).toEqual([1, 3, 8]);
  const text = ui
    .nodes()
    .map((node) => node.text)
    .join(" ");
  expect(text).toContain("另一个人捡到一把钥匙。");
  expect(text).toContain("她拿出西厢钥匙，准备开门。");
  expect(text).toContain("从这里接回原来的剧情");

  const buttons = ui.nodes().filter((node) => node.tag === "button");
  await activate(buttons[1]!);
  expect(ui.onEdit).toHaveBeenCalledWith(3);
});

it("keeps edit controls disabled while the caller is busy", async () => {
  const ui = mount(true, false);
  const details = ui.nodes().find((node) => node.tag === "details")!;
  await activate(details, "onToggle", { target: { open: true } });
  await nextTick();

  const buttons = ui.nodes().filter((node) => node.tag === "button");
  expect(buttons).toHaveLength(3);
  expect(buttons.every((button) => button.props.disabled === true)).toBe(true);
  expect(
    ui
      .nodes()
      .map((node) => node.text)
      .join(" ")
  ).not.toContain("从这里接回原来的剧情");
});
