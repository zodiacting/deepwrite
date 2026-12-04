import { describe, expect, it } from "vitest";
import {
  AgentPromptCommandPayloadSchema,
  DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES
} from "@maomaoxiezuo/contracts";
import { shortWorkspaceRuntimeFixture } from "../../../../packages/contracts/src/index.test-support";
import { createAgentRunInput } from "./agent-run-input";

const workspace = {
  ...shortWorkspaceRuntimeFixture(),
  activeAgentId: "short" as const
};

function payload(teamDispatchOnly: boolean) {
  return AgentPromptCommandPayloadSchema.parse({
    sessionId: "utility-dispatch-session",
    message: "Delegate and persist.",
    agentTeamMode: "team",
    ...(teamDispatchOnly ? { teamDispatchOnly: true as const } : {}),
    agentProfile: DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES[0],
    workspaceContext: { shortWorkspace: workspace },
    subagentDefinitions: [
      {
        id: "writer",
        name: "Writer",
        description: "Draft the passage.",
        systemPrompt: "Draft the passage.",
        enabled: true,
        modelMode: "inherit"
      }
    ]
  });
}

describe("Agent run input dispatcher mode", () => {
  it("forwards the validated flag and omits it when not requested", () => {
    const signal = new AbortController().signal;
    expect(
      createAgentRunInput(payload(true), "run-dispatch", signal)
        .teamDispatchOnly
    ).toBe(true);
    expect(
      createAgentRunInput(payload(false), "run-team", signal).teamDispatchOnly
    ).toBeUndefined();
  });
});
