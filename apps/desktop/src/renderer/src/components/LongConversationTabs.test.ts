// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import LongConversationTabs from "./LongConversationTabs.vue";

const clean: Array<() => void> = [];
function textOf(node: BindingNode): string {
  return node.text + node.children.map(textOf).join("");
}
afterEach(() => {
  clean.splice(0).forEach((fn) => fn());
});

it("shows one selected work mode and emits the requested role", async () => {
  const emit = vi.fn();
  const view = renderBindings(LongConversationTabs, {
    role: "planning",
    disabled: false,
    compact: true,
    onSelect: emit
  });
  clean.push(() => view.app.unmount());
  await nextTick();
  const buttons = view.nodes().filter((node) => node.tagName === "BUTTON");
  expect(
    view
      .nodes()
      .map((node) => JSON.stringify(node.props.class))
      .join(" ")
  ).toContain("is-compact");
  expect(view.nodes().some((node) => node.text === "创作记录")).toBe(true);
  expect(buttons).toHaveLength(2);
  expect(buttons.map((button) => button.props["aria-pressed"])).toEqual([
    true,
    false
  ]);
  expect(buttons.map((button) => textOf(button)).join(" ")).toContain(
    "大纲 · 人设 · 章卡"
  );
  await activate(buttons[1]!);
  expect(emit).toHaveBeenCalledWith("drafting");
});

it("keeps both work areas switchable while a response is active", async () => {
  const emit = vi.fn();
  const view = renderBindings(LongConversationTabs, {
    role: "drafting",
    onSelect: emit
  });
  clean.push(() => view.app.unmount());
  await nextTick();
  const buttons = view.nodes().filter((node) => node.tagName === "BUTTON");
  expect(buttons.every((button) => !button.props.disabled)).toBe(true);
  await activate(buttons[0]!);
  expect(emit).toHaveBeenCalledWith("planning");
});
