import { rejectLocalSkillCommand } from "./cloud-only-skill-policy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
  mkdir
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AgentTeamCatalogViewSchema,
  DEFAULT_LONG_AGENT_TEAM_SETTINGS,
  defaultBuiltinSubagentSettings,
  type AgentTeamCatalogSnapshot
} from "@maomaoxiezuo/contracts";
import { AgentTeamConfigStore } from "./agent-team-config-store";
import { MaomaoCloudTeamCatalog } from "./services/maomaoCloudTeamCatalog";
import { handleAgentTeamCommands } from "./ipc/agent-team-commands";
import { createEnvelope, CommandEnvelopeSchema } from "@maomaoxiezuo/contracts";

let directory: string;
const profile = {
  id: "team_cloud",
  name: "云端团队",
  workspaceType: "long" as const,
  settings: {
    ...DEFAULT_LONG_AGENT_TEAM_SETTINGS,
    teams: DEFAULT_LONG_AGENT_TEAM_SETTINGS.teams.map((group) => ({
      ...group,
      subagents: [
        {
          id: "cloud-writer",
          name: "写手",
          description: "负责写作",
          enabled: true,
          systemPrompt: "PRIVATE_CLOUD_PROMPT",
          agentMode: "standard" as const,
          modelMode: "inherit" as const
        }
      ]
    }))
  }
};
function snapshot(): AgentTeamCatalogSnapshot {
  return {
    enabledTeamIds: {},
    builtinSubagents: defaultBuiltinSubagentSettings(),
    teams: structuredClone([profile])
  };
}
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "cloud-team-test-"));
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe("cloud-only team authority", () => {
  it("migrates verified current defaults into identifiers and strips prompts at public IPC", async () => {
    await mkdir(join(directory, "config"));
    const configPath = join(directory, "config/agent-team-profiles.json");
    await writeFile(configPath, JSON.stringify({ version: 5, ...snapshot() }));
    await writeFile(
      join(directory, "config/long-agent-teams.json"),
      "old cache"
    );
    const load = vi.fn(async () => snapshot());
    const store = new AgentTeamConfigStore(directory, { load });
    const context = {
      requireAgentTeamConfigStore: () => store,
      dialog: {} as Electron.Dialog,
      getDocumentsPath: () => directory,
      getMainWindow: () => undefined
    };
    const result = await handleAgentTeamCommands(
      context,
      CommandEnvelopeSchema.parse(
        createEnvelope("agentTeams.list", {}, { id: "list" })
      )
    );
    expect(result?.status).toBe("accepted");
    expect(JSON.stringify(result)).not.toContain("systemPrompt");
    expect(JSON.stringify(result)).not.toContain("PRIVATE_CLOUD_PROMPT");
    const configFiles = await readdir(join(directory, "config"));
    expect(configFiles).toContain(".locks");
    expect(configFiles).toContain("agent-team-profiles.json");
    expect(
      configFiles.some((file) =>
        file.startsWith("long-agent-teams.json.legacy-")
      )
    ).toBe(true);
    expect(JSON.parse(await readFile(configPath, "utf8"))).toEqual({
      version: 6,
      storage: "cloud",
      enabledTeamIds: {}
    });
    const selected = await store.setEnabled({
      teamId: profile.id,
      enabled: true
    });
    expect(selected.enabledTeamIds.long).toBe(profile.id);
    expect(
      JSON.parse(await readFile(configPath, "utf8")).enabledTeamIds
    ).toEqual({ long: profile.id });
    expect(
      (await store.resolve("long", "long")).map((member) => member.systemPrompt)
    ).toEqual(["PRIVATE_CLOUD_PROMPT"]);
    await store.setEnabled({ teamId: profile.id, enabled: false });
    expect(
      (await new AgentTeamConfigStore(directory, { load }).list())
        .enabledTeamIds
    ).toEqual({});
  });

  it("shows updated cloud teams and keeps older local edits in an inert recovery file", async () => {
    await mkdir(join(directory, "config"));
    const path = join(directory, "config/agent-team-profiles.json");
    const local = snapshot();
    local.teams[0]!.name = "尚未上传的修改";
    const bytes = JSON.stringify({ version: 5, ...local });
    await writeFile(path, bytes);
    const updatedCloud = snapshot();
    updatedCloud.teams[0]!.name = "云端更新的团队";
    updatedCloud.teams[0]!.settings.teams[0]!.subagents[0]!.systemPrompt =
      "UPDATED_CLOUD_PROMPT";
    const store = new AgentTeamConfigStore(directory, {
      load: async () => updatedCloud
    });
    const loaded = await store.list();
    expect(loaded.teams[0]?.name).toBe("云端更新的团队");
    expect(loaded.teams[0]?.settings.teams[0]?.subagents[0]?.systemPrompt).toBe(
      "UPDATED_CLOUD_PROMPT"
    );
    const activeReferences = JSON.parse(await readFile(path, "utf8")) as {
      storage: string;
      enabledTeamIds: Record<string, string>;
    };
    expect(activeReferences).toEqual({
      version: 6,
      storage: "cloud",
      enabledTeamIds: {}
    });
    const files = await readdir(join(directory, "config"));
    const legacyFile = files.find((file) =>
      file.startsWith("agent-team-profiles.json.legacy-")
    );
    expect(legacyFile).toBeDefined();
    expect(await readFile(join(directory, "config", legacyFile!), "utf8")).toBe(
      bytes
    );

    const restarted = new AgentTeamConfigStore(directory, {
      load: async () => updatedCloud
    });
    expect((await restarted.list()).teams).toEqual(updatedCloud.teams);
    expect(await readFile(join(directory, "config", legacyFile!), "utf8")).toBe(
      bytes
    );
  });

  it("preserves legacy config without permitting offline prompt fallback", async () => {
    await mkdir(join(directory, "config"));
    const path = join(directory, "config/agent-team-profiles.json");
    const local = snapshot();
    local.teams[0]!.name = "尚未上传的修改";
    const bytes = JSON.stringify({ version: 5, ...local });
    await writeFile(path, bytes);
    const offline = new AgentTeamConfigStore(directory, {
      load: async () => {
        throw Error("offline");
      }
    });
    await expect(offline.resolve("long", "long")).rejects.toThrow("offline");
    expect(await readFile(path, "utf8")).toBe(bytes);
  });

  it("archives unreadable local data and still loads the authorized cloud catalog", async () => {
    await mkdir(join(directory, "config"));
    const path = join(directory, "config/agent-team-profiles.json");
    const bytes = "not-json";
    await writeFile(path, bytes);
    const store = new AgentTeamConfigStore(directory, {
      load: async () => snapshot()
    });

    expect((await store.list()).teams).toEqual(snapshot().teams);
    const files = await readdir(join(directory, "config"));
    const legacyFile = files.find((file) =>
      file.startsWith("agent-team-profiles.json.legacy-")
    );
    expect(legacyFile).toBeDefined();
    expect(await readFile(join(directory, "config", legacyFile!), "utf8")).toBe(
      bytes
    );
  });

  it("fails closed when authority disappears after an earlier successful run", async () => {
    const load = vi.fn(async () => snapshot());
    const store = new AgentTeamConfigStore(directory, { load });
    await store.setEnabled({ teamId: profile.id, enabled: true });
    expect(await store.resolve("long", "long")).toHaveLength(1);
    load.mockRejectedValueOnce(Error("revoked"));
    await expect(store.resolve("long", "long")).rejects.toThrow("revoked");
    expect(
      await readFile(join(directory, "config/agent-team-profiles.json"), "utf8")
    ).not.toContain("PRIVATE_CLOUD_PROMPT");
    load.mockResolvedValue({ ...snapshot(), teams: [] });
    expect(await store.resolve("long", "long")).toEqual([]);
  });

  it("rejects local skill installation through a forged generic catalog command", () => {
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "catalog.chooseLibraryPackageSource",
        { domain: "skill", sourceKind: "zip" },
        { id: "skill-import" }
      )
    );
    expect(rejectLocalSkillCommand(command)?.status).toBe("rejected");
    const material = CommandEnvelopeSchema.parse(
      createEnvelope(
        "catalog.chooseLibraryPackageSource",
        { domain: "material", sourceKind: "zip" },
        { id: "material-import" }
      )
    );
    expect(rejectLocalSkillCommand(material)).toBeUndefined();
  });

  it("rejects skill-library structure writes from the local utility", () => {
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "catalog.applyLibraryStructure",
        {
          domain: "skill",
          requestId: "request_skill_structure",
          baseVersion: "a".repeat(64),
          summary: "Delete a local skill entry",
          operations: [
            {
              action: "delete-entries",
              libraryId: "skill_library",
              entryIds: ["skill_entry"]
            }
          ]
        },
        { id: "skill-structure" }
      )
    );
    expect(rejectLocalSkillCommand(command)?.status).toBe("rejected");
  });

  it("blocks body mutations, import and export before opening a file dialog", async () => {
    const store = new AgentTeamConfigStore(directory, {
      load: async () => snapshot()
    });
    await expect(store.installProfile(profile)).rejects.toThrow("云端");
    await expect(
      store.save({ teamId: profile.id, settings: profile.settings })
    ).rejects.toThrow("云端");
    await expect(
      store.create({ name: "本地", workspaceType: "long" })
    ).rejects.toThrow("云端");
    const dialog = { showSaveDialog: vi.fn(), showOpenDialog: vi.fn() };
    for (const type of [
      "agentTeams.exportPackage",
      "agentTeams.installPackage"
    ] as const) {
      const result = await handleAgentTeamCommands(
        {
          requireAgentTeamConfigStore: () => store,
          dialog: dialog as unknown as Electron.Dialog,
          getMainWindow: () => undefined,
          getDocumentsPath: () => directory
        },
        CommandEnvelopeSchema.parse(
          createEnvelope(
            type,
            type === "agentTeams.exportPackage" ? { teamId: profile.id } : {},
            { id: "export" }
          )
        )
      );
      expect(result?.status).toBe("rejected");
    }
    expect(dialog.showSaveDialog).not.toHaveBeenCalled();
    expect(dialog.showOpenDialog).not.toHaveBeenCalled();
    expect(
      JSON.stringify(AgentTeamCatalogViewSchema.parse(snapshot()))
    ).not.toContain("PRIVATE_CLOUD_PROMPT");
  });

  it("loads only individually authorized native teams and rejects a mismatched identity", async () => {
    const defaults = {
      format: "maomao-writing-defaults",
      version: 1,
      enabledTeamIds: {},
      builtinSubagents: defaultBuiltinSubagentSettings(),
      teams: [{ skillId: "team-skill", teamId: profile.id }]
    };
    const items = [
      { skillId: "maomao-writing-defaults", tags: [] },
      { skillId: "team-skill", tags: ["maomao-agent-team-v1"] }
    ];
    const readPrivateResource = vi.fn(async (id: string) =>
      JSON.stringify(
        id === "maomao-writing-defaults"
          ? defaults
          : { format: "maomao-cloud-agent-team", version: 1, profile }
      )
    );
    const syncCatalog = vi.fn(
      async () =>
        ({
          items,
          skills: items
        }) as unknown as import("@maomaoxiezuo/contracts").CloudSkillCatalog
    );
    const service = new MaomaoCloudTeamCatalog({
      syncCatalog,
      readPrivateResource
    });
    expect((await service.load()).teams).toHaveLength(1);
    items.pop();
    readPrivateResource.mockClear();
    expect((await service.load()).teams).toEqual([]);
    expect(readPrivateResource).toHaveBeenCalledTimes(1);
    items.push({ skillId: "team-skill", tags: ["maomao-agent-team-v1"] });
    defaults.teams[0]!.teamId = "different-team";
    await expect(service.load()).rejects.toThrow("身份校验");
    syncCatalog.mockRejectedValueOnce(Error("offline"));
    await expect(service.load()).rejects.toThrow("offline");
  });
});
