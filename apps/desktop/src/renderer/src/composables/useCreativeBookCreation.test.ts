import { reactive, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createDefaultCreativePlotStages,
  DEFAULT_SHORT_WORKSPACE_AGENT_SETTINGS,
  type CatalogIndexSnapshot,
  type WorkspaceAgentSettings
} from "@maomaoxiezuo/contracts";
import { useCreativeBookCreation } from "./useCreativeBookCreation";
import type { CreateCreativeBookPayload } from "../components/WorkspaceDialogLayer.types";
afterEach(() => vi.unstubAllGlobals());
describe("creative book creation routing", () => {
  it.each(["short", "script", "long"] as const)(
    "submits cloneable %s book bindings from the reactive dialog draft",
    async (workspaceType) => {
      const bindings = ref({
        linkedMaterialIdsByKind: {
          character: ["material_character"],
          gimmick: [],
          plot: ["material_plot"],
          draft: [],
          other: []
        },
        linkedSkillIdsByKind: {
          general: ["skill_general"],
          plot: [],
          style: ["skill_style"],
          other: []
        }
      });
      const input: CreateCreativeBookPayload = {
        workspaceType,
        title: "新书",
        genre: "其他",
        ...bindings.value,
        ...(workspaceType === "long"
          ? {}
          : { defaultPlotStageIds: reactive(["plot_design", "outline"]) })
      };
      // Reproduce contextBridge's failure before Preload can validate input.
      expect(() => structuredClone(input)).toThrow();
      const submit = vi.fn(async (payload: unknown) => {
        structuredClone(payload);
        return "created-book-id";
      });
      const flow = useCreativeBookCreation({
        open: ref(true),
        pending: () => false,
        settings: ref([]),
        catalog: ref(null),
        createShort: submit,
        createLong: submit,
        openSettings: vi.fn(async () => {})
      });

      await flow.createCreativeBook(input);

      expect(submit).toHaveBeenCalledTimes(1);
      const payload = submit.mock.calls[0]![0];
      expect(payload).toMatchObject({
        title: "新书",
        genre: "其他",
        ...bindings.value
      });
      if (workspaceType !== "long") {
        expect(payload).toMatchObject({
          defaultPlotStageIds: ["plot_design", "outline"]
        });
      }
      bindings.value.linkedSkillIdsByKind.general.push("skill_later");
      expect(payload).toMatchObject({
        linkedSkillIdsByKind: { general: ["skill_general"] }
      });
    }
  );

  it("preserves normal long payloads and applies global defaults only to ordinary short creation", async () => {
    const createLong = vi.fn(async () => "long-id");
    const createShort = vi.fn(async () => "short-id");
    const flow = useCreativeBookCreation({
      open: ref(false),
      pending: () => false,
      settings: ref<WorkspaceAgentSettings[]>([
        {
          ...DEFAULT_SHORT_WORKSPACE_AGENT_SETTINGS,
          defaultPlotStageIds: ["plot_design"]
        }
      ]),
      catalog: ref({
        creativePlotStages: createDefaultCreativePlotStages()
      } as CatalogIndexSnapshot),
      createLong,
      createShort,
      openSettings: vi.fn(async () => {})
    });
    await flow.createCreativeBook({
      workspaceType: "long",
      title: "长篇",
      genre: "其他"
    });
    expect(createLong).toHaveBeenCalledExactlyOnceWith({
      title: "长篇",
      genre: "其他"
    });
    await flow.createCreativeBook({
      workspaceType: "short",
      title: "普通短篇",
      genre: "其他"
    });
    expect(createShort).toHaveBeenLastCalledWith({
      workspaceType: "short",
      title: "普通短篇",
      genre: "其他",
      defaultPlotStageIds: ["plot_design"]
    });
    const template = {
      workspaceType: "short" as const,
      title: "模板短篇",
      genre: "其他" as const,
      templateId: "template_1"
    };
    await flow.createCreativeBook(template);
    expect(createShort).toHaveBeenLastCalledWith(template);
  });

  it("routes standard, template, and plot-fusion creation dialog modes", () => {
    vi.stubGlobal("window", { maomaoxiezuo: {} });
    const open = ref(false);
    const flow = useCreativeBookCreation({
      open,
      pending: () => false,
      settings: ref([]),
      catalog: ref(null),
      createLong: vi.fn(async () => "long-id"),
      createShort: vi.fn(async () => "short-id"),
      openSettings: vi.fn(async () => {})
    });

    flow.openCreateBookDialog();
    expect(open.value).toBe(true);
    expect(flow.createFromTemplate.value).toBe(false);
    expect(flow.initialCreationMode.value).toBe("standard");

    open.value = false;
    flow.openCreateBookDialog(true, "plot-fusion");
    expect(open.value).toBe(true);
    expect(flow.createFromTemplate.value).toBe(true);
    expect(flow.initialCreationMode.value).toBe("plot-fusion");
  });

  it("still runs webnovel setup to persist narrativeMode when applyWebnovelPreset is false", async () => {
    const writeAgentsMd = vi.fn(async () => ({}));
    const api = {
      long: {
        readAgentsMd: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: "# Rules",
          truncated: false
        })),
        writeAgentsMd
      }
    };
    const flow = useCreativeBookCreation({
      open: ref(false),
      pending: () => false,
      settings: ref([]),
      catalog: ref(null),
      createLong: vi.fn(async () => "long-unchecked"),
      createShort: vi.fn(async () => null),
      webnovelSetupContext: () => ({
        api: () => api as never,
        models: [],
        preferences: {
          enabled: false,
          onboardingDismissed: false,
          planning: { modelId: null },
          drafting: { modelId: null }
        },
        currentCategory: () => null,
        applyStage: vi.fn()
      }),
      openSettings: vi.fn(async () => {})
    });
    await flow.createCreativeBook({
      workspaceType: "long",
      title: "自定义长篇",
      genre: "玄幻",
      webnovelSetup: {
        applyWebnovelPreset: false,
        trackPresetId: "qidian_serial",
        narrativeMode: "standard_webnovel",
        afterCreateAction: "workspace"
      }
    });
    expect(writeAgentsMd).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "long-unchecked",
        content: expect.stringContaining("mode: standard_webnovel")
      })
    );
  });
});
