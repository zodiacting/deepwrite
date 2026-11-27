// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import BookCloudSkillBindings from "./BookCloudSkillBindings.vue";
import BookLibraryBindings from "./BookLibraryBindings.vue";
import { activate, renderBindings } from "./bookBindings.test-support";

vi.mock("./PopupSelect.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: ["options", "selectedValues", "disabled"],
      emits: ["update:selectedValues"],
      setup(props, { emit }) {
        return () =>
          h("button", {
            class: "test-select",
            options: props.options,
            selected: props.selectedValues,
            disabled: props.disabled,
            onClick: () => emit("update:selectedValues", ["cloud:story"])
          });
      }
    })
  };
});
vi.mock("../ui-feedback", () => ({ uiMessage: { warning: vi.fn() } }));
const cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
async function settle() {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
    await nextTick();
  }
}
function api() {
  const syncCatalog = vi
    .fn()
    .mockResolvedValue({
      items: [{ skillId: "story", name: "Cloud Story", summary: "Metadata" }]
    });
  const loadRuntimeSkills = vi.fn();
  vi.stubGlobal("window", {
    maomaoxiezuo: { maomaoCloudSkills: { syncCatalog, loadRuntimeSkills } }
  });
  return { syncCatalog, loadRuntimeSkills };
}
describe("book creation and template cloud skill bindings", () => {
  it("retains unavailable cloud references per purpose and emits cloud IDs without loading instructions", async () => {
    const { loadRuntimeSkills } = api();
    const update = vi.fn();
    const view = renderBindings(BookCloudSkillBindings, {
      modelValue: { general: ["cloud:gone"], plot: [], style: [], other: [] },
      "onUpdate:modelValue": update
    });
    cleanup.push(() => view.app.unmount());
    await settle();
    const first = view
      .nodes()
      .find(({ props }) => props.class === "test-select")!;
    expect(first.props.options).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: "cloud:story" }),
        expect.objectContaining({ value: "cloud:gone" })
      ])
    );
    expect(first.props.selected).toEqual(["cloud:gone"]);
    activate(first);
    await settle();
    expect(update).toHaveBeenCalledWith({
      general: ["cloud:story"],
      plot: [],
      style: [],
      other: []
    });
    expect(loadRuntimeSkills).not.toHaveBeenCalled();
  });
  it.each(["short", "script", "long"] as const)(
    "keeps creation/template binding state cloud-only for %s",
    async (workspaceType) => {
      const { loadRuntimeSkills } = api();
      const change = vi.fn();
      const view = renderBindings(BookLibraryBindings, {
        workspaceType,
        materials: [],
        materialGroups: [],
        skills: [{ id: "local", title: "Forbidden local choice" }],
        skillGroups: [],
        initialSkills: {
          general: [],
          plot: [],
          style: ["cloud:bound"],
          other: []
        },
        onChange: change
      });
      cleanup.push(() => view.app.unmount());
      await settle();
      expect(change).toHaveBeenLastCalledWith(
        expect.objectContaining({
          linkedSkillIdsByKind: {
            general: [],
            plot: [],
            style: ["cloud:bound"],
            other: []
          }
        })
      );
      const options = view
        .nodes()
        .filter(({ props }) => props.class === "test-select")
        .flatMap(({ props }) => props.options as { value: string }[]);
      expect(options.some(({ value }) => value === "local")).toBe(false);
      expect(options.some(({ value }) => value === "cloud:story")).toBe(true);
      expect(loadRuntimeSkills).not.toHaveBeenCalled();
    }
  );
});
