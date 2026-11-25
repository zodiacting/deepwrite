import { describe, expect, it } from "vitest";
import { PiAgentRuntimeAdapter } from "./adapter";
import { DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES } from "@maomaoxiezuo/contracts";
import { shortWorkspace } from "./short-agent-tools.test-support";
import type { AgentRunInput, AgentRuntimeEvent } from "./runtime-types";

const entry = {
  id: "cloud:selected-method",
  title: "云端技能 · 测试方法",
  description: "先核对来源，再写作",
  content: "PRIVATE_SELECTED_METHOD",
  kind: "other" as const,
  source: "attached-skill" as const
};

async function collect(runtime: PiAgentRuntimeAdapter, input: AgentRunInput) {
  const events: AgentRuntimeEvent[] = [];
  for await (const event of runtime.start(input)) events.push(event);
  return events;
}

describe("required selected skill loading", () => {
  it.each(["unbound", "script"] as const)(
    "loads before the first %s model turn even when the model only returns prose",
    async (kind) => {
      const runtime = new PiAgentRuntimeAdapter({
        tokensPerSecond: 0,
        evaluationMode: true
      });
      const workspaceContext =
        kind === "script"
          ? {
              scriptWorkspace: {
                ...shortWorkspace("draft"),
                activeAgentId: "script" as const
              }
            }
          : {};
      const profile =
        kind === "script"
          ? { scriptAgentProfile: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]! }
          : {};
      const events = await collect(runtime, {
        runId: "selected-run",
        sessionId: "selected-session",
        prompt: "写一段正文",
        ...profile,
        workspaceContext: {
          ...workspaceContext,
          attachedSkills: [
            entry,
            {
              ...entry,
              id: `${entry.id}:ref:case`,
              content: "UNREAD_REFERENCE"
            }
          ]
        }
      });
      const loaded = events.filter(
        (event) => event.type === "agent.tool_completed"
      );
      expect(loaded).toHaveLength(1);
      expect(loaded[0]).toMatchObject({
        payload: { toolName: "load_skill", isError: false }
      });
      expect(events.indexOf(loaded[0]!)).toBeLessThan(
        events.findIndex((event) => event.type === "agent.turn_started")
      );
      expect(JSON.stringify(loaded)).not.toContain(entry.content);
      const snapshot = events.find(
        (event) => event.type === "agent.evaluation_snapshot"
      );
      expect(JSON.stringify(snapshot)).toContain(entry.content);
      expect(JSON.stringify(snapshot)).not.toContain("UNREAD_REFERENCE");
      expect(events.at(-1)?.type).not.toBe("agent.error");
      expect(events.some((event) => event.type === "agent.completed")).toBe(
        true
      );

      const next = await collect(runtime, {
        runId: "next-run",
        sessionId: "selected-session",
        prompt: "继续",
        ...profile,
        workspaceContext: { ...workspaceContext, attachedSkills: [] }
      });
      expect(next.some((event) => event.type === "agent.tool_completed")).toBe(
        false
      );
      const nextSnapshot = next.find(
        (event) => event.type === "agent.evaluation_snapshot"
      );
      expect(JSON.stringify(nextSnapshot)).not.toContain(entry.content);
    }
  );

  it("stops before a model request when a selected entry has no instructions", async () => {
    const events = await collect(
      new PiAgentRuntimeAdapter({ tokensPerSecond: 0 }),
      {
        runId: "empty-run",
        sessionId: "empty-session",
        prompt: "继续写",
        workspaceContext: { attachedSkills: [{ ...entry, content: "" }] }
      }
    );
    expect(events.some((event) => event.type === "agent.turn_started")).toBe(
      false
    );
    expect(events.some((event) => event.type === "agent.completed")).toBe(
      false
    );
    expect(events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: { code: "pi_agent.preparation_failed" }
    });
    expect(
      events.find((event) => event.type === "agent.tool_completed")
    ).toMatchObject({ payload: { isError: true } });
  });
});
