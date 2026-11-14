import { describe, expect, it } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  AgentTeamCatalogViewSchema,
  DEFAULT_LONG_AGENT_TEAM_SETTINGS,
  defaultBuiltinSubagentSettings
} from "@maomaoxiezuo/contracts";
import AgentTeamCatalogFeature from "./AgentTeamCatalogFeature.vue";

const catalog = AgentTeamCatalogViewSchema.parse({
  enabledTeamIds: {},
  builtinSubagents: defaultBuiltinSubagentSettings(),
  teams: [
    {
      id: "team-cloud",
      name: "云端创作团队",
      workspaceType: "long",
      settings: {
        ...DEFAULT_LONG_AGENT_TEAM_SETTINGS,
        teams: DEFAULT_LONG_AGENT_TEAM_SETTINGS.teams.map((group) => ({
          ...group,
          subagents: [
            {
              id: "member",
              name: "创作员",
              description: "撰写指定章节",
              enabled: true,
              systemPrompt: "PRIVATE_PROMPT"
            }
          ]
        }))
      }
    }
  ]
});
function render(overrides = {}) {
  return renderToString(
    createSSRApp(AgentTeamCatalogFeature, {
      catalog,
      navigationEpoch: 0,
      models: [],
      loading: false,
      saving: false,
      runtimeAvailable: true,
      ...overrides
    })
  );
}
describe("cloud team catalog", () => {
  it("shows available teams and switches without local installation, download or prompts", async () => {
    const html = await render();
    expect(html).toContain("云端创作团队");
    expect(html).toContain("联网读取");
    expect(html).not.toContain("PRIVATE_PROMPT");
    expect(html).not.toContain("下载");
    expect(html).not.toContain("导入团队");
    expect(html).not.toContain("新建团队");
    expect(html).toContain('role="switch"');
  });
  it("exposes a reload action when cloud loading fails", async () => {
    const html = await render({ catalog: null, loadError: "云端不可用" });
    expect(html).toContain("云端不可用");
    expect(html).toContain("重新加载");
    expect(html).not.toContain("导入团队");
  });
  it("supports an empty authorized catalog after all team grants are revoked", async () => {
    const html = await render({ catalog: { ...catalog, teams: [] } });
    expect(html).toContain("请在云端为毛毛写作启用团队");
    expect(html).not.toContain("云端创作团队");
  });
});
