import fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import {
  AgentTeamCatalogSnapshotSchema,
  CloudAgentTeamReferencesSchema,
  agentTeamSupportsBook,
  type AgentTeamCatalogSnapshot,
  type EnabledAgentTeamIds
} from "@maomaoxiezuo/contracts";
import {
  atomicWriteAgentTeamJson,
  readAgentTeamJson
} from "./agent-team-config-migration";
import type { CloudTeamCatalogSource } from "./services/maomaoCloudTeamCatalog";

function isNodeError(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

async function preserveLegacyFile(path: string): Promise<boolean> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const archivePath = `${path}.legacy-${Date.now()}-${attempt}`;
    try {
      await fs.copyFile(path, archivePath, fsConstants.COPYFILE_EXCL);
      return true;
    } catch (error: unknown) {
      if (isNodeError(error, "ENOENT")) return false;
      if (isNodeError(error, "EEXIST")) continue;
      throw error;
    }
  }
  throw new Error("无法为旧版智能体团队配置创建恢复副本。");
}

function validEnabledTeamIds(
  snapshot: AgentTeamCatalogSnapshot,
  selected: EnabledAgentTeamIds
): EnabledAgentTeamIds {
  const enabledTeamIds = { ...selected };
  for (const type of ["short", "script", "long"] as const) {
    if (
      !snapshot.teams.some(
        (team) =>
          team.id === enabledTeamIds[type] && agentTeamSupportsBook(team, type)
      )
    )
      delete enabledTeamIds[type];
  }
  return enabledTeamIds;
}

function sameTeams(
  previous: AgentTeamCatalogSnapshot,
  current: AgentTeamCatalogSnapshot
): boolean {
  return (
    previous.teams.length === current.teams.length &&
    previous.teams.every((team, index) => {
      const remote = current.teams[index];
      return (
        remote?.id === team.id &&
        remote.workspaceType === team.workspaceType &&
        remote.name === team.name &&
        JSON.stringify(remote.settings) === JSON.stringify(team.settings)
      );
    }) &&
    JSON.stringify(previous.builtinSubagents) ===
      JSON.stringify(current.builtinSubagents)
  );
}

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
    let stored: unknown;
    let preserveCurrent = false;
    try {
      stored = await readAgentTeamJson(this.path);
    } catch (error: unknown) {
      if (!(error instanceof SyntaxError)) throw error;
      preserveCurrent = true;
    }
    const references = CloudAgentTeamReferencesSchema.safeParse(stored);
    let selected = snapshot.enabledTeamIds;
    const needsSave = !references.success;
    if (references.success) selected = references.data.enabledTeamIds;
    else if (stored !== undefined) {
      const legacy =
        stored && typeof stored === "object" && !Array.isArray(stored)
          ? { ...(stored as Record<string, unknown>) }
          : undefined;
      if (legacy) delete legacy.version;
      const previous = legacy
        ? AgentTeamCatalogSnapshotSchema.safeParse(legacy)
        : undefined;
      if (previous?.success) {
        selected = previous.data.enabledTeamIds;
        preserveCurrent = !sameTeams(previous.data, snapshot);
      } else preserveCurrent = true;
    }

    if (preserveCurrent) await preserveLegacyFile(this.path);
    const enabledTeamIds = validEnabledTeamIds(snapshot, selected);
    if (
      needsSave ||
      JSON.stringify(enabledTeamIds) !== JSON.stringify(selected)
    )
      await this.save(enabledTeamIds);

    for (const legacyPath of this.legacyPaths) {
      if (await preserveLegacyFile(legacyPath))
        await fs.rm(legacyPath, { force: true });
    }
    return AgentTeamCatalogSnapshotSchema.parse({
      ...snapshot,
      enabledTeamIds
    });
  }
}
