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
        openWorkflowHubAfterCreate: true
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
          openWorkflowHubAfterCreate: true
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

  it("does nothing when the optional preset is disabled", async () => {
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
          openWorkflowHubAfterCreate: true
        }
      },
      { openWorkflowHub } as never
    );
    expect(openWorkflowHub).not.toHaveBeenCalled();
  });
});
