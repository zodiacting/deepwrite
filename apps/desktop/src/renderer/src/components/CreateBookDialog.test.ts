// @vitest-environment deepwrite-renderer
import selectionSource from "../composables/useBookLibrarySelection.ts?raw";
import dialogSource from "./CreateBookDialog.vue?raw";
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useSettingsStore } from "../stores/settingsStore";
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
    vi.stubGlobal("Document", class {});
    vi.stubGlobal("ShadowRoot", class {});
    for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
      vi.stubGlobal(name, BindingNode);
    updateDualModelWorkflowPreferences({
      ...DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
      planning: { modelId: "planner-id", thinkingLevel: "high" },
      drafting: { modelId: "writer-id", thinkingLevel: "off", temperature: 0.7 }
    });
    setActivePinia(createPinia());
    useSettingsStore().modelSettings = {
      models: [
        {
          id: "planner-id",
          label: "Planner",
          name: "Planner",
          provider: "openai",
          model: "planner",
          managedBy: "maomao-writing",
          thinkingLevelOptions: ["off", "high"],
          defaultThinkingLevel: "high",
          temperatureOptions: [],
          capabilities: { reasoning: true }
        },
        {
          id: "writer-id",
          label: "Writer",
          name: "Writer",
          provider: "openai",
          model: "writer",
          managedBy: "maomao-writing",
          thinkingLevelOptions: ["off", "high"],
          defaultThinkingLevel: "high",
          temperatureOptions: [0.7, 0.9],
          capabilities: { reasoning: true }
        }
      ]
    } as never;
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
        .filter((node) => node.tagName === "BUTTON")
        .map((node) => node.text)
        .join(" ")
    ).toContain("定核心卖点与黄金三章");
    expect(view.nodes().some((node) => node.tagName === "TEXTAREA")).toBe(true);
    expect(
      view.nodes().some((node) => node.text.includes("规划 / 审稿模型"))
    ).toBe(true);
    expect(
      view.nodes().some((node) => node.text.includes("正文 / 润色模型"))
    ).toBe(true);
    const emit = vi.spyOn(view.vm.$, "emit");
    state.title = "新书";
    state.planning = { modelId: "planner-id", thinkingLevel: "high" };
    state.drafting = {
      modelId: "writer-id",
      thinkingLevel: "off",
      temperature: 0.9
    };
    state.initialPrompt = "  开场提示  ";
    state.submit();
    const submit = emit.mock.calls.find(
      ([event]) => event === "submit"
    )?.[1] as { webnovelSetup?: Record<string, unknown> };
    expect(submit.webnovelSetup).toEqual(
      expect.objectContaining({
        afterCreateAction: "start-chat",
        initialPrompt: "开场提示",
        dualModelPreferences: expect.objectContaining({
          planning: expect.objectContaining({ modelId: "planner-id" }),
          drafting: expect.objectContaining({ modelId: "writer-id" })
        })
      })
    );

    state.afterCreateAction = "open-hub";
    state.submit();
    const hubSubmit = emit.mock.calls
      .filter(([event]) => event === "submit")
      .at(-1)?.[1] as { webnovelSetup?: Record<string, unknown> };
    expect(hubSubmit.webnovelSetup?.afterCreateAction).toBe("open-hub");

    state.workspaceType = "script";
    await nextTick();
    expect(
      view.nodes().some((node) => node.props.class === "webnovel-preset")
    ).toBe(false);
    state.submit();
    const scriptSubmit = emit.mock.calls
      .filter(([event]) => event === "submit")
      .at(-1)?.[1] as { webnovelSetup?: unknown };
    expect(scriptSubmit.webnovelSetup).toBeUndefined();
    await nextTick();
    view.app.unmount();
  });
});
