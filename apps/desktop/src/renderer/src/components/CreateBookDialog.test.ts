// @vitest-environment deepwrite-renderer
import selectionSource from "../composables/useBookLibrarySelection.ts?raw";
import dialogSource from "./CreateBookDialog.vue?raw";
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import { BindingNode, renderBindings } from "./bookBindings.test-support";
import CreateBookDialog from "./CreateBookDialog.vue";
const source = selectionSource + dialogSource;

afterEach(() => vi.unstubAllGlobals());

describe("CreateBookDialog shared libraries", () => {
  it("offers one material and skill pool to short, script, and long books", () => {
    expect(source).toContain(
      "props.materials.filter((library) => !library.isUnbound)"
    );
    expect(source).toContain(
      "props.skills.filter((library) => !library.isUnbound)"
    );
    expect(source).not.toContain(
      "material.materialType === workspaceType.value"
    );
    expect(source).not.toContain("skill.skillType === workspaceType.value");
    expect(source).toContain("linkedMaterialIdsByKind");
    expect(source).toContain("linkedSkillIdsByKind");
  });

  it("shows the preset and configured dual-model summary on its first open", async () => {
    vi.stubGlobal(
      "window",
      Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
    );
    vi.stubGlobal("document", new EventTarget());
    for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
      vi.stubGlobal(name, BindingNode);
    updateDualModelWorkflowPreferences({
      ...DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
      planning: { modelId: "planner-id", thinkingLevel: "high" },
      drafting: { modelId: "writer-id", thinkingLevel: "off", temperature: 0.7 }
    });
    setActivePinia(createPinia());
    const view = renderBindings(CreateBookDialog, { open: true });
    const state = (view.vm.$ as unknown as { setupState: Record<string, any> })
      .setupState;
    await vi.waitFor(() => {
      expect(state.webnovelText).not.toBeNull();
    });
    await nextTick();
    const preset = view
      .nodes()
      .find((node) => node.props.class === "webnovel-preset");
    expect(preset).toBeDefined();
    expect(
      view
        .nodes()
        .some((node) =>
          node.text.includes("当前双模型：规划 planner-id / 正文 writer-id")
        )
    ).toBe(true);
    await nextTick();
    view.app.unmount();
  });
});
