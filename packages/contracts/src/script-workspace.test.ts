import { describe, expect, it } from "vitest";
import {
  AdaptationProductionSchema,
  AgentPromptCommandPayloadSchema,
  CreativeWorkspaceSnapshotSchema,
  DEFAULT_SCRIPT_AGENT_READ_ACCESS,
  DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES,
  DEFAULT_SCRIPT_WORKSPACE_AGENT_SETTINGS,
  DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES,
  LEGACY_ADAPTATION_PRODUCTION,
  SCRIPT_AGENT_SYSTEM_PROMPTS,
  SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS,
  scriptScreenplayFormatRequirements,
  SCRIPT_WORKSPACE_AGENT_IDS,
  SCRIPT_WORKSPACE_STAGE_IDS,
  SCRIPT_WORKSPACE_TEXT_STAGE_IDS,
  ScriptWorkspaceAgentSettingsInputSchema,
  ScriptWorkspaceAgentSettingsSchema,
  ScriptWorkspaceSnapshotSchema,
  ScriptAdaptationSourceSchema,
  WorkspaceAgentProfileSchema,
  WorkspaceAgentSettingsInputSchema,
  WorkspaceAgentSettingsSchema,
  WorkspaceAgentsListCommandEnvelopeSchema,
  WorkspaceAgentsResetCommandEnvelopeSchema,
  WorkspaceAgentsSaveCommandEnvelopeSchema,
  WorkspaceRuntimeContextSchema,
  createEnvelope,
  createDefaultCreativePlotStages,
  createExpertDraftDirectoryRevision,
  createShortWorkspaceContentRevision,
  resolveScriptWorkspaceAgentIdForStage,
  resolveScriptWorkspaceConversationLaneIdForStage
} from "./index";

it("supports pack-only and combined screenplay sources and normalizes legacy production", () => {
  expect(
    ScriptAdaptationSourceSchema.parse({
      title: "事件集",
      storyBlockPackId: "pack_1"
    })
  ).toMatchObject({
    title: "事件集",
    storyBlockPackId: "pack_1"
  });
  expect(
    ScriptAdaptationSourceSchema.parse({
      title: "完整来源",
      storyBlockPackId: "pack_1",
      bookId: "long_1",
      preparedPackRevision: 2
    })
  ).toMatchObject({
    bookId: "long_1",
    preparedPackRevision: 2
  });
  expect(
    ScriptAdaptationSourceSchema.parse({ title: "旧剧本", bookId: "long_1" })
  ).toMatchObject({ bookId: "long_1" });
  expect(
    AdaptationProductionSchema.parse({
      strategy: "faithful",
      mode: "auto",
      format: "classic"
    }).strategy
  ).toBe("commercial");
  expect(LEGACY_ADAPTATION_PRODUCTION.strategy).toBe("commercial");
});

function scriptDraftFile(documentId: string, title: string, content: string) {
  return {
    documentId,
    title,
    content,
    revision: createShortWorkspaceContentRevision(content)
  };
}

function scriptWorkspaceSnapshot() {
  const sections = [
    {
      id: "episode-1",
      title: "第一集",
      wordCountRequirement: "",
      body: scriptDraftFile(
        "draft-section:episode-1:body",
        "第一集",
        "1. 内景 客厅 - 夜\n△灯光熄灭。"
      ),
      characterState: scriptDraftFile(
        "draft-section:episode-1:character-state",
        "第一集 · 人物状态",
        "林默发现停电。"
      )
    }
  ];
  return {
    id: "script_1",
    title: "测试剧本",
    categories: ["悬疑"],
    activeStageId: "plot_refine" as const,
    plotStages: createDefaultCreativePlotStages(),
    expertDraft: {
      id: "draft" as const,
      title: "剧集",
      revision: createExpertDraftDirectoryRevision(sections),
      sections
    },
    stages: SCRIPT_WORKSPACE_TEXT_STAGE_IDS.map((stageId) => {
      const content = stageId === "plot_refine" ? "停电触发密室冲突。" : "";
      return {
        stageId,
        title: stageId,
        content,
        revision: createShortWorkspaceContentRevision(content)
      };
    })
  };
}

