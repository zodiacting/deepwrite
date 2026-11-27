import {
  DEFAULT_AGENT_TEAM_SETTINGS,
  DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS,
  type AgentTeamCatalogSnapshot,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "../stores/settingsStore";
import { useAgentTeamCatalogCoordinator } from "./useAgentTeamCatalogCoordinator";

function deferred<Value>() {
  let resolve!: (value: Value) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function catalog(enabledShort: string | undefined): AgentTeamCatalogSnapshot {
  const team = (id: string) => ({
    id,
    name: id,
    workspaceType: "short" as const,
    settings: DEFAULT_AGENT_TEAM_SETTINGS
  });
  return {
    enabledTeamIds: enabledShort ? { short: enabledShort } : {},
    builtinSubagents: { skill: { enabled: true, description: "" } },
    teams: [team("team_a"), team("team_b")]
  } as unknown as AgentTeamCatalogSnapshot;
}

function harness(initial = catalog("team_a")) {
  setActivePinia(createPinia());
  const settingsStore = useSettingsStore();
  settingsStore.markLoaded("agentTeams", initial);
  const agentTeams = {
    install: vi.fn(),
    setEnabled: vi.fn(),
    setMemberModel: vi.fn(),
    setMemberModels: vi.fn(),
    list: vi.fn(async () => initial)
  };
  const notifications = {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  };
  const coordinator = useAgentTeamCatalogCoordinator({
    api: () => ({ agentTeams }) as unknown as MaomaoxiezuoApi,
    settingsStore,
    notifications
  });
  return { agentTeams, coordinator, notifications, settingsStore };
}

describe("useAgentTeamCatalogCoordinator.setAgentTeamMemberModel", () => {
  const input = {
    teamId: "team_a",
    parentAgentId: "short",
    memberId: "writer",
    modelId: "model-gpt"
  };

  it("previews selections immediately, keeps unrelated controls enabled, and ignores stale replies", async () => {
    const initial = catalog("team_a");
    const { agentTeams, coordinator, settingsStore } = harness(initial);
    const first = deferred<AgentTeamCatalogSnapshot>();
    const second = deferred<AgentTeamCatalogSnapshot>();
    agentTeams.setMemberModel
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const pendingFirst = coordinator.setAgentTeamMemberModel(input);
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual([
      input
    ]);
    expect(settingsStore.agentTeamSaving).toBe(false);
    const newer = { ...input, modelId: "model-claude" };
    const pendingSecond = coordinator.setAgentTeamMemberModel(newer);
    second.resolve({ ...initial, memberModelBindings: [newer] });
    await pendingSecond;
    first.resolve({ ...initial, memberModelBindings: [input] });
    await pendingFirst;
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual([
      newer
    ]);
    expect(agentTeams.setMemberModel).toHaveBeenLastCalledWith(newer);
  });

  it("returns to inheritance and restores the authoritative selection after failure", async () => {
    const initial = { ...catalog("team_a"), memberModelBindings: [input] };
    const { agentTeams, coordinator, settingsStore, notifications } =
      harness(initial);
    agentTeams.setMemberModel.mockRejectedValueOnce(Error("model unavailable"));
    const pending = coordinator.setAgentTeamMemberModel({
      ...input,
      modelId: null
    });
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual([]);
    await pending;
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual([
      input
    ]);
    expect(notifications.error).toHaveBeenCalledOnce();
    expect(agentTeams.list).toHaveBeenCalledOnce();
    expect(settingsStore.agentTeamSaving).toBe(false);
  });

  it("keeps a newer member selection when an older team switch fails", async () => {
    const initial = catalog("team_a");
    const { agentTeams, coordinator, settingsStore } = harness(initial);
    const first = deferred<AgentTeamCatalogSnapshot>();
    agentTeams.setEnabled.mockReturnValueOnce(first.promise);
    const switchPending = coordinator.setAgentTeamEnabled({
      teamId: "team_b",
      enabled: true
    });
    agentTeams.setMemberModel.mockResolvedValueOnce({
      ...initial,
      memberModelBindings: [input]
    });
    await coordinator.setAgentTeamMemberModel(input);
    first.reject(Error("switch failed"));
    await switchPending;
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual([
      input
    ]);
    expect(agentTeams.list).not.toHaveBeenCalled();
  });
});

describe("useAgentTeamCatalogCoordinator.setAgentTeamMemberModels", () => {
  const inputs = [
    {
      teamId: "team_a",
      parentAgentId: "short",
      memberId: "writer",
      modelId: "model-writer",
      thinkingLevel: "off" as const,
      temperature: 0.7
    },
    {
      teamId: "team_a",
      parentAgentId: "short",
      memberId: "reviewer",
      modelId: "model-reasoner",
      thinkingLevel: "high" as const
    }
  ];

  it("applies one optimistic batch without raising page saving and ignores stale replies", async () => {
    const initial = catalog("team_a");
    const { agentTeams, coordinator, settingsStore, notifications } =
      harness(initial);
    const response = deferred<AgentTeamCatalogSnapshot>();
    agentTeams.setMemberModels.mockReturnValueOnce(response.promise);
    const pending = coordinator.setAgentTeamMemberModels(inputs);
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual(inputs);
    expect(settingsStore.agentTeamSaving).toBe(false);
    expect(agentTeams.setMemberModels).toHaveBeenCalledWith({
      bindings: inputs
    });
    const newer = { ...inputs[0]!, modelId: "newer" };
    agentTeams.setMemberModel.mockResolvedValueOnce({
      ...initial,
      memberModelBindings: [newer]
    });
    await coordinator.setAgentTeamMemberModel(newer);
    response.resolve({ ...initial, memberModelBindings: inputs });
    await pending;
    expect(
      settingsStore.agentTeamCatalog?.memberModelBindings?.[0]?.modelId
    ).toBe("newer");
    expect(notifications.success).toHaveBeenCalledOnce();
    expect(settingsStore.agentTeamSaving).toBe(false);
  });

  it("restores the authoritative catalog after an atomic batch failure", async () => {
    const initial = { ...catalog("team_a"), memberModelBindings: [inputs[0]!] };
    const { agentTeams, coordinator, settingsStore, notifications } =
      harness(initial);
    agentTeams.setMemberModels.mockRejectedValueOnce(
      Error("invalid model option")
    );
    await coordinator.setAgentTeamMemberModels([
      { ...inputs[0]!, modelId: "temporary" },
      inputs[1]!
    ]);
    expect(settingsStore.agentTeamCatalog?.memberModelBindings).toEqual([
      inputs[0]
    ]);
    expect(notifications.error).toHaveBeenCalledOnce();
    expect(agentTeams.list).toHaveBeenCalledOnce();
    expect(settingsStore.agentTeamSaving).toBe(false);
  });
});

describe("useAgentTeamCatalogCoordinator.setAgentTeamEnabled", () => {
  it("previews the requested novel slot without changing the screenplay slot", async () => {
    const initial = catalog(undefined);
    initial.teams.push({
      id: "drama",
      name: "短剧团队",
      workspaceType: "script",
      settings: DEFAULT_SCRIPT_AGENT_TEAM_SETTINGS
    });
    initial.enabledTeamIds = { script: "drama" };
    const { agentTeams, coordinator, settingsStore } = harness(initial);
    const reply = deferred<AgentTeamCatalogSnapshot>();
    agentTeams.setEnabled.mockReturnValue(reply.promise);
    const pending = coordinator.setAgentTeamEnabled({
      teamId: "drama",
      enabled: true,
      workspaceType: "long"
    });
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({
      long: "drama",
      script: "drama"
    });
    expect(settingsStore.agentTeamSaving).toBe(false);
    const settled = {
      ...initial,
      enabledTeamIds: { long: "drama", script: "drama" }
    };
    reply.resolve(settled);
    await pending;
    expect(agentTeams.setEnabled).toHaveBeenCalledWith({
      teamId: "drama",
      enabled: true,
      workspaceType: "long"
    });
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual(
      settled.enabledTeamIds
    );
  });

  it("shows the switch at once and never raises the page-wide saving flag", async () => {
    const { agentTeams, coordinator, settingsStore } = harness();
    const reply = deferred<AgentTeamCatalogSnapshot>();
    agentTeams.setEnabled.mockReturnValue(reply.promise);

    const pending = coordinator.setAgentTeamEnabled({
      teamId: "team_b",
      enabled: true
    });

    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({
      short: "team_b"
    });
    expect(settingsStore.agentTeamSaving).toBe(false);

    reply.resolve(catalog("team_b"));
    await pending;
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({
      short: "team_b"
    });
    expect(settingsStore.agentTeamSaving).toBe(false);
  });

  it("restores Main's catalog and reports the error when the change is rejected", async () => {
    const { agentTeams, coordinator, notifications, settingsStore } = harness();
    agentTeams.setEnabled.mockRejectedValue(new Error("disk full"));

    await coordinator.setAgentTeamEnabled({ teamId: "team_b", enabled: true });

    expect(notifications.error).toHaveBeenCalledOnce();
    expect(notifications.success).not.toHaveBeenCalled();
    expect(agentTeams.list).toHaveBeenCalledOnce();
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({
      short: "team_a"
    });
  });

  it("applies only the newest reply when switches overlap", async () => {
    const { agentTeams, coordinator, settingsStore } = harness();
    const first = deferred<AgentTeamCatalogSnapshot>();
    const second = deferred<AgentTeamCatalogSnapshot>();
    agentTeams.setEnabled
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const one = coordinator.setAgentTeamEnabled({
      teamId: "team_b",
      enabled: true
    });
    const two = coordinator.setAgentTeamEnabled({
      teamId: "team_b",
      enabled: false
    });
    // The stale reply (team_b enabled) must not overwrite the newer choice.
    first.resolve(catalog("team_b"));
    await one;
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({});

    second.resolve(catalog(undefined));
    await two;
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({});
  });

  it("ignores a switch while an explicit save is running", async () => {
    const { agentTeams, coordinator, settingsStore } = harness();
    settingsStore.agentTeamSaving = true;

    await coordinator.setAgentTeamEnabled({ teamId: "team_b", enabled: true });

    expect(agentTeams.setEnabled).not.toHaveBeenCalled();
    expect(settingsStore.agentTeamCatalog?.enabledTeamIds).toEqual({
      short: "team_a"
    });
  });
});

describe("useAgentTeamCatalogCoordinator.installAgentTeam", () => {
  it("prevents duplicate imports while leaving unrelated controls available", async () => {
    const { agentTeams, coordinator, settingsStore, notifications } = harness();
    const reply = deferred<{ status: "canceled" }>();
    agentTeams.install.mockReturnValue(reply.promise);
    const before = settingsStore.agentTeamCatalog;

    const pending = coordinator.installAgentTeam();
    expect(settingsStore.agentTeamInstalling).toBe(true);
    expect(settingsStore.agentTeamSaving).toBe(false);
    await coordinator.installAgentTeam();
    expect(agentTeams.install).toHaveBeenCalledOnce();

    reply.resolve({ status: "canceled" });
    await pending;
    expect(settingsStore.agentTeamInstalling).toBe(false);
    expect(settingsStore.agentTeamCatalog).toBe(before);
    expect(notifications.success).not.toHaveBeenCalled();
    expect(notifications.error).not.toHaveBeenCalled();
  });

  it("shows validated Main error details without changing the catalog", async () => {
    const { agentTeams, coordinator, settingsStore, notifications } = harness();
    const before = settingsStore.agentTeamCatalog;
    agentTeams.install.mockRejectedValue({
      code: "agent_teams.install_failed",
      message: "智能体团队 JSON 配置无效：name",
      details: { kind: "Error" }
    });

    await coordinator.installAgentTeam();

    expect(notifications.error).toHaveBeenCalledWith(
      "导入智能体团队失败。 智能体团队 JSON 配置无效：name"
    );
    expect(notifications.success).not.toHaveBeenCalled();
    expect(settingsStore.agentTeamInstalling).toBe(false);
    expect(settingsStore.agentTeamCatalog).toBe(before);
  });
});
