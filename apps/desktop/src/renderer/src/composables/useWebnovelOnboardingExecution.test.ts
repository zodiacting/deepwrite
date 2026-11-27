import { describe, expect, it, vi } from "vitest";
import type {
  AgentTeamProfileView,
  LinkedMaterialIdsByKind,
  LinkedSkillIdsByKind,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  type DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import type { WebnovelOnboardingExecutionInput } from "./useWebnovelOnboardingExecution";
import { useWebnovelOnboardingExecution } from "./useWebnovelOnboardingExecution";

const skills: LinkedSkillIdsByKind = {
  general: ["cloud:voice"],
  plot: [],
  style: [],
  other: []
};
const materials = {
  character: ["material-character"],
  gimmick: [],
  plot: ["material-plot"],
  draft: [],
  other: []
} as LinkedMaterialIdsByKind;
const team: AgentTeamProfileView = {
  id: "screenplay-team",
  name: "Screenplay team",
  workspaceType: "script",
  settings: {
    parallelSubagents: false,
    teams: [
      {
        parentAgentId: "script",
        subagents: [
          {
            id: "planner",
            name: "剧情策划",
            description: "规划剧情与冲突",
            enabled: true
          },
          {
            id: "writer",
            name: "正文写手",
            description: "撰写正文",
            enabled: true
          }
        ]
      }
    ]
  }
};

function makeApi(overrides: Record<string, unknown> = {}) {
  const api = {
    catalog: {
      readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
        bookId,
        content: "# Existing writing rules",
        truncated: false
      })),
      writeWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
        bookId
      })),
      index: vi.fn(async () => ({ books: [] })),
      updateBook: vi.fn(async () => ({}))
    },
    long: {
      readAgentsMd: vi.fn(async ({ bookId }: { bookId: string }) => ({
        bookId,
        content: "# Existing long rules",
        truncated: false
      })),
      writeAgentsMd: vi.fn(async ({ bookId }: { bookId: string }) => ({
        bookId
      })),
      list: vi.fn(async () => ({ books: [] })),
      updateBindings: vi.fn(async () => ({}))
    }
  };
  return Object.assign(api, overrides) as unknown as MaomaoxiezuoApi;
}

function input(
  changes: Partial<WebnovelOnboardingExecutionInput> = {}
): WebnovelOnboardingExecutionInput {
  return {
    bookPlan: {
      mode: "create",
      workspaceType: "long",
      title: "星海长夜",
      genre: "玄幻",
      trackPresetId: "fanqie_fast"
    },
    linkedSkillIdsByKind: skills,
    skillsLoaded: true,
    selectedTeamId: team.id,
    selectedTeam: team,
    syncTeam: true,
    teamBindings: [
      {
        teamId: team.id,
        parentAgentId: "script",
        memberId: "planner",
        modelId: "planner-model",
        thinkingLevel: "high"
      },
      {
        teamId: team.id,
        parentAgentId: "script",
        memberId: "writer",
        modelId: "writer-model",
        thinkingLevel: "off",
        temperature: 0.6
      }
    ],
    preferences: {
      enabled: false,
      planning: {
        modelId: "planner-model",
        thinkingLevel: "off",
        temperature: 0.4
      },
      drafting: { modelId: "writer-model", thinkingLevel: "high" },
      onboardingDismissed: false
    },
    locale: "zh-CN",
    initialPrompt: "先帮我做黄金三章规划。",
    sendImmediately: true,
    ...changes
  };
}

