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
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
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

  it("keeps the automatic setup compact and opens dual-model editing inline", async () => {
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
    const state = (
      view.vm.$ as unknown as { setupState: Record<string, unknown> }
    ).setupState as {
      webnovelText: unknown;
      title: string;
      planning: unknown;
      drafting: unknown;
      submit(): void;
      workspaceType: string;
      genre: string;
      genreSuiteId: string;
      trackPresetId: string;
      narrativeMode: string;
    };
    await vi.waitFor(() => {
      expect(state.webnovelText).not.toBeNull();
    });
    await nextTick();
    const preset = view
      .nodes()
      .find((node) => node.props.class === "webnovel-preset");
    expect(preset).toBeDefined();
    const renderedText = view
      .nodes()
      .map((node) => node.text)
      .join(" ");
    expect(renderedText).toContain("自动启用内置「世情」");
    expect(renderedText).toContain("写完自动追读审稿润色");
    expect(renderedText).toContain("规划 Planner / 正文 Writer");
    expect(
      view.nodes().find((node) => node.tagName === "DETAILS")?.props.open
    ).toBeUndefined();
    expect(view.nodes().some((node) => node.tagName === "TEXTAREA")).toBe(
      false
    );
    const adjustButton = view
      .nodes()
      .find((node) => node.text === "调整双模型");
    expect(adjustButton?.props["aria-expanded"]).toBe(false);
    activate(adjustButton!);
    await nextTick();
    expect(adjustButton?.props["aria-expanded"]).toBe(true);
    const expandedText = view
      .nodes()
      .map((node) => node.text)
      .join(" ");
    expect(expandedText).toContain("规划 / 审稿模型");
    expect(expandedText).toContain("正文 / 润色模型");
    expect(expandedText).toContain("创作轨道");
    expect(expandedText).toContain("短剧改编向（默认）");
    const emit = vi.spyOn(view.vm.$, "emit");
    state.title = "新书";
    state.planning = { modelId: "planner-id", thinkingLevel: "high" };
    state.drafting = {
      modelId: "writer-id",
      thinkingLevel: "off",
      temperature: 0.9
    };
    state.submit();
    const submit = emit.mock.calls.find(
      ([event]) => event === "submit"
    )?.[1] as { webnovelSetup?: Record<string, unknown> };
    expect(submit.webnovelSetup).toEqual(
      expect.objectContaining({
        applyWebnovelPreset: true,
        trackPresetId: "short_twist",
        genreSuiteId: "short_family_slap",
        narrativeMode: "shortdrama_adapted",
        afterCreateAction: "workspace",
        dualModelPreferences: expect.objectContaining({
          planning: expect.objectContaining({ modelId: "planner-id" }),
          drafting: expect.objectContaining({ modelId: "writer-id" })
        })
      })
    );

    state.workspaceType = "long";
    await nextTick();
    state.genre = "科幻";
    await nextTick();
    expect(state.genreSuiteId).toBe("wasteland_craft");
    expect(state.trackPresetId).toBe("craft_farming");

    state.genre = "古言";
    await nextTick();
    expect(state.genreSuiteId).toBe("ancient_melon");
    expect(state.trackPresetId).toBe("brainhole_light");
    expect(state.narrativeMode).toBe("standard_webnovel");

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
    expect(
      view
        .nodes()
        .some(
          (node) => node.tagName === "BUTTON" && node.text.includes("创建剧本")
        )
    ).toBe(true);
    await nextTick();
    view.app.unmount();
  });
});
