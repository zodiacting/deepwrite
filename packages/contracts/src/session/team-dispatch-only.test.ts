import { describe, expect, it } from "vitest";
import { DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES } from "../workspace";
import { shortWorkspaceRuntimeFixture } from "../index.test-support";
import {
  AgentPromptCommandPayloadSchema,
  SessionPromptCommandPayloadSchema
} from "./commands";

const shortWorkspace = {
  ...shortWorkspaceRuntimeFixture(),
  activeAgentId: "short" as const
};
const payload = {
  sessionId: "dispatcher-session",
  message: "Delegate the draft.",
  workspaceContext: { shortWorkspace },
  teamDispatchOnly: true
};
const agentProfile = DEFAULT_SHORT_WORKSPACE_AGENT_PROFILES.find(
  ({ id }) => id === shortWorkspace.activeAgentId
)!;
const definition = {
  id: "writer",
  name: "Writer",
  description: "Draft the requested passage.",
  systemPrompt: "Write the passage.",
  enabled: true,
  modelMode: "inherit"
};

describe("dispatch-only prompt contracts", () => {
  it("requires explicit team mode and accepts only the true literal", () => {
    expect(
      SessionPromptCommandPayloadSchema.parse({
        ...payload,
        agentTeamMode: "team"
      }).teamDispatchOnly
    ).toBe(true);
    for (const agentTeamMode of [undefined, "normal"]) {
      expect(
        SessionPromptCommandPayloadSchema.safeParse({
          ...payload,
          agentTeamMode
        }).success
      ).toBe(false);
    }
    expect(
      SessionPromptCommandPayloadSchema.safeParse({
        ...payload,
        agentTeamMode: "team",
        teamDispatchOnly: false
      }).success
    ).toBe(false);
  });

  it("requires the mode and resolved definitions on the internal command", () => {
    const internal = { ...payload, agentTeamMode: "team", agentProfile };
    for (const subagentDefinitions of [undefined, []]) {
      const parsed = AgentPromptCommandPayloadSchema.safeParse({
        ...internal,
        subagentDefinitions
      });
      expect(
        parsed.error?.issues.some(({ path }) => path[0] === "teamDispatchOnly")
      ).toBe(true);
    }
    expect(
      AgentPromptCommandPayloadSchema.parse({
        ...internal,
        subagentDefinitions: [definition]
      }).teamDispatchOnly
    ).toBe(true);
    expect(
      AgentPromptCommandPayloadSchema.safeParse({
        ...internal,
        agentTeamMode: undefined,
        subagentDefinitions: [definition]
      }).success
    ).toBe(false);
  });
});
