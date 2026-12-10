// @vitest-environment deepwrite-renderer
import { defineComponent, h } from "vue";
import { describe, expect, it, vi } from "vitest";
import { activate, renderBindings } from "./bookBindings.test-support";

vi.mock("./PopupSelect.vue", () => ({
  default: defineComponent({
    props: ["options"],
    emits: ["change"],
    setup(props, { emit }) {
      return () =>
        h(
          "div",
          (props.options as { value: string; label: string }[]).map((option) =>
            h(
              "button",
              { onClick: () => emit("change", option.value) },
              option.label
            )
          )
        );
    }
  })
}));
import LongConversationControls from "./LongConversationControls.vue";
import LongConversationRoleBadge from "./LongConversationRoleBadge.vue";

describe("long conversation presets", () => {
  it("offers exactly three explicit roles and emits the chosen role", () => {
    const create = vi.fn();
    const view = renderBindings(LongConversationControls, { onCreate: create });
    const buttons = view.nodes().filter((node) => node.tag === "button");
    expect(buttons.map((node) => node.text)).toEqual([
      "规划 / 大纲",
      "正文写作",
      "审稿 / 质检"
    ]);
    activate(buttons[1]!);
    expect(create).toHaveBeenCalledWith("drafting");
    view.app.unmount();
  });
  it("renders the explicit role badge", () => {
    const view = renderBindings(LongConversationRoleBadge, { role: "review" });
    expect(view.nodes().some((node) => node.text === "审稿 / 质检")).toBe(true);
    view.app.unmount();
  });
});
