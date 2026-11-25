import { beforeEach, describe, expect, it, vi } from "vitest";

const message = {
  id: "user-fixture",
  role: "user" as const,
  content: "测试片段",
  createdAt: "2026-11-19T00:00:00.000Z"
};
const record = (sessionId: string, ids?: string[]) => ({
  sessionId,
  messages: [message],
  draft: "",
  approvalMode: "request-approval" as const,
  temperature: 0.7,
  createdAt: message.createdAt,
  updatedAt: message.createdAt,
  ...(ids ? { selectedCloudSkillIds: ids } : {})
});
async function modules() {
  const { useAgentConversation } = await import("./useAgentConversation");
  const selection = await import("../stores/cloudSkillSelection");
  return { useAgentConversation, ...selection };
}
beforeEach(() => vi.resetModules());

describe("conversation supplemental skill choices", () => {
  it("saves ID-only choices through the journal, survives restart, and persists cancellation", async () => {
    let api = await modules();
    const changed = vi.fn();
    const first = api.useAgentConversation({
      api: () => undefined,
      initialMessages: [message],
      onPersistenceChange: changed
    });
    const sessionId = first.sessionId.value;
    api.selectCloudSkills(sessionId, [
      "screenwriter",
      "reviewer",
      "screenwriter"
    ]);
    expect(changed).toHaveBeenCalled();
    const changes = first.capturePersistenceChanges();
    expect(changes.conversations[0]?.metadata.selectedCloudSkillIds).toEqual([
      "screenwriter",
      "reviewer"
    ]);
    const snapshot = first.capturePersistenceSnapshot();
    expect(JSON.stringify(snapshot)).not.toMatch(
      /systemPrompt|authorization|content.*method/i
    );
    first.dispose();

    vi.resetModules();
    api = await modules();
    const restored = api.useAgentConversation({
      api: () => undefined,
      initialPersistenceSnapshot: snapshot
    });
    expect(api.selectedCloudSkillIds(restored.sessionId.value)).toEqual([
      "screenwriter",
      "reviewer"
    ]);
    restored.initializePersistenceBaseline();
    api.selectCloudSkills(sessionId, []);
    expect(
      restored.capturePersistenceChanges().conversations[0]?.metadata
        .selectedCloudSkillIds
    ).toEqual([]);
    restored.newConversation();
    expect(api.selectedCloudSkillIds(restored.sessionId.value)).toEqual([]);
    expect(restored.selectConversation(sessionId)).toBe(true);
    expect(api.selectedCloudSkillIds(sessionId)).toEqual([]);
    restored.dispose();
  });

  it.each(["snapshot", "history"])(
    "hydrates %s choices and preserves a local cancellation against a late restore",
    async (format) => {
      const api = await modules();
      const controller = api.useAgentConversation({ api: () => undefined });
      const stored = record(`hydrated-${format}`, ["reviewer"]);
      // A user cancellation can happen before asynchronous history restoration.
      api.selectCloudSkills(stored.sessionId, []);
      const result =
        format === "snapshot"
          ? await controller.restorePersistenceSnapshot({
              version: 1,
              activeSessionId: stored.sessionId,
              conversations: [stored]
            })
          : await controller.restorePersistenceHistory({
              activeSessionId: stored.sessionId,
              active: stored,
              items: []
            });
      expect(result).toBe(true);
      expect(api.selectedCloudSkillIds(stored.sessionId)).toEqual([]);
      controller.dispose();
    }
  );

  it("restores asynchronously opened history and leaves legacy and new sessions empty", async () => {
    const api = await modules();
    const controller = api.useAgentConversation({
      api: () => undefined,
      loadHistoryRecord: async (id) => record(id, ["reviewer"])
    });
    expect(api.selectedCloudSkillIds(controller.sessionId.value)).toEqual([]);
    expect(await controller.openConversation("history-with-skills")).toBe(true);
    expect(api.selectedCloudSkillIds(controller.sessionId.value)).toEqual([
      "reviewer"
    ]);
    controller.newConversation();
    expect(api.selectedCloudSkillIds(controller.sessionId.value)).toEqual([]);
    controller.dispose();
    const legacy = api.useAgentConversation({
      api: () => undefined,
      initialPersistenceSnapshot: {
        version: 1,
        activeSessionId: "legacy",
        conversations: [record("legacy")]
      }
    });
    expect(api.selectedCloudSkillIds("legacy")).toEqual([]);
    legacy.dispose();
  });

  it("accepts only bounded skill IDs from stored data, without selecting catalog entries", async () => {
    const api = await modules();
    expect(
      api.parseSelectedCloudSkillIds([
        "valid",
        "../escape",
        {},
        "cloud:other",
        "valid"
      ])
    ).toEqual(["valid"]);
    expect(api.parseSelectedCloudSkillIds({ selected: "all" })).toEqual([]);
    expect(
      api.parseSelectedCloudSkillIds(
        Array.from({ length: 2000 }, (_, i) => `method-${i}`)
      ).length
    ).toBeLessThan(2000);
  });
});
