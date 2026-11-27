import { describe, expect, it, vi } from "vitest";
import {
  createTeamManagementRuntime,
  teamManagementParentPrompt
} from "./team-management-runtime";
import {
  handoffRuntime,
  writingInput
} from "./subagent-workspace-handoff.test-support";
import type { AgentRunInput } from "./runtime-types";

describe("cloud-only team management boundary", () => {
  it.each(["short", "script"] as const)(
    "does not mount local team tools in %s, including stale context",
    (kind) => {
      const executor = vi.fn();
      const request = vi.fn();
      const input: AgentRunInput = {
        ...writingInput(kind),
        teamManagement: {
          scope: { bookType: kind, bookId: "test-book" },
          description: "Legacy team context"
        },
        teamManagementCommandExecutor: executor
      };
      expect(teamManagementParentPrompt(input)).toBe("");
      expect(createTeamManagementRuntime(input, request).tools).toEqual([]);
      const runtime = handoffRuntime(input, () => {
        throw new Error("No model request expected");
      });
      expect(
        runtime.tools
          .map(({ name }) => name)
          .filter((name) =>
            /team_prompt|team_change|active_agent_team|team_members/u.test(name)
          )
      ).toEqual([]);
      expect(executor).not.toHaveBeenCalled();
      expect(request).not.toHaveBeenCalled();
    }
  );
});
