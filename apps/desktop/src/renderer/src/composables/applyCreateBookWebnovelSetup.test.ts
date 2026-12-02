import { describe, expect, it, vi } from "vitest";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import { DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES } from "../utils/dualModelWorkflowPreferences";
import { applyCreateBookWebnovelSetup } from "./applyCreateBookWebnovelSetup";

describe("applyCreateBookWebnovelSetup", () => {
  it("writes the selected track and genre anchor, then opens the hub", async () => {
    const writeWritingContext = vi.fn(
      async (_input: { bookId: string; content: string }) => ({})
    );
    const api = {
      catalog: {
        readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: "# Existing rules",
          truncated: false
        })),
        writeWritingContext
      },
      agentTeams: {
        list: vi.fn(async () => ({ teams: [], bookBindings: {} }))
      },
      maomaoCloudSkills: { syncCatalog: vi.fn(async () => ({ items: [] })) }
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
    expect(writeWritingContext.mock.calls[0]?.[0].content).toContain(
      "maomao:style-anchor:start"
    );
    expect(writeWritingContext.mock.calls[0]?.[0].content).toContain(
      "mode: standard_webnovel"
    );
    expect(writeWritingContext.mock.calls[0]?.[0].content).toContain(
      "正常网文向"
    );
    expect(openWorkflowHub).toHaveBeenCalledOnce();
  });

  it("syncs team member models with newly recommended dual-model preferences and skips hub if book is not active", async () => {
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
          bookBindings: {}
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

    expect(setBookBinding).toHaveBeenCalledWith({
      bookId: "long-1",
      workspaceType: "long",
      teamIds: ["webnovel-long"]
    });
    expect(setMemberModels).toHaveBeenCalledWith({
      bindings: [
        expect.objectContaining({
          teamId: "webnovel-long",
          memberId: "writer-1",
          modelId: "pro-model"
        })
      ]
    });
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

  it("persists the selected dual models and dispatches the opening prompt", async () => {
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
          dualModelPreferences: preferences,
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

    expect(savePreferences).toHaveBeenCalledWith(preferences);
    expect(applyStage).toHaveBeenCalledWith(
      expect.objectContaining({ modelId: "planner", thinkingLevel: "high" })
    );
    expect(drainConversationRegistry).toHaveBeenCalledOnce();
    expect(dispatchPrompt).toHaveBeenCalledWith({
      prompt: "先定核心卖点",
      sendImmediately: true
    });
  });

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

  it("binds all four long webnovel cloud skills and writes the craft_farming engine without forced deathmatches", async () => {
    const writeAgentsMd = vi.fn(
      async (_input: { bookId: string; content: string }) => ({})
    );
    const updateBindings = vi.fn(async () => ({}));
    const api = {
      long: {
        readAgentsMd: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: "# Long Book",
          truncated: false
        })),
        writeAgentsMd,
        list: vi.fn(async () => ({
          books: [
            {
              id: "long-craft-1",
              title: "废土修枪铺",
              linkedMaterialIdsByKind: {
                character: [],
                gimmick: [],
                plot: [],
                draft: [],
                other: []
              },
              linkedSkillIdsByKind: {
                general: [],
                plot: [],
                style: [],
                other: []
              }
            }
          ]
        })),
        updateBindings
      },
      agentTeams: {
        list: vi.fn(async () => ({ teams: [], bookBindings: {} }))
      },
      maomaoCloudSkills: {
        syncCatalog: vi.fn(async () => ({
          items: [
            { skillId: "maomao-webnovel-exemplars" },
            { skillId: "maomao-webnovel-long-market" },
            { skillId: "maomao-webnovel-long-pacing" },
            { skillId: "maomao-webnovel-long-prose" }
          ]
        }))
      }
    } as unknown as MaomaoxiezuoApi;

    await applyCreateBookWebnovelSetup(
      "long-craft-1",
      {
        workspaceType: "long",
        title: "废土修枪铺",
        genre: "科幻",
        webnovelSetup: {
          applyWebnovelPreset: true,
          trackPresetId: "craft_farming",
          genreSuiteId: "wasteland_craft",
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
    expect(written).toContain("经营手艺发育流");
    expect(written).toContain("废土手艺 · 黑作坊与生存细账");
    expect(written).toContain("严禁开篇强塞死斗");
    expect(updateBindings).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "long-craft-1",
        linkedSkillIdsByKind: {
          general: [],
          plot: [
            "cloud:maomao-webnovel-exemplars",
            "cloud:maomao-webnovel-long-market",
            "cloud:maomao-webnovel-long-pacing",
            "cloud:maomao-webnovel-long-prose"
          ],
          style: [],
          other: []
        }
      })
    );
  });
});
