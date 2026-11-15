import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { ipcMain, type BrowserWindow } from "electron";
import {
  CommandEnvelopeSchema,
  DEFAULT_LONG_AGENT_TEAM_SETTINGS,
  DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS,
  IPC_COMMAND_CHANNEL,
  type AgentProviderRuntimeConfig,
  defaultBuiltinSubagentSettings
} from "@maomaoxiezuo/contracts";
import { AgentTeamConfigStore } from "../../src/main/agent-team-config-store";
import { MaomaoCloudTeamCatalog } from "../../src/main/services/maomaoCloudTeamCatalog";
import { MaomaoCloudSkillService } from "../../src/main/services/maomaoCloudSkillService";
import { maomaoAuthService } from "../../src/main/services/maomaoAuthService";
import { handleAgentTeamCommands } from "../../src/main/ipc/agent-team-commands";
import { createZip } from "../../src/main/zip-writer";
import { cloudSkillDigest } from "../../src/main/services/maomaoCloudSkillArchive";
import { resolveAgentTeamRuntime } from "../../src/main/agent-team-run-mode";

/** Real sandbox Preload → Main → authorized HTTP → in-memory native team resolution. */
export async function runCloudAgentTeamSmoke(
  window: BrowserWindow,
  profileRoot: string
) {
  const profile = {
    id: "team-smoke",
    name: "云端烟测团队",
    workspaceType: "long",
    settings: {
      ...DEFAULT_LONG_AGENT_TEAM_SETTINGS,
      teams: DEFAULT_LONG_AGENT_TEAM_SETTINGS.teams.map((group) => ({
        ...group,
        subagents: [
          {
            id: "smoke-writer",
            name: "写手",
            description: "撰写章节",
            enabled: true,
            systemPrompt: "PRIVATE_NATIVE_TEAM_PROMPT",
            agentMode: "standard",
            modelMode: "inherit"
          }
        ]
      }))
    }
  };
  const scriptProfile = {
    ...profile,
    id: "script-team-smoke",
    name: "短剧烟测团队",
    workspaceType: "script",
    settings: {
      ...DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS,
      parallelSubagents: true,
      teams: DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS.teams.map((group) => ({
        ...group,
        subagents: [
          { ...profile.settings.teams[0]!.subagents[0]!, id: "drama-writer" }
        ]
      }))
    }
  };
  const defaults = {
    format: "maomao-writing-defaults",
    version: 1,
    enabledTeamIds: {},
    builtinSubagents: defaultBuiltinSubagentSettings(),
    teams: [
      { skillId: "native-team", teamId: profile.id },
      { skillId: "script-team", teamId: scriptProfile.id }
    ]
  };
  const item = (id: string) => ({
    skillId: id,
    slug: id,
    name: id,
    summary: "隔离测试",
    tags: id.endsWith("-team") ? ["maomao-agent-team-v1"] : [],
    status: "published",
    enabledClients: ["maomaoxiezuo"],
    defaultChannel: "stable",
    latestByChannel: { stable: "1.0.0" }
  });
  const packages = new Map<string, { name: string; value: unknown }>([
    ["maomao-writing-defaults", { name: "defaults.json", value: defaults }],
    [
      "native-team",
      {
        name: "agent-team.json",
        value: { format: "maomao-cloud-agent-team", version: 1, profile }
      }
    ],
    [
      "script-team",
      {
        name: "agent-team.json",
        value: {
          format: "maomao-cloud-agent-team",
          version: 1,
          profile: scriptProfile
        }
      }
    ]
  ]);
  let revoked = false;
  const server = createServer(async (request, response) => {
    assert.equal(
      request.headers.authorization,
      "Bearer invalid-native-smoke-token"
    );
    if (revoked) {
      response.writeHead(403).end();
      return;
    }
    const url = new URL(request.url!, "http://example.test");
    response.setHeader("Content-Type", "application/json");
    if (url.pathname.endsWith("/catalog")) {
      response.end(JSON.stringify({ items: [...packages.keys()].map(item) }));
      return;
    }
    let id: string;
    if (url.pathname.endsWith("/resolve")) {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString());
      assert.equal(body.client, "maomaoxiezuo");
      id = body.skillId;
    } else {
      id = url.pathname.split("/").at(-2)!;
      assert.equal(url.searchParams.get("client"), "maomaoxiezuo");
    }
    const source = packages.get(id);
    assert(source);
    const bytes = createZip([
      {
        name: "SKILL.md",
        data: Buffer.from("# 隔离测试\n\n只用于云端配置读取。")
      },
      { name: source.name, data: Buffer.from(JSON.stringify(source.value)) }
    ]);
    if (url.pathname.endsWith("/resolve"))
      response.end(
        JSON.stringify({
          skillId: id,
          channel: "stable",
          resolvedVersion: "1.0.0",
          artifactUrl: `/api/desktop/skills/artifacts/${id}/1.0.0`,
          checksum: cloudSkillDigest(bytes),
          manifest: {
            entry: "SKILL.md",
            assets: [source.name],
            remoteDependencies: []
          },
          catalog: item(id)
        })
      );
    else {
      response.setHeader("Content-Type", "application/zip");
      response.end(bytes);
    }
  });
  const previousCredential = maomaoAuthService.getBootstrapCredential;
  try {
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    const address = server.address();
    assert(address && typeof address !== "string");
    maomaoAuthService.getBootstrapCredential = async () => ({
      baseUrl: `http://127.0.0.1:${address.port}`,
      accessToken: "invalid-native-smoke-token"
    });
    const root = join(profileRoot, "native-team-test");
    const cloud = new MaomaoCloudSkillService({
      userData: root,
      appVersion: () => "1.6.3"
    });
    const memberModel: AgentProviderRuntimeConfig = {
      id: "smoke-gpt",
      label: "Smoke GPT",
      provider: "openai",
      api: "openai-responses",
      modelId: "smoke-model",
      baseUrl: "https://example.test/v1",
      apiKey: "invalid-member-key",
      reasoning: true,
      defaultThinkingLevel: "low",
      thinkingLevelOptions: ["low", "high"],
      temperatureOptions: [0.2, 0.7, 1]
    };
    const resolveMemberModel = async (id: string) =>
      id === memberModel.id ? memberModel : undefined;
    const store = new AgentTeamConfigStore(
      root,
      new MaomaoCloudTeamCatalog(cloud),
      resolveMemberModel
    );
    ipcMain.handle(IPC_COMMAND_CHANNEL, async (_event, raw) =>
      handleAgentTeamCommands(
        {
          requireAgentTeamConfigStore: () => store,
          dialog: {
            showSaveDialog: () => {
              throw Error("Download dialog must not open");
            },
            showOpenDialog: () => {
              throw Error("Install dialog must not open");
            }
          } as unknown as Electron.Dialog,
          getMainWindow: () => window,
          getDocumentsPath: () => root
        },
        CommandEnvelopeSchema.parse(raw)
      )
    );
    const evaluate = (source: string) =>
      window.webContents.executeJavaScript(source);
    const publicCatalog = await evaluate(
      "window.maomaoxiezuo.agentTeams.list()"
    );
    assert.equal(publicCatalog.teams.length, 2);
    assert.ok(
      !JSON.stringify(publicCatalog).includes("PRIVATE_NATIVE_TEAM_PROMPT")
    );
    assert.ok(!JSON.stringify(publicCatalog).includes("systemPrompt"));
    await evaluate(
      "window.maomaoxiezuo.agentTeams.setEnabled({teamId:'team-smoke',enabled:true})"
    );
    assert.equal(
      (await store.resolve("long", "long"))[0]?.systemPrompt,
      "PRIVATE_NATIVE_TEAM_PROMPT"
    );
    const direct = await evaluate(
      "window.maomaoxiezuo.agentTeams.setEnabled({teamId:'script-team-smoke',enabled:true,workspaceType:'long'})"
    );
    assert.equal(direct.enabledTeamIds.long, scriptProfile.id);
    assert.equal(direct.bookBindings, undefined);
    assert.equal(
      (await store.resolve("long", "long", "unbound-novel"))[0]?.id,
      "drama-writer"
    );
    await evaluate(
      "window.maomaoxiezuo.agentTeams.setEnabled({teamId:'script-team-smoke',enabled:true})"
    );
    await evaluate(
      "window.maomaoxiezuo.agentTeams.setEnabled({teamId:'script-team-smoke',enabled:false,workspaceType:'long'})"
    );
    assert.equal((await store.list()).enabledTeamIds.script, scriptProfile.id);
    assert.deepEqual(await store.resolve("long", "long", "unbound-novel"), []);
    await evaluate(
      "window.maomaoxiezuo.agentTeams.setEnabled({teamId:'team-smoke',enabled:true})"
    );
    const linked = await evaluate(
      "window.maomaoxiezuo.agentTeams.setBookBinding({bookId:'novel-adaptation',workspaceType:'long',teamIds:['script-team-smoke']})"
    );
    assert.deepEqual(linked.bookBindings, {
      "novel-adaptation": [scriptProfile.id]
    });
    assert.ok(!JSON.stringify(linked).includes("systemPrompt"));
    const memberSelection = await evaluate(
      "window.maomaoxiezuo.agentTeams.setMemberModel({teamId:'script-team-smoke',parentAgentId:'script',memberId:'drama-writer',modelId:'smoke-gpt'})"
    );
    assert.deepEqual(memberSelection.memberModelBindings, [
      {
        teamId: scriptProfile.id,
        parentAgentId: "script",
        memberId: "drama-writer",
        modelId: memberModel.id
      }
    ]);
    assert.ok(
      !JSON.stringify(memberSelection).includes("PRIVATE_NATIVE_TEAM_PROMPT")
    );
    assert.ok(!JSON.stringify(memberSelection).includes("invalid-member-key"));
    const reopened = new AgentTeamConfigStore(
      root,
      new MaomaoCloudTeamCatalog(cloud),
      resolveMemberModel
    );
    assert.equal(
      (await reopened.resolve("long", "long", "novel-adaptation"))[0]?.modelId,
      memberModel.id
    );
    const runtime = await resolveAgentTeamRuntime(
      "team",
      {
        workspaceType: "long",
        parentAgentId: "long",
        bookId: "novel-adaptation"
      },
      {
        resolveDefinitions: (...args) => store.resolve(...args),
        resolveParallelSubagents: (...args) =>
          store.parallelSubagentsEnabled(...args),
        resolveModel: resolveMemberModel
      }
    );
    assert.deepEqual(
      runtime.subagentDefinitions?.map((member) => member.id),
      ["drama-writer"]
    );
    assert.equal(runtime.parallelSubagents, true);
    assert.equal(
      runtime.subagentRuntimeConfigs[memberModel.id]?.api,
      "openai-responses"
    );
    const modelFile = await readFile(
      join(root, "config/agent-team-member-models.json"),
      "utf8"
    );
    assert.ok(
      !/PRIVATE_NATIVE_TEAM_PROMPT|apiKey|invalid-member-key|baseUrl/.test(
        modelFile
      )
    );
    const cleared = await evaluate(
      "window.maomaoxiezuo.agentTeams.setMemberModel({teamId:'script-team-smoke',parentAgentId:'script',memberId:'drama-writer',modelId:null})"
    );
    assert.equal(cleared.memberModelBindings, undefined);
    assert.equal(
      (await store.resolve("long", "long", "novel-adaptation"))[0]?.modelMode,
      "inherit"
    );
    assert.equal(
      (await store.resolve("long", "long", "other-novel"))[0]?.id,
      "smoke-writer"
    );
    assert.equal(
      await evaluate(
        "window.maomaoxiezuo.agentTeams.download({teamId:'team-smoke'}).then(()=>false,()=>true)"
      ),
      true
    );
    assert.equal(
      await evaluate(
        "window.maomaoxiezuo.agentTeams.install().then(()=>false,()=>true)"
      ),
      true
    );
    const stored = JSON.parse(
      await readFile(join(root, "config/agent-team-profiles.json"), "utf8")
    );
    assert.deepEqual(stored, {
      version: 6,
      storage: "cloud",
      enabledTeamIds: { long: "team-smoke", script: "script-team-smoke" }
    });
    assert.deepEqual(await readdir(root), ["config"]);
    revoked = true;
    assert.equal(
      await evaluate(
        "window.maomaoxiezuo.agentTeams.list().then(()=>false,()=>true)"
      ),
      true
    );
    await assert.rejects(store.resolve("long", "long"), /HTTP 403/);
    await assert.rejects(
      store.resolve("long", "long", "novel-adaptation"),
      /HTTP 403/
    );
    revoked = false;
    await evaluate(
      "window.maomaoxiezuo.agentTeams.setBookBinding({bookId:'novel-adaptation',workspaceType:'long',teamIds:[]})"
    );
    assert.equal(
      (await store.resolve("long", "long", "novel-adaptation"))[0]?.id,
      "smoke-writer"
    );
    console.log("MAOMAOXIEZUO_CLOUD_TEAMS_SMOKE_OK");
  } finally {
    ipcMain.removeHandler(IPC_COMMAND_CHANNEL);
    maomaoAuthService.getBootstrapCredential = previousCredential;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