function makePorts(api: MaomaoxiezuoApi, callOrder: string[] = []) {
  let activeLongBookId: string | null = null;
  let activeShortBookId: string | null = null;
  const ports = {
    api: () => api,
    isSettingsOpen: () => true,
    closeSettings: vi.fn(() => callOrder.push("close-settings")),
    showConversation: vi.fn(() => callOrder.push("show-conversation")),
    createLongBook: vi.fn(async (_value: unknown): Promise<void> => {
      callOrder.push("create-long");
      activeLongBookId = "long-created";
    }),
    createShortBook: vi.fn(async (_value: unknown): Promise<void> => {
      callOrder.push("create-short");
      activeShortBookId = "short-created";
    }),
    activeBookId: (type: "short" | "script" | "long") =>
      type === "long" ? activeLongBookId : activeShortBookId,
    openBook: vi.fn(async (bookId: string, type: string): Promise<void> => {
      callOrder.push("open-book");
      if (type === "long") activeLongBookId = bookId;
      else activeShortBookId = bookId;
    }),
    refreshCatalog: vi.fn(async () => {}),
    refreshLongBooks: vi.fn(async () => {}),
    saveBookTeamBinding: vi.fn(async (): Promise<void> => {
      callOrder.push("save-team-binding");
    }),
    setAgentTeamMemberModels: vi.fn(async (): Promise<void> => {
      callOrder.push("team-models");
    }),
    savePreferences: vi.fn(() => true),
    currentCategory: vi.fn(() => "planning" as const),
    selectModel: vi.fn(() => callOrder.push("model")),
    selectThinking: vi.fn(() => callOrder.push("thinking")),
    selectTemperature: vi.fn(() => callOrder.push("temperature")),
    selectAgentTeamMode: vi.fn((mode: string) =>
      callOrder.push(`mode:${mode}`)
    ),
    nextTick: vi.fn(async (): Promise<void> => {
      callOrder.push("next-tick");
    }),
    drainConversationRegistry: vi.fn(async (): Promise<void> => {
      callOrder.push("drain");
    }),
    updateDraft: vi.fn(() => callOrder.push("draft")),
    sendMessage: vi.fn(async (): Promise<void> => {
      callOrder.push("send");
    }),
    focusComposer: vi.fn(() => callOrder.push("focus")),
    closeDialog: vi.fn(() => callOrder.push("close-dialog")),
    success: vi.fn(() => callOrder.push("success")),
    warning: vi.fn(() => callOrder.push("warning")),
    error: vi.fn(() => callOrder.push("error"))
  };
  return {
    ports,
    setActiveLongBookId: (id: string | null) => (activeLongBookId = id)
  };
}

