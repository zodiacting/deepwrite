import { describe, expect, it } from "vitest";
import { AgentPromptCommandPayloadSchema } from "@maomaoxiezuo/contracts";
import { createAgentRunInput } from "./agent-run-input";

const base = { sessionId: "role-session", message: "继续" };

describe("Agent Utility conversation role forwarding", () => {
  it.each(["auto", "planning", "drafting", "review"] as const)(
    "forwards validated %s without inferring it from the prompt",
    (conversationRole) => {
      const payload = AgentPromptCommandPayloadSchema.parse({
        ...base,
        conversationRole
      });
      expect(
        createAgentRunInput(payload, "role-run", new AbortController().signal)
      ).toHaveProperty("conversationRole", conversationRole);
    }
  );

  it("keeps legacy requests without a role", () => {
    expect(
      createAgentRunInput(
        AgentPromptCommandPayloadSchema.parse(base),
        "role-run",
        new AbortController().signal
      )
    ).not.toHaveProperty("conversationRole");
  });
});
