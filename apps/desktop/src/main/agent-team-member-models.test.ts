import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AgentTeamCatalogViewSchema,
  CommandEnvelopeSchema,
  DEFAULT_LONG_AGENT_TEAM_SETTINGS,
  DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS,
  createEnvelope,
  defaultBuiltinSubagentSettings,
  type AgentProviderRuntimeConfig,
  type AgentTeamCatalogSnapshot,
  type AgentTeamMemberModelInput
} from "@maomaoxiezuo/contracts";
import { AgentTeamConfigStore } from "./agent-team-config-store";
import { resolveAgentTeamRuntime } from "./agent-team-run-mode";
import { handleAgentTeamCommands } from "./ipc/agent-team-commands";
import { ModelNotFoundError } from "./model-config-errors";

let directory: string;
const target = {
  teamId: "team-one",
  parentAgentId: "long",
  memberId: "writer"
};
const models: AgentProviderRuntimeConfig[] = [
  { id: "deepseek", provider: "deepseek", api: "openai-completions" as const },
  { id: "gpt", provider: "openai", api: "openai-responses" as const },
  { id: "claude", provider: "anthropic", api: "anthropic-messages" as const }
].map((model) => ({
  ...model,
  label: model.id,
  modelId: `${model.id}-test`,
  baseUrl: "https://example.test/v1",
  apiKey: "invalid-model-key",
  reasoning: true,
  defaultThinkingLevel: model.id === "claude" ? "off" : "high",
  thinkingLevelOptions: ["low", "high"],
  temperatureOptions: [0.2, 0.7, 1]
}));
const members = ["writer", "planner", "reviewer"].map((id) => ({
  id,
  name: id,
  description: id,
  systemPrompt: "PRIVATE_MEMBER_PROMPT",
  enabled: true,
  agentMode: "pure-read" as const,
  modelMode: "inherit" as const
}));
function catalog(): AgentTeamCatalogSnapshot {
  return {
    enabledTeamIds: { long: "team-one" },
    builtinSubagents: defaultBuiltinSubagentSettings(),
    teams: ["team-one", "team-two"].map((id) => ({
      id,
      name: id,
      workspaceType: "long" as const,
      settings: {
        ...DEFAULT_LONG_AGENT_TEAM_SETTINGS,
        teams: DEFAULT_LONG_AGENT_TEAM_SETTINGS.teams.map((group) => ({
          ...group,
          subagents: structuredClone(members)
        }))
      }
    }))
  };
}
function harness(snapshot = catalog()) {
  const load = vi.fn(async () => structuredClone(snapshot));
  const resolveModel = vi.fn(async (id: string) =>
    models.find((model) => model.id === id)
  );
  const store = new AgentTeamConfigStore(directory, { load }, resolveModel);
  return { store, load, resolveModel };
}
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "member-models-test-"));
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe("team member model bindings", () => {
  it("inherits by default and independently resolves three provider models after restart", async () => {
    const { store, load, resolveModel } = harness();
    expect(
      (await store.resolve("long", "long")).every(
        (member) => member.modelMode === "inherit"
      )
    ).toBe(true);
    await Promise.all(
      models.map((model, index) =>
        store.setMemberModel({
          ...target,
          memberId: members[index]!.id,
          modelId: model.id
        })
      )
    );
    const restarted = new AgentTeamConfigStore(
      directory,
      { load },
      resolveModel
    );
    const run = await resolveAgentTeamRuntime(
      "team",
      { workspaceType: "long", parentAgentId: "long" },
      {
        resolveDefinitions: (...args) => restarted.resolve(...args),
        resolveModel
      }
    );
    expect(
      run.subagentDefinitions?.map((member) => [
        member.modelId,
        member.thinkingLevel,
        member.temperature
      ])
    ).toEqual([
      ["deepseek", "high", undefined],
      ["gpt", "high", undefined],
      ["claude", "off", 0.7]
    ]);
    expect(
      Object.values(run.subagentRuntimeConfigs).map((model) => model.api)
    ).toEqual(["openai-completions", "openai-responses", "anthropic-messages"]);
    expect(
      AgentTeamCatalogViewSchema.parse(await restarted.list())
        .memberModelBindings
    ).toHaveLength(3);
    const bytes = await readFile(
      join(directory, "config/agent-team-member-models.json"),
      "utf8"
    );
    expect(bytes).not.toMatch(
      /PRIVATE_MEMBER_PROMPT|apiKey|invalid-model-key|baseUrl/
    );
    await restarted.setMemberModel({ ...target, modelId: null });
    expect((await restarted.resolve("long", "long"))[0]).toMatchObject({
      modelMode: "inherit"
    });
    expect((await restarted.resolve("long", "long"))[0]).not.toHaveProperty(
      "modelId"
    );
    expect((await restarted.list()).memberModelBindings).toHaveLength(2);
  });

  it("isolates colliding member identities across teams and supports screenplay teams in novels", async () => {
    const { store } = harness();
    await store.setMemberModel({ ...target, modelId: "deepseek" });
    await store.setMemberModel({
      ...target,
      teamId: "team-two",
      modelId: "claude"
    });
    await store.setBookBinding({
      bookId: "multi-team",
      workspaceType: "long",
      teamIds: ["team-one", "team-two"]
    });
    const merged = await store.resolve("long", "long", "multi-team");
    expect(
      merged
        .filter((member) => member.id.startsWith("writer"))
        .map((member) => member.modelId)
    ).toEqual(["deepseek", "claude"]);
    expect(
      (await store.resolve("long", "long", "other-book"))[0]?.modelId
    ).toBe("deepseek");
    const snapshot = catalog();
    snapshot.teams = [
      {
        id: "script-team",
        name: "Script",
        workspaceType: "script",
        settings: {
          ...DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS,
          teams: DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS.teams.map((group) => ({
            ...group,
            subagents: structuredClone(members)
          }))
        }
      }
    ];
    snapshot.enabledTeamIds = { long: "script-team" };
    const script = harness(snapshot).store;
    await script.setEnabled({
      teamId: "script-team",
      enabled: true,
      workspaceType: "long"
    });
    await script.setMemberModel({
      ...target,
      teamId: "script-team",
      parentAgentId: "script",
      modelId: "gpt"
    });
    expect((await script.resolve("long", "long"))[0]?.modelId).toBe("gpt");
  });

  it("rejects unavailable models and members without replacing a valid selection", async () => {
    const { store, resolveModel } = harness();
    await store.setMemberModel({ ...target, modelId: "gpt" });
    await expect(
      store.setMemberModel({ ...target, modelId: "deleted" })
    ).rejects.toThrow("模型不可用");
    await expect(
      store.setMemberModel({ ...target, memberId: "missing", modelId: "gpt" })
    ).rejects.toThrow("成员不存在");
    expect((await store.list()).memberModelBindings?.[0]?.modelId).toBe("gpt");
    resolveModel.mockRejectedValue(new ModelNotFoundError());
    await expect(store.resolve("long", "long")).rejects.toThrow("重新选择模型");
    await store.setMemberModel({ ...target, modelId: null });
    expect((await store.resolve("long", "long"))[0]?.modelMode).toBe("inherit");
  });

  it("rejects a binding addressed to another main agent without changing the real member", async () => {
    const { store } = harness();
    await store.setMemberModel({ ...target, modelId: "gpt" });
    await expect(
      store.setMemberModel({
        ...target,
        parentAgentId: "script",
        modelId: "claude"
      })
    ).rejects.toThrow("成员不存在");
    expect((await store.resolve("long", "long"))[0]?.modelId).toBe("gpt");
    expect((await store.list()).memberModelBindings).toEqual([
      { ...target, modelId: "gpt", thinkingLevel: "high" }
    ]);
  });

  it("saves a validated batch atomically with normalized local run settings", async () => {
    const { store } = harness();
    await store.setMemberModels({
      bindings: [
        {
          ...target,
          modelId: "gpt",
          thinkingLevel: "off",
          temperature: 1
        },
        {
          ...target,
          memberId: "planner",
          modelId: "deepseek",
          thinkingLevel: "low"
        }
      ]
    });
    expect((await store.list()).memberModelBindings).toEqual([
      {
        ...target,
        modelId: "gpt",
        thinkingLevel: "off",
        temperature: 1
      },
      {
        ...target,
        memberId: "planner",
        modelId: "deepseek",
        thinkingLevel: "low"
      }
    ]);

    await expect(
      store.setMemberModels({
        bindings: [
          { ...target, modelId: "claude" },
          { ...target, memberId: "reviewer", modelId: "missing" }
        ]
      })
    ).rejects.toThrow("模型不可用");
    expect((await store.list()).memberModelBindings).toHaveLength(2);
  });

  it("falls back to current model defaults when persisted parameters stop being supported", async () => {
    const { store } = harness();
    await mkdir(join(directory, "config"), { recursive: true });
    await writeFile(
      join(directory, "config/agent-team-member-models.json"),
      JSON.stringify({
        version: 1,
        bindings: [
          { ...target, modelId: "gpt", thinkingLevel: "off", temperature: 0.3 }
        ]
      })
    );
    const member = (await store.resolve("long", "long"))[0];
    expect(member).toMatchObject({
      modelId: "gpt",
      modelMode: "custom",
      thinkingLevel: "high"
    });
    expect(member).not.toHaveProperty("temperature");
  });

  it("preserves cloud authority and validates the public command without leaking prompts or keys", async () => {
    const { store, load } = harness();
    const input: AgentTeamMemberModelInput = { ...target, modelId: "claude" };
    const command = CommandEnvelopeSchema.parse(
      createEnvelope("agentTeams.setMemberModel", input, { id: "set-model" })
    );
    const result = await handleAgentTeamCommands(
      {
        requireAgentTeamConfigStore: () => store,
        dialog: {} as Electron.Dialog,
        getDocumentsPath: () => directory,
        getMainWindow: () => undefined
      },
      command
    );
    expect(result?.status).toBe("accepted");
    expect(JSON.stringify(result)).not.toMatch(
      /systemPrompt|PRIVATE_MEMBER_PROMPT|apiKey|invalid-model-key/
    );
    expect(
      CommandEnvelopeSchema.safeParse({
        ...command,
        payload: { ...input, systemPrompt: "forged" }
      }).success
    ).toBe(false);
    load.mockRejectedValueOnce(Error("revoked"));
    await expect(store.resolve("long", "long")).rejects.toThrow("revoked");
    load.mockResolvedValue({ ...catalog(), teams: [], enabledTeamIds: {} });
    expect((await store.list()).memberModelBindings).toBeUndefined();
    await expect(store.setMemberModel(input)).rejects.toThrow("成员不存在");
  });

  it("fails explicitly for corrupt binding data instead of silently inheriting", async () => {
    const { store } = harness();
    await store.setMemberModel({ ...target, modelId: "gpt" });
    await writeFile(
      join(directory, "config/agent-team-member-models.json"),
      '{"version":1,"bindings":"invalid"}'
    );
    await expect(store.resolve("long", "long")).rejects.toThrow("绑定配置无效");
  });
});