describe("useWebnovelOnboardingExecution", () => {
  it("creates a long book, persists track/skills/team, applies settings, and sends after navigation", async () => {
    const order: string[] = [];
    const api = makeApi();
    const { ports } = makePorts(api, order);
    const { execute } = useWebnovelOnboardingExecution(ports);

    const result = await execute(input());

    expect(result.ok).toBe(true);
    expect(ports.createLongBook).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "星海长夜",
        linkedSkillIdsByKind: skills,
        linkedAgentTeamIds: [team.id]
      })
    );
    expect(api.long.writeAgentsMd).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "long-created",
        content: expect.stringContaining("maomao:track-preset:start")
      })
    );
    expect(ports.saveBookTeamBinding).toHaveBeenCalledWith({
      bookId: "long-created",
      workspaceType: "long",
      teamIds: [team.id]
    });
    expect(ports.setAgentTeamMemberModels).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          teamId: team.id,
          parentAgentId: "script",
          memberId: "planner"
        }),
        expect.objectContaining({
          teamId: team.id,
          parentAgentId: "script",
          memberId: "writer"
        })
      ])
    );
    expect(ports.savePreferences).toHaveBeenCalledWith(
      expect.objectContaining({ onboardingDismissed: true, enabled: false })
    );
    expect(ports.selectModel).toHaveBeenCalledWith("planner-model");
    expect(ports.selectThinking).toHaveBeenCalledWith("off");
    expect(ports.selectTemperature).toHaveBeenCalledWith(0.4);
    expect(ports.selectAgentTeamMode).toHaveBeenCalledWith("team");
    expect(ports.updateDraft).toHaveBeenCalledWith("先帮我做黄金三章规划。");
    expect(ports.sendMessage).toHaveBeenCalledOnce();
    expect(order.indexOf("close-settings")).toBeLessThan(
      order.indexOf("show-conversation")
    );
    expect(order.indexOf("mode:team")).toBeLessThan(order.indexOf("send"));
    expect(ports.closeDialog).toHaveBeenCalledOnce();
  });

  it("creates a short book, writes its context, selects normal mode, and focuses without sending", async () => {
    const api = makeApi();
    const { ports } = makePorts(api);
    const { execute } = useWebnovelOnboardingExecution(ports);
    const result = await execute(
      input({
        bookPlan: {
          mode: "create",
          workspaceType: "short",
          title: "雨停之后",
          genre: "世情",
          trackPresetId: "short_twist"
        },
        selectedTeamId: null,
        selectedTeam: null,
        syncTeam: false,
        teamBindings: [],
        sendImmediately: false,
        initialPrompt: "先列出核心反转。"
      })
    );
    expect(result.ok).toBe(true);
    expect(ports.createShortBook).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceType: "short",
        title: "雨停之后",
        linkedSkillIdsByKind: skills,
        linkedAgentTeamIds: []
      })
    );
    expect(api.catalog.writeWritingContext).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "short-created",
        content: expect.stringContaining("maomao:track-preset:start")
      })
    );
    expect(ports.selectAgentTeamMode).toHaveBeenCalledWith("normal");
    expect(ports.updateDraft).toHaveBeenCalledWith("先列出核心反转。");
    expect(ports.sendMessage).not.toHaveBeenCalled();
    expect(ports.focusComposer).toHaveBeenCalledOnce();
  });

  it("updates existing long-book cloud skills while preserving materials and scopes", async () => {
    const api = makeApi();
    const summary = {
      id: "existing-long",
      title: "旧书",
      linkedMaterialIdsByKind: materials,
      linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] },
      linkedResourceStageScopes: { plot: ["worldbuilding"] }
    };
    vi.mocked(api.long.list).mockResolvedValue({ books: [summary] } as never);
    const { ports } = makePorts(api);
    const { execute } = useWebnovelOnboardingExecution(ports);
    const result = await execute(
      input({
        bookPlan: {
          mode: "existing",
          bookId: "existing-long",
          workspaceType: "long",
          trackPresetId: "none"
        },
        selectedTeamId: "screenplay-team",
        selectedTeam: team,
        syncTeam: false,
        skillsLoaded: true,
        initialPrompt: "",
        sendImmediately: false
      })
    );
    expect(result.ok).toBe(true);
    expect(ports.openBook).toHaveBeenCalledWith("existing-long", "long");
    expect(api.long.updateBindings).toHaveBeenCalledWith({
      bookId: "existing-long",
      linkedMaterialIdsByKind: materials,
      linkedSkillIdsByKind: skills,
      linkedResourceStageScopes: summary.linkedResourceStageScopes
    });
    expect(ports.saveBookTeamBinding).toHaveBeenCalledWith({
      bookId: "existing-long",
      workspaceType: "long",
      teamIds: ["screenplay-team"]
    });
    expect(ports.sendMessage).not.toHaveBeenCalled();
  });

  it("aborts honestly when book creation fails and does not send or report success", async () => {
    const api = makeApi();
    const { ports } = makePorts(api);
    ports.createLongBook.mockRejectedValueOnce(new Error("disk full"));
    const { execute } = useWebnovelOnboardingExecution(ports);
    const result = await execute(input());
    expect(result).toEqual({ ok: false, summary: "配置未完成：disk full" });
    expect(ports.error).toHaveBeenCalledWith(result.summary);
    expect(ports.success).not.toHaveBeenCalled();
    expect(ports.sendMessage).not.toHaveBeenCalled();
    expect(ports.closeDialog).not.toHaveBeenCalled();
    expect(ports.savePreferences).not.toHaveBeenCalled();
  });
});
