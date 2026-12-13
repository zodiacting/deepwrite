import { describe, expect, it, vi } from "vitest";
import {
  extractGenreSuiteBlockFromAgentsMd,
  extractStyleAnchorBlockFromAgentsMd,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import { DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES } from "../utils/dualModelWorkflowPreferences";
import { saveBookStyleAnchor } from "../utils/bookAgentsMd";
import {
  webnovelGenreSuiteAnchorBody,
  webnovelTrackPresetBody
} from "../utils/webnovelOnboardingPrompts";
import { applyCreateBookWebnovelSetup } from "./applyCreateBookWebnovelSetup";

describe("applyCreateBookWebnovelSetup", () => {
  it("writes the selected track and genre anchor, then opens the hub", async () => {
    let agentsMd = "# Existing rules";
    const writeWritingContext = vi.fn(
      async (input: { bookId: string; content: string }) => {
        agentsMd = input.content;
        return {};
      }
    );
    const api = {
      catalog: {
        readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: agentsMd,
          truncated: false
        })),
        writeWritingContext
      },
      agentTeams: {
        list: vi.fn(async () => ({ teams: [], bookBindings: {} }))
      },
      maomaoCloudSkills: {
        syncCatalog: vi.fn(async () => ({ items: [] })),
        initialStyleAnchor: vi.fn(async () => ({
          id: "fixture",
          title: "真实样章夹具",
          author: "测试作者",
          chapter: "第一章",
          sourceId: "fixture",
          sha256: "a".repeat(64),
          excerpt:
            "测试正文只用于验证真实片段从服务保存到作品，不代表任何实际小说内容。".repeat(
              25
            )
        }))
      }
    } as unknown as MaomaoxiezuoApi;
    const openWorkflowHub = vi.fn();
    const input = {
      workspaceType: "short" as const,
      title: "雨停之后",
      genre: "世情" as const,
      webnovelSetup: {
        applyWebnovelPreset: true,
        trackPresetId: "short_twist" as const,
        narrativeMode: "standard_webnovel" as const,
        openWorkflowHubAfterCreate: true,
        afterCreateAction: "open-hub" as const
      }
    };

    await applyCreateBookWebnovelSetup("book-1", input, {
      api: () => api,
      models: [],
      preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
      currentCategory: () => null,
      isBookActive: () => true,
      savePreferences: vi.fn(() => true),
      applyStage: vi.fn(),
      openWorkflowHub
    });

    expect(writeWritingContext).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "book-1",
        content: expect.stringContaining("maomao:track-preset:start")
      })
    );
    expect(agentsMd).toContain("maomao:style-anchor:start");
    expect(writeWritingContext.mock.calls[0]?.[0].content).toContain(
      "mode: standard_webnovel"
    );
    expect(writeWritingContext.mock.calls[0]?.[0].content).toContain(
      "正常网文向"
    );
    expect(openWorkflowHub).toHaveBeenCalledOnce();
    const suite = webnovelGenreSuiteAnchorBody("short", input.genre);
    expect(extractGenreSuiteBlockFromAgentsMd(agentsMd)).toBe(suite);
    const excerpt = "她把门推开，雨声涌了进来。";
    const result = await saveBookStyleAnchor(
      api,
      { id: "book-1", title: input.title, workspaceType: "short" },
      excerpt
    );
    expect(result.ok).toBe(true);
    expect(extractGenreSuiteBlockFromAgentsMd(agentsMd)).toBe(suite);
    expect(extractStyleAnchorBlockFromAgentsMd(agentsMd)).toContain(
      `> ${excerpt}`
    );
    expect(extractStyleAnchorBlockFromAgentsMd(agentsMd)).not.toContain(
      "匹配标签"
    );
  });

  it("preserves legacy team bindings without configuring members or changing an inactive book", async () => {
    const setMemberModels = vi.fn(async () => ({}));
    const setBookBinding = vi.fn(async () => ({}));
    const api = {
      long: {
        readAgentsMd: vi.fn(async () => ({ content: "" })),
        writeAgentsMd: vi.fn(async () => ({})),
        list: vi.fn(async () => ({ books: [] }))
      },
      agentTeams: {
        list: vi.fn(async () => ({
          teams: [
            {
              id: "webnovel-long",
              workspaceType: "long",
              settings: {
                teams: [
                  {
                    parentAgentId: "long",
                    subagents: [
                      {
                        id: "writer-1",
                        name: "正文主写",
                        enabled: true,
                        role: "writer"
                      }
                    ]
                  }
                ]
              }
            }
          ],
          bookBindings: { "long-1": ["webnovel-long"] }
        })),
        setBookBinding,
        setMemberModels
      },
      maomaoCloudSkills: { syncCatalog: vi.fn(async () => ({ items: [] })) }
    } as unknown as MaomaoxiezuoApi;
    const openWorkflowHub = vi.fn();
    const applyStage = vi.fn();

    await applyCreateBookWebnovelSetup(
      "long-1",
      {
        workspaceType: "long",
        title: "长夜未央",
        genre: "都市",
        linkedAgentTeamIds: ["webnovel-long"],
        webnovelSetup: {
          applyWebnovelPreset: true,
          trackPresetId: "fanqie_fast",
          openWorkflowHubAfterCreate: true,
          afterCreateAction: "open-hub"
        }
      },
      {
        api: () => api,
        models: [
          {
            id: "pro-model",
            name: "Pro",
            provider: "openai",
            model: "pro-model",
            thinkingLevelOptions: ["off", "low", "medium", "high"],
            defaultThinkingLevel: "medium",
            temperatureOptions: [0.3, 0.7, 0.9, 1.0],
            capabilities: { reasoning: true }
          } as never
        ],
        preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
        currentCategory: () => "planning",
        isBookActive: () => false,
        savePreferences: vi.fn(() => true),
        applyStage,
        openWorkflowHub
      }
    );

    expect(setBookBinding).not.toHaveBeenCalled();
    expect(setMemberModels).not.toHaveBeenCalled();
    expect(applyStage).not.toHaveBeenCalled();
    expect(openWorkflowHub).not.toHaveBeenCalled();
  });

  it("persists the narrative track without applying optional presets", async () => {
    const writeWritingContext = vi.fn(
      async (_input: { bookId: string; content: string }) => ({})
    );
    const api = {
      catalog: {
        readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: "# Existing",
          truncated: false
        })),
        writeWritingContext
      }
    } as unknown as MaomaoxiezuoApi;
    const openWorkflowHub = vi.fn();
    await applyCreateBookWebnovelSetup(
      "book-1",
      {
        workspaceType: "short",
        title: "普通短篇",
        genre: "世情",
        webnovelSetup: {
          applyWebnovelPreset: false,
          trackPresetId: "short_twist",
          narrativeMode: "standard_webnovel",
          openWorkflowHubAfterCreate: true,
          afterCreateAction: "open-hub"
        }
      },
      {
        api: () => api,
        models: [],
        preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
        currentCategory: () => null,
        applyStage: vi.fn(),
        openWorkflowHub
      }
    );
    expect(writeWritingContext).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining("mode: standard_webnovel")
      })
    );
    expect(writeWritingContext.mock.calls[0]?.[0].content).not.toContain(
      "maomao:track-preset:start"
    );
    expect(openWorkflowHub).toHaveBeenCalledOnce();
  });

  it.each([false, true])(
    "keeps current model settings when opening a book (legacy override: %s)",
    async (legacyOverride) => {
      const api = {
        catalog: {
          readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
            bookId,
            content: "",
            truncated: false
          })),
          writeWritingContext: vi.fn(
            async (_input?: { bookId: string; content: string }) => ({})
          )
        },
        agentTeams: {
          list: vi.fn(async () => ({ teams: [], bookBindings: {} }))
        },
        maomaoCloudSkills: { syncCatalog: vi.fn(async () => ({ items: [] })) }
      } as unknown as MaomaoxiezuoApi;
      const preferences = {
        enabled: true,
        onboardingDismissed: true,
        planning: { modelId: "planner", thinkingLevel: "high" as const },
        drafting: {
          modelId: "writer",
          thinkingLevel: "off" as const,
          temperature: 0.9
        }
      };
      const savePreferences = vi.fn(() => true);
      const applyStage = vi.fn();
      const drainConversationRegistry = vi.fn(async () => {});
      const dispatchPrompt = vi.fn(async () => {});

      await applyCreateBookWebnovelSetup(
        "book-2",
        {
          workspaceType: "short",
          title: "新书",
          genre: "世情",
          webnovelSetup: {
            applyWebnovelPreset: true,
            trackPresetId: "short_twist",
            ...(legacyOverride ? { dualModelPreferences: preferences } : {}),
            afterCreateAction: "start-chat",
            initialPrompt: "  先定核心卖点  "
          }
        },
        {
          api: () => api,
          models: [
            {
              id: "planner",
              name: "Planner",
              provider: "openai",
              model: "planner",
              thinkingLevelOptions: ["off", "high"],
              defaultThinkingLevel: "high",
              temperatureOptions: [],
              capabilities: { reasoning: true }
            } as never
          ],
          preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
          currentCategory: () => "planning",
          isBookActive: () => true,
          savePreferences,
          applyStage,
          openWorkflowHub: vi.fn(),
          drainConversationRegistry,
          dispatchPrompt
        }
      );

      expect(savePreferences).not.toHaveBeenCalled();
      expect(applyStage).not.toHaveBeenCalled();
      expect(drainConversationRegistry).toHaveBeenCalledOnce();
      expect(dispatchPrompt).toHaveBeenCalledWith({
        prompt: "先定核心卖点",
        sendImmediately: true
      });
    }
  );

  it.each(["open-hub", "workspace"] as const)(
    "honors the %s post-create action",
    async (afterCreateAction) => {
      const api = {
        catalog: {
          readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
            bookId,
            content: "",
            truncated: false
          })),
          writeWritingContext: vi.fn(async () => ({}))
        },
        agentTeams: {
          list: vi.fn(async () => ({ teams: [], bookBindings: {} }))
        },
        maomaoCloudSkills: { syncCatalog: vi.fn(async () => ({ items: [] })) }
      } as unknown as MaomaoxiezuoApi;
      const openWorkflowHub = vi.fn();
      const dispatchPrompt = vi.fn(async () => {});
      await applyCreateBookWebnovelSetup(
        "book-3",
        {
          workspaceType: "short",
          title: "新书",
          genre: "世情",
          webnovelSetup: {
            applyWebnovelPreset: true,
            trackPresetId: "short_twist",
            afterCreateAction,
            initialPrompt: "start"
          }
        },
        {
          api: () => api,
          models: [],
          preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
          currentCategory: () => null,
          savePreferences: vi.fn(() => true),
          applyStage: vi.fn(),
          openWorkflowHub,
          dispatchPrompt
        }
      );
      expect(openWorkflowHub).toHaveBeenCalledTimes(
        afterCreateAction === "open-hub" ? 1 : 0
      );
      expect(dispatchPrompt).not.toHaveBeenCalled();
    }
  );

  it.each([
    {
      genre: "科幻",
      genreSuiteId: "wasteland_craft",
      trackPresetId: "craft_farming",
      anchorLabel: "废土手艺 · 黑作坊与生存细账",
      cadenceDetail: "严禁开篇强塞死斗"
    },
    {
      genre: "种田",
      genreSuiteId: "ancient_farming_homestead",
      trackPresetId: "craft_farming",
      anchorLabel: "古代种田 · 农门分家致富与美食空间经商",
      cadenceDetail: "严禁前期强塞死斗"
    },
    {
      genre: "种田",
      genreSuiteId: "xianxia_farming",
      trackPresetId: "craft_farming",
      anchorLabel: "修仙种田 · 灵田灵泉洞府经营与杂役发育",
      cadenceDetail: "坊市藏拙出货与阵法护田"
    },
    {
      genre: "玄幻",
      genreSuiteId: "xuanhuan_female_rise",
      trackPresetId: "female_emotion",
      anchorLabel: "女频玄幻 · 废柴大女主与炼丹御兽逆袭",
      cadenceDetail: "关系转折须尊重她的目标与边界"
    },
    {
      genre: "快穿",
      genreSuiteId: "quick_transmigration_slap",
      trackPresetId: "fanqie_fast",
      anchorLabel: "女频快穿 · 炮灰逆袭系统与多世界精准打脸",
      cadenceDetail: "结算只保留会影响下一世界的一项收获或代价"
    }
  ] as const)(
    "keeps the long book's submitted bindings and writes the $genre anchor for $genreSuiteId",
    async ({
      genre,
      genreSuiteId,
      trackPresetId,
      anchorLabel,
      cadenceDetail
    }) => {
      const writeAgentsMd = vi.fn(
        async (_input: { bookId: string; content: string }) => ({})
      );
      const updateBindings = vi.fn(async () => ({}));
      const listTeams = vi.fn(async () => ({ teams: [], bookBindings: {} }));
      const syncCatalog = vi.fn(async () => ({ items: [] }));
      const api = {
        long: {
          readAgentsMd: vi.fn(async ({ bookId }: { bookId: string }) => ({
            bookId,
            content: "# Long Book",
            truncated: false
          })),
          writeAgentsMd,
          updateBindings
        },
        agentTeams: { list: listTeams },
        maomaoCloudSkills: { syncCatalog }
      } as unknown as MaomaoxiezuoApi;

      await applyCreateBookWebnovelSetup(
        "long-craft-1",
        {
          workspaceType: "long",
          title: "废土修枪铺",
          genre,
          linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] },
          webnovelSetup: {
            applyWebnovelPreset: true,
            trackPresetId,
            genreSuiteId,
            narrativeMode: "shortdrama_adapted",
            afterCreateAction: "workspace"
          }
        },
        {
          api: () => api,
          models: [],
          preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
          currentCategory: () => null,
          savePreferences: vi.fn(() => true),
          applyStage: vi.fn(),
          openWorkflowHub: vi.fn()
        }
      );

      const written = writeAgentsMd.mock.calls[0]?.[0].content ?? "";
      expect(extractGenreSuiteBlockFromAgentsMd(written)).toBe(
        webnovelGenreSuiteAnchorBody("long", genre, genreSuiteId)
      );
      expect(written).toContain(
        webnovelTrackPresetBody("zh-CN", trackPresetId)
      );
      expect(written).toContain("自由创作");
      expect(written).not.toContain(cadenceDetail);
      expect(updateBindings).not.toHaveBeenCalled();
      expect(listTeams).not.toHaveBeenCalled();
      expect(syncCatalog).not.toHaveBeenCalled();
    }
  );
});
