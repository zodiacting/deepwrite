import {
  AgentTeamCatalogSnapshotSchema,
  CLOUD_AGENT_TEAM_TAG,
  CLOUD_WRITING_DEFAULTS_ID,
  CloudAgentTeamPackageSchema,
  CloudWritingDefaultsSchema,
  agentTeamSupportsBook,
  type AgentTeamCatalogSnapshot,
  type CloudSkillCatalog
} from "@maomaoxiezuo/contracts";

export interface CloudTeamCatalogSource {
  load(): Promise<AgentTeamCatalogSnapshot>;
}

interface CloudTeamTransport {
  syncCatalog(): Promise<CloudSkillCatalog>;
  readPrivateResource(skillId: string, resource: string): Promise<string>;
}

/** Uses the existing registry's per-client authorization and immutable releases. */
export class MaomaoCloudTeamCatalog implements CloudTeamCatalogSource {
  constructor(private readonly cloud: CloudTeamTransport) {}

  private pending: Promise<AgentTeamCatalogSnapshot> | undefined;
  load(): Promise<AgentTeamCatalogSnapshot> {
    if (this.pending) return this.pending;
    const pending = this.loadAuthorized().finally(() => {
      if (this.pending === pending) this.pending = undefined;
    });
    this.pending = pending;
    return pending;
  }

  private async loadAuthorized(): Promise<AgentTeamCatalogSnapshot> {
    const catalog = await this.cloud.syncCatalog();
    if (
      !catalog.items.some((item) => item.skillId === CLOUD_WRITING_DEFAULTS_ID)
    )
      throw new Error("云端默认配置不可用，请登录或联系管理员检查授权。");
    const defaults = CloudWritingDefaultsSchema.parse(
      JSON.parse(
        await this.cloud.readPrivateResource(
          CLOUD_WRITING_DEFAULTS_ID,
          "defaults.json"
        )
      )
    );
    const available = defaults.teams.filter((reference) =>
      catalog.items.some(
        (item) =>
          item.skillId === reference.skillId &&
          item.tags.includes(CLOUD_AGENT_TEAM_TAG)
      )
    );
    const teams = await Promise.all(
      available.map(async (reference) => {
        const { profile } = CloudAgentTeamPackageSchema.parse(
          JSON.parse(
            await this.cloud.readPrivateResource(
              reference.skillId,
              "agent-team.json"
            )
          )
        );
        if (profile.id !== reference.teamId)
          throw new Error("云端团队身份校验失败。");
        return profile;
      })
    );
    const enabledTeamIds = { ...defaults.enabledTeamIds };
    for (const type of ["short", "script", "long"] as const) {
      if (
        !teams.some(
          (team) =>
            team.id === enabledTeamIds[type] &&
            agentTeamSupportsBook(team, type)
        )
      )
        delete enabledTeamIds[type];
    }
    return AgentTeamCatalogSnapshotSchema.parse({
      teams,
      enabledTeamIds,
      builtinSubagents: defaults.builtinSubagents
    });
  }
}
