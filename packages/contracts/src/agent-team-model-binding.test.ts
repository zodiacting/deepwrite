import { describe, expect, it } from "vitest";
import {
  AgentTeamMemberModelBindingSchema,
  AgentTeamMemberModelsBatchInputSchema,
  classifyAgentTeamMemberRole,
  withAgentTeamMemberModel,
  withAgentTeamMemberModels,
  type AgentTeamMemberModelBinding
} from "./agent-team-model-binding";
import { DEFAULT_LONG_AGENT_TEAM_SETTINGS } from "./long-agent-team";

const base: AgentTeamMemberModelBinding = {
  teamId: "team-one",
  parentAgentId: "long",
  memberId: "writer",
  modelId: "model-one"
};

describe("agent team member model bindings", () => {
  it("reads v1 bindings without optional run parameters", () => {
    expect(AgentTeamMemberModelBindingSchema.parse(base)).toEqual(base);
  });

  it("reduces single and batch changes while omitting undefined settings", () => {
    expect(
      withAgentTeamMemberModel(undefined, {
        ...base,
        thinkingLevel: undefined,
        temperature: undefined
      })
    ).toEqual([base]);
    expect(
      withAgentTeamMemberModels(
        [base],
        [
          { ...base, modelId: "model-two", thinkingLevel: "high" },
          { ...base, modelId: null, temperature: 1 }
        ]
      )
    ).toEqual([]);
    expect(
      withAgentTeamMemberModels(undefined, [
        { ...base, thinkingLevel: "off", temperature: 0.7 }
      ])
    ).toEqual([{ ...base, thinkingLevel: "off", temperature: 0.7 }]);
  });

  it("validates non-empty batches capped at 200 bindings", () => {
    expect(
      AgentTeamMemberModelsBatchInputSchema.safeParse({ bindings: [] }).success
    ).toBe(false);
    expect(
      AgentTeamMemberModelsBatchInputSchema.safeParse({
        bindings: Array.from({ length: 201 }, (_, index) => ({
          ...base,
          memberId: `member-${index}`
        }))
      }).success
    ).toBe(false);
  });

  it("classifies local default and cloud team members by job", () => {
    const cloudTeams = [
      [
        { id: "webnovel_long_opening_editor", name: "01 卖点与开篇主编" },
        { id: "webnovel_long_plot_architect", name: "02 分卷与章纲节拍师" },
        { id: "webnovel_long_prose_writer", name: "03 商业正文主笔" },
        { id: "webnovel_long_reader_critic", name: "04 毒点与追读审稿编辑" }
      ],
      [
        { id: "webnovel_short_hook_planner", name: "01 爆款选题与标题策划" },
        { id: "webnovel_short_beat_architect", name: "02 情绪节拍与卡点编剧" },
        { id: "webnovel_short_prose_writer", name: "03 情绪爽文主笔" },
        { id: "webnovel_short_review_editor", name: "04 完读率与情绪审稿官" }
      ]
    ];
    const expected = ["planning", "planning", "drafting", "planning"];
    for (const members of cloudTeams)
      expect(members.map(classifyAgentTeamMemberRole)).toEqual(expected);
    const defaults = DEFAULT_LONG_AGENT_TEAM_SETTINGS.teams[0]!.subagents;
    expect(defaults.map(classifyAgentTeamMemberRole)).toEqual([
      "drafting",
      "planning",
      "planning"
    ]);
  });

  it("lets review and planning signals override drafting signals", () => {
    expect(
      classifyAgentTeamMemberRole({
        id: "prose_writer_reviewer",
        name: "正文审稿编辑"
      })
    ).toBe("planning");
    expect(classifyAgentTeamMemberRole({ id: "unknown", name: "助手" })).toBe(
      "planning"
    );
  });
});
