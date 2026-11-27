// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import BookBindingsPicker from "./BookBindingsPicker.vue";
import { activate, renderBindings } from "./bookBindings.test-support";

describe("BookBindingsPicker", () => {
  it("renders full hover names, missing references and checked state without selecting by default", async () => {
    const toggle = vi.fn();
    const view = renderBindings(BookBindingsPicker, {
      items: [
        {
          id: "cloud:long",
          title: "A very long complete cloud skill name",
          meta: "Summary"
        },
        { id: "cloud:gone", title: "cloud:gone", missing: true }
      ],
      selected: new Set(["cloud:gone"]),
      emptyText: "None",
      onToggle: toggle
    });
    const labels = view.nodes().filter(({ tag }) => tag === "label");
    expect(labels[0]?.props.title).toBe(
      "A very long complete cloud skill name"
    );
    const checkboxes = view.nodes().filter(({ tag }) => tag === "input");
    expect(checkboxes.map(({ props }) => props.checked)).toEqual([false, true]);
    expect(toggle).not.toHaveBeenCalled();
    activate(checkboxes[0]!, "onChange");
    await nextTick();
    expect(toggle).toHaveBeenCalledWith("cloud:long");
    view.app.unmount();
  });
  it("disables selection while loading and renders an empty state", () => {
    const view = renderBindings(BookBindingsPicker, {
      items: [{ id: "a", title: "Name" }],
      selected: new Set(),
      loading: true,
      emptyText: "Loading"
    });
    expect(
      view.nodes().find(({ tag }) => tag === "input")?.props.disabled
    ).toBe(true);
    view.app.unmount();
    const empty = renderBindings(BookBindingsPicker, {
      items: [],
      selected: new Set(),
      emptyText: "No matching skills"
    });
    expect(
      empty.nodes().some(({ text }) => text === "No matching skills")
    ).toBe(true);
    empty.app.unmount();
  });
});
