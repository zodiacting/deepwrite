import fs from "node:fs/promises";
import {
  AgentTeamCatalogSnapshotSchema,
  CloudAgentTeamReferencesSchema,
  type AgentTeamCatalogSnapshot,
  type EnabledAgentTeamIds
} from "@maomaoxiezuo/contracts";
import {
  atomicWriteAgentTeamJson,
  readAgentTeamJson
} from "./agent-team-config-migration";
import type { CloudTeamCatalogSource } from "./services/maomaoCloudTeamCatalog";

/** The only persisted team configuration is a set of selected identifiers. */
export class CloudAgentTeamReferences {
  constructor(
    private readonly source: CloudTeamCatalogSource,
    private readonly path: string,
    private readonly legacyPaths: string[]
  ) {}

  async save(enabledTeamIds: EnabledAgentTeamIds): Promise<void> {
    await atomicWriteAgentTeamJson(
      this.path,
      CloudAgentTeamReferencesSchema.parse({
        version: 6,
        storage: "cloud",
        enabledTeamIds
      })
    );
  }

  async list(): Promise<AgentTeamCatalogSnapshot> {
    const snapshot = AgentTeamCatalogSnapshotSchema.parse(
      await this.source.load()
    );
    const stored = await readAgentTeamJson(this.path);
    const references = CloudAgentTeamReferencesSchema.safeParse(stored);
    let selected = snapshot.enabledTeamIds;
    if (references.success) selected = references.data.enabledTeamIds;
    else if (stored !== undefined) {
      if (!stored || typeof stored !== "object")
        throw new Error("团队配置无效。");
      const { version: _version, ...legacy } = stored as Record<
        string,
        unknown
      >;
      const previous = AgentTeamCatalogSnapshotSchema.parse(legacy);
      // Never discard a user's newer edits, or fall back to their local prompts.
      const sameTeams =
        previous.teams.length === snapshot.teams.length &&
        previous.teams.every((team) => {
          const remote = snapshot.teams.find(
            (candidate) => candidate.id === team.id
          );
          return (
            remote?.name === team.name &&
            JSON.stringify(remote.settings) === JSON.stringify(team.settings)
          );
        });
      if (
        !sameTeams ||
        JSON.stringify(previous.builtinSubagents) !==
          JSON.stringify(snapshot.builtinSubagents)
      )
        throw new Error(
          "当前本地团队与云端默认配置不一致，请先在云端核对迁移，避免丢失修改。"
        );
      selected = previous.enabledTeamIds;
      await this.save(selected);
    } else await this.save(selected);
    for (const legacyPath of this.legacyPaths)
      await fs.rm(legacyPath, { force: true });
    const enabledTeamIds = { ...selected };
    for (const type of ["short", "script", "long"] as const)
      if (
        !snapshot.teams.some(
          (team) =>
            team.id === enabledTeamIds[type] && team.workspaceType === type
        )
      )
        delete enabledTeamIds[type];
    return AgentTeamCatalogSnapshotSchema.parse({
      ...snapshot,
      enabledTeamIds
    });
  }
}