describe("script workspace contracts", () => {
  it("accepts more than 100 saved episodes while preserving the 500 limit", () => {
    const base = scriptWorkspaceSnapshot();
    const template = base.expertDraft.sections[0]!;
    const sections = Array.from({ length: 120 }, (_, index) => {
      const id = `episode-${index + 1}`;
      const content = `第${index + 1}集`;
      return {
        ...template,
        id,
        title: content,
        body: scriptDraftFile(
          `draft-section:${id}:body`,
          content,
          `${content}\n1-1 夜 内 场景`
        ),
        characterState: scriptDraftFile(
          `draft-section:${id}:character-state`,
          `${content} · 人物状态`,
          "人物状态持续。"
        )
      };
    });
    expect(
      ScriptWorkspaceSnapshotSchema.parse({
        ...base,
        expertDraft: {
          ...base.expertDraft,
          revision: createExpertDraftDirectoryRevision(sections),
          sections
        }
      }).expertDraft.sections
    ).toHaveLength(120);
    const sections501 = Array.from({ length: 501 }, (_, index) => {
      const section = sections[index % sections.length]!;
      const id = `episode-${index + 1}`;
      return {
        ...section,
        id,
        body: { ...section.body, documentId: `draft-section:${id}:body` },
        characterState: {
          ...section.characterState,
          documentId: `draft-section:${id}:character-state`
        }
      };
    });
    expect(
      ScriptWorkspaceSnapshotSchema.safeParse({
        ...base,
        expertDraft: {
          ...base.expertDraft,
          revision: createExpertDraftDirectoryRevision(sections501),
          sections: sections501
        }
      }).success
    ).toBe(false);
  });
  it("uses the same default dynamic plot structure as short stories", () => {
    expect(SCRIPT_WORKSPACE_STAGE_IDS).toEqual([
      "character_design",
      "worldbuilding",
      "plot_design",
      "intro_design",
      "plot_refine",
      "narrative_perspective",
      "outline",
      "draft"
    ]);
    expect(SCRIPT_WORKSPACE_AGENT_IDS).toEqual(["script"]);
    expect(DEFAULT_SCRIPT_AGENT_READ_ACCESS.script).toEqual({
      material: ["character", "gimmick", "plot", "draft", "other"],
      skill: ["general", "plot", "style", "other"]
    });
    const legacy = structuredClone(DEFAULT_SCRIPT_WORKSPACE_AGENT_SETTINGS);
    Object.assign(legacy.agents[0]!.readAccess, {
      workspace: ["character_design"]
    });
    expect(
      ScriptWorkspaceAgentSettingsInputSchema.safeParse(legacy).success
    ).toBe(false);
    for (const stageId of SCRIPT_WORKSPACE_STAGE_IDS) {
      expect(resolveScriptWorkspaceAgentIdForStage(stageId)).toBe("script");
    }
    expect(
      resolveScriptWorkspaceConversationLaneIdForStage("plot_refine")
    ).toBe("plot_design");
    expect(resolveScriptWorkspaceConversationLaneIdForStage("draft")).toBe(
      "expert_draft_coordinator"
    );
  });

  it("exports one screenplay-format contract bound to the current draft tools", () => {
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain(
      "场集号-场号 时间 内外景 地点"
    );
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain(
      "动作和可见反应独立成行"
    );
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("OS");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("VO");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("闪回、幻境、梦境");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("edit");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("edit");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("Markdown表格");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("分析标题");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).toContain("格式讲解");
    expect(SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS).not.toContain(
      "write_draft_section"
    );

    const profile = DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!;
    expect(profile.id).toBe("script");
    expect(profile.systemPrompt).toBe(SCRIPT_AGENT_SYSTEM_PROMPTS["zh-CN"]);
    expect(profile.systemPrompt).toContain("不要把它们当成不同智能体的职责");
    expect(profile.systemPrompt).toContain("剧本格式要求");

    const english = scriptScreenplayFormatRequirements("en-US");
    for (const marker of [
      "第1集",
      "人物：",
      "△",
      "OS",
      "VO",
      "full Chinese episode"
    ]) {
      expect(english).toContain(marker);
    }
    expect(scriptScreenplayFormatRequirements("zh-CN")).toContain(
      SCRIPT_SCREENPLAY_FORMAT_REQUIREMENTS
    );
  });

  it("validates script snapshots, profiles, and discriminated settings", () => {
    const snapshot = ScriptWorkspaceSnapshotSchema.parse(
      scriptWorkspaceSnapshot()
    );
    expect(snapshot.stages).toHaveLength(
      SCRIPT_WORKSPACE_TEXT_STAGE_IDS.length
    );
    expect(CreativeWorkspaceSnapshotSchema.parse(snapshot).id).toBe("script_1");

    for (const profile of DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES) {
      expect(WorkspaceAgentProfileSchema.parse(profile).id).toBe(profile.id);
    }
    expect(
      ScriptWorkspaceAgentSettingsSchema.parse(
        DEFAULT_SCRIPT_WORKSPACE_AGENT_SETTINGS
      ).workspaceType
    ).toBe("script");
    expect(
      WorkspaceAgentSettingsSchema.parse(
        DEFAULT_SCRIPT_WORKSPACE_AGENT_SETTINGS
      ).workspaceType
    ).toBe("script");

    const input = {
      workspaceType: "script" as const,
      agents: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES.map(
        ({ id, systemPrompt, welcomeShortcuts, readAccess }) => ({
          id,
          systemPrompt,
          welcomeShortcuts,
          readAccess
        })
      )
    };
    expect(
      ScriptWorkspaceAgentSettingsInputSchema.parse(input).agents
    ).toHaveLength(1);
    expect(WorkspaceAgentSettingsInputSchema.parse(input).workspaceType).toBe(
      "script"
    );
    expect(() =>
      ScriptWorkspaceSnapshotSchema.parse({
        ...scriptWorkspaceSnapshot(),
        activeStageId: "draft",
        activeAgentId: "expert_draft_coordinator",
        activeSectionId: "episode-1"
      })
    ).not.toThrow();
    expect(
      ScriptWorkspaceSnapshotSchema.parse({
        ...scriptWorkspaceSnapshot(),
        activeStageId: "draft",
        activeAgentId: "expert_draft_coordinator",
        activeSectionId: "episode-1"
      }).activeAgentId
    ).toBe("script");
    expect(() =>
      ScriptWorkspaceSnapshotSchema.parse({
        ...scriptWorkspaceSnapshot(),
        activeStageId: "draft",
        activeAgentId: "expert_section_writer",
        activeSectionId: "episode-1"
      })
    ).toThrow();
    expect(() =>
      ScriptWorkspaceSnapshotSchema.parse({
        ...scriptWorkspaceSnapshot(),
        characterStructure: {
          format: "list",
          items: [
            {
              id: "character-1",
              title: "林默",
              order: 1,
              content: "前段",
              revision: createShortWorkspaceContentRevision("前段"),
              truncated: true,
              originalLength: 10
            }
          ]
        }
      })
    ).not.toThrow();
    expect(() =>
      ScriptWorkspaceSnapshotSchema.parse({
        ...scriptWorkspaceSnapshot(),
        characterStructure: {
          format: "list",
          items: [
            {
              id: "character-1",
              title: "林默",
              order: 1,
              content: "前段",
              revision: createShortWorkspaceContentRevision("前段"),
              originalLength: 10
            }
          ]
        }
      })
    ).toThrow();
  });

  it("validates script runtime context and its independent active profile", () => {
    const scriptWorkspace = ScriptWorkspaceSnapshotSchema.parse(
      scriptWorkspaceSnapshot()
    );
    const context = {
      activeResource: {
        id: "plot-refine",
        domain: "creation" as const,
        title: "剧情细化",
        path: ["测试剧本", "剧情细化"],
        source: "live-editor" as const,
        content: "停电触发密室冲突。"
      },
      scriptWorkspace
    };
    expect(
      WorkspaceRuntimeContextSchema.parse(context).scriptWorkspace?.id
    ).toBe("script_1");
    expect(() =>
      WorkspaceRuntimeContextSchema.parse({
        ...context,
        activeResource: { ...context.activeResource, content: "不匹配" }
      })
    ).toThrow();

    const longPlotContent = `停电触发密室冲突。${"长".repeat(20_000)}`;
    const workspaceWithLongPlot = ScriptWorkspaceSnapshotSchema.parse({
      ...scriptWorkspaceSnapshot(),
      stages: scriptWorkspaceSnapshot().stages.map((stage) =>
        stage.stageId === "plot_refine"
          ? {
              ...stage,
              content: longPlotContent,
              revision: createShortWorkspaceContentRevision(longPlotContent)
            }
          : stage
      )
    });
    const truncatedActiveResource = {
      ...context.activeResource,
      content: longPlotContent.slice(0, 20_000),
      truncated: true as const,
      originalLength: longPlotContent.length
    };
    expect(() =>
      WorkspaceRuntimeContextSchema.parse({
        activeResource: truncatedActiveResource,
        scriptWorkspace: workspaceWithLongPlot
      })
    ).not.toThrow();
    expect(() =>
      WorkspaceRuntimeContextSchema.parse({
        activeResource: {
          ...truncatedActiveResource,
          content: `错${truncatedActiveResource.content.slice(1)}`
        },
        scriptWorkspace: workspaceWithLongPlot
      })
    ).toThrow();
    expect(() =>
      WorkspaceRuntimeContextSchema.parse({
        activeResource: {
          ...truncatedActiveResource,
          originalLength: longPlotContent.length - 1
        },
        scriptWorkspace: workspaceWithLongPlot
      })
    ).toThrow();

    const plotProfile = DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!;
    expect(
      AgentPromptCommandPayloadSchema.parse({
        sessionId: "session_1",
        message: "细化密室冲突",
        workspaceContext: { scriptWorkspace },
        scriptAgentProfile: plotProfile
      }).scriptAgentProfile?.id
    ).toBe("script");
    expect(() =>
      AgentPromptCommandPayloadSchema.parse({
        sessionId: "session_1",
        message: "细化密室冲突",
        workspaceContext: { scriptWorkspace }
      })
    ).toThrow();
    expect(() =>
      AgentPromptCommandPayloadSchema.parse({
        sessionId: "session_1",
        message: "细化密室冲突",
        workspaceContext: { scriptWorkspace },
        scriptAgentProfile: plotProfile,
        agentProfile: DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES[0]
      })
    ).toThrow();
  });

  it("accepts script workspace-agent command envelopes", () => {
    const input = {
      workspaceType: "script" as const,
      agents: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES.map(
        ({ id, systemPrompt, welcomeShortcuts, readAccess }) => ({
          id,
          systemPrompt,
          welcomeShortcuts,
          readAccess
        })
      )
    };
    expect(
      WorkspaceAgentsListCommandEnvelopeSchema.parse(
        createEnvelope(
          "workspaceAgents.list",
          { workspaceType: "script" as const },
          { id: "script_agents_list" }
        )
      ).payload.workspaceType
    ).toBe("script");
    expect(
      WorkspaceAgentsSaveCommandEnvelopeSchema.parse(
        createEnvelope("workspaceAgents.save", input, {
          id: "script_agents_save"
        })
      ).payload.workspaceType
    ).toBe("script");
    expect(
      WorkspaceAgentsResetCommandEnvelopeSchema.parse(
        createEnvelope(
          "workspaceAgents.reset",
          {
            workspaceType: "script" as const,
            agentId: "script" as const
          },
          { id: "script_agents_reset" }
        )
      ).payload.workspaceType
    ).toBe("script");
  });
});
