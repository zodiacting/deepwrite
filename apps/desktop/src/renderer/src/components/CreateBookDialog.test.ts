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
import type { CreateCreativeBookPayload } from "./WorkspaceDialogLayer.types";
import { deferred } from "../composables/conversation-history-reader/reader.test-support";
const source = selectionSource + dialogSource;

vi.mock(import("vue"), async (importOriginal) => {
  const vue = await importOriginal();
  const Transition: typeof vue.Transition = (props, context) =>
    vue.Transition({ ...props, css: false }, context);
  return { ...vue, Transition };
});

afterEach(() => vi.unstubAllGlobals());

function stubDialogDom(api?: object) {
  const window = Object.assign(new EventTarget(), {
    innerWidth: 1000,
    innerHeight: 800,
    maomaoxiezuo: api
  });
  const document = new EventTarget();
  vi.spyOn(window, "addEventListener").mockImplementation(() => {});
  vi.spyOn(document, "addEventListener").mockImplementation(() => {});
  vi.stubGlobal("window", window);
  vi.stubGlobal("document", document);
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
    vi.stubGlobal(name, BindingNode);
}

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

  it("keeps advanced options visible and opens dual-model editing inline", async () => {
    stubDialogDom();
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
      activeSuiteOptions: { value: string }[];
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
    const advancedOptions = () =>
      view.nodes().find((node) => node.props.class === "create-book-advanced");
    expect(advancedOptions()?.tagName).toBe("SECTION");
    expect(advancedOptions()?.children[0]?.text).toContain("高级自定义");
    expect(advancedOptions()?.children[1]?.props.class).toBe(
      "webnovel-preset-heading"
    );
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
    expect(advancedOptions()?.tagName).toBe("SECTION");
    state.genre = "科幻";
    await nextTick();
    expect(state.genreSuiteId).toBe("wasteland_craft");
    expect(state.trackPresetId).toBe("craft_farming");

    state.genre = "古言";
    await nextTick();
    expect(state.genreSuiteId).toBe("ancient_melon");
    expect(state.trackPresetId).toBe("brainhole_light");
    expect(state.narrativeMode).toBe("standard_webnovel");

    const genreRadios = view
      .nodes()
      .filter((node) => node.props.name === "shortBookGenre")
      .map((node) => node.props.value);
    expect(genreRadios.slice(-3)).toEqual(["种田", "快穿", "其他"]);

    state.genre = "种田";
    await nextTick();
    expect(state.genreSuiteId).toBe("ancient_farming_homestead");
    expect(state.trackPresetId).toBe("craft_farming");
    expect(state.activeSuiteOptions.map((option) => option.value)).toContain(
      "xianxia_farming"
    );

    state.genre = "快穿";
    await nextTick();
    expect(state.genreSuiteId).toBe("quick_transmigration_slap");
    expect(state.trackPresetId).toBe("fanqie_fast");

    state.genre = "玄幻";
    await nextTick();
    expect(state.activeSuiteOptions.map((option) => option.value)).toContain(
      "xuanhuan_female_rise"
    );

    state.workspaceType = "script";
    await nextTick();
    expect(advancedOptions()).toBeUndefined();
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
    state.workspaceType = "short";
    await nextTick();
    expect(advancedOptions()?.tagName).toBe("SECTION");
    view.app.unmount();
  });

  it.each([true, false])(
    "preselects the available long-book defaults (complete catalog: %s)",
    async (completeCatalog) => {
      const teamId = "maomao-webnovel-long-room-v1";
      const skillNames = [
        ["maomao-webnovel-long-team", "长篇商业网文编辑室"],
        ["maomao-webnovel-long-market", "长篇网文平台与题材打法"],
        ["maomao-webnovel-long-pacing", "长篇网文爽点节奏与分卷设计"],
        ["maomao-webnovel-long-prose", "长篇网文商业正文与去AI味"],
        ["maomao-webnovel-exemplars", "番茄热榜拆书结构与实测节奏库"]
      ] as const;
      const availableSkills = completeCatalog
        ? skillNames
        : skillNames.slice(0, 2);
      const catalog = {
        items: [
          ...availableSkills.map(([skillId, name]) => ({ skillId, name })),
          { skillId: "unrelated", name: "其他云端技能" }
        ]
      };
      const skillLoad = deferred<typeof catalog>();
      const teamLoad = deferred<{
        enabledTeamIds: object;
        teams: { id: string; name: string; workspaceType: string }[];
      }>();
      const syncCatalog = vi.fn(() => skillLoad.promise);
      stubDialogDom({
        agentTeams: { list: () => teamLoad.promise },
        maomaoCloudSkills: { syncCatalog }
      });
      const submit = vi.fn<(input: CreateCreativeBookPayload) => void>();
      const view = renderBindings(
        CreateBookDialog,
        { open: true, onSubmit: submit },
        createPinia()
      );
      const find = (predicate: (node: BindingNode) => boolean) =>
        view.nodes().find(predicate)!;
      const textOf = (node: BindingNode): string =>
        node.text + node.children.map(textOf).join("");
      const tab = (label: string) =>
        find(
          ({ props, children }) =>
            props.role === "tab" && children[0]?.children[0]?.text === label
        );
      const picker = (label: string) =>
        find(
          ({ props }) =>
            props["aria-label"] === label && props.role === "combobox"
        );
      const form = () => find(({ tagName }) => tagName === "FORM");
      const submitButton = () => find(({ props }) => props.type === "submit");
      const teamChip = () =>
        find(({ props }) => props.class === "book-agent-team-chip");
      try {
        activate(tab("长篇"));
        await vi.waitFor(() => expect(picker("通用技能库")).toBeDefined());
        const state = (
          view.vm.$ as unknown as { setupState: { title: string } }
        ).setupState;
        state.title = "新长篇";
        expect(submitButton().props.disabled).toBe(true);
        activate(form(), "onSubmit");
        expect(submit).not.toHaveBeenCalled();

        teamLoad.resolve({
          enabledTeamIds: {},
          teams: [
            {
              id: completeCatalog ? teamId : "unrelated-long-team",
              name: completeCatalog ? "长篇商业网文编辑室" : "其他长篇团队",
              workspaceType: "long"
            }
          ]
        });
        skillLoad.resolve(catalog);
        await vi.waitFor(() =>
          expect(submitButton().props.disabled).toBe(false)
        );
        expect(textOf(picker("通用技能库"))).toContain(
          `已选 ${availableSkills.length}`
        );
        expect(textOf(picker("剧情设计技能库"))).toContain(
          completeCatalog ? "已选 1" : "不绑定"
        );
        expect(textOf(picker("文风写作技能库"))).toContain(
          completeCatalog ? "已选 2" : "不绑定"
        );
        if (completeCatalog)
          expect(textOf(teamChip())).toContain("长篇商业网文编辑室");
        else expect(teamChip()).toBeUndefined();

        activate(form(), "onSubmit");
        expect(submit).toHaveBeenLastCalledWith(
          expect.objectContaining({
            workspaceType: "long",
            linkedSkillIdsByKind: {
              general: availableSkills.map(([id]) => `cloud:${id}`),
              plot: completeCatalog
                ? ["cloud:maomao-webnovel-long-pacing"]
                : [],
              style: completeCatalog
                ? ["cloud:maomao-webnovel-long-prose", "cloud:maomao-webnovel-exemplars"]
                : [],
              other: []
            }
          })
        );
        expect(submit.mock.lastCall?.[0].linkedAgentTeamIds).toEqual(
          completeCatalog ? [teamId] : undefined
        );

        async function clearSkills(label: string, names: readonly string[]) {
          const trigger = picker(label);
          activate(trigger);
          await nextTick();
          for (const name of names) {
            const option = find(
              (node) => node.props.role === "option" && textOf(node) === name
            );
            expect(option.props["aria-selected"]).toBe(true);
            activate(option);
            await nextTick();
          }
          activate(trigger);
          await nextTick();
        }
        await clearSkills(
          "通用技能库",
          availableSkills.map(([, name]) => name)
        );
        if (completeCatalog) {
          await clearSkills("剧情设计技能库", [skillNames[2][1]]);
          await clearSkills("文风写作技能库", [
            skillNames[3][1],
            skillNames[4][1]
          ]);
          activate(
            teamChip().children.find(({ tagName }) => tagName === "BUTTON")!
          );
        }
        const previousSyncs = syncCatalog.mock.calls.length;
        activate(find(({ props }) => props.class === "cloud-binding-refresh"));
        expect(syncCatalog).toHaveBeenCalledTimes(previousSyncs + 1);
        await vi.waitFor(() =>
          expect(textOf(picker("通用技能库"))).toContain("不绑定")
        );
        expect(teamChip()).toBeUndefined();
        activate(form(), "onSubmit");
        expect(submit.mock.lastCall?.[0].linkedSkillIdsByKind).toEqual({
          general: [],
          plot: [],
          style: [],
          other: []
        });
        expect(submit.mock.lastCall?.[0].linkedAgentTeamIds).toBeUndefined();

        activate(tab("短篇"));
        await nextTick();
        expect(textOf(picker("通用技能库"))).toContain("不绑定");
        activate(tab("长篇"));
        await vi.waitFor(() =>
          expect(textOf(picker("通用技能库"))).toContain(
            `已选 ${availableSkills.length}`
          )
        );
      } finally {
        view.app.unmount();
      }
    }
  );
});
