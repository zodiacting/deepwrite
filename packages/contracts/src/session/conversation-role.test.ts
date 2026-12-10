import { describe, expect, it } from "vitest";
import { LongConversationRoleSchema } from "../long-conversation-role";
import { LongConversationRoleSchema as RendererRoleSchema } from "../renderer";
import {
  AgentPromptCommandPayloadSchema,
  SessionPromptCommandPayloadSchema
} from "./commands";

const input = { sessionId: "role-session", message: "继续" };

describe("long conversation role contracts", () => {
  it.each(["auto", "planning", "drafting", "review"] as const)(
    "preserves %s across renderer, session and Agent schemas",
    (conversationRole) => {
      expect(RendererRoleSchema.parse(conversationRole)).toBe(conversationRole);
      for (const schema of [
        SessionPromptCommandPayloadSchema,
        AgentPromptCommandPayloadSchema
      ]) {
        expect(
          schema.parse({ ...input, conversationRole }).conversationRole
        ).toBe(conversationRole);
      }
    }
  );

  it("keeps legacy omission and rejects unknown or malformed roles", () => {
    expect(SessionPromptCommandPayloadSchema.parse(input)).not.toHaveProperty(
      "conversationRole"
    );
    for (const value of ["writer", "Planning", "", null, 1]) {
      expect(LongConversationRoleSchema.safeParse(value).success).toBe(false);
      expect(
        SessionPromptCommandPayloadSchema.safeParse({
          ...input,
          conversationRole: value
        }).success
      ).toBe(false);
      expect(
        AgentPromptCommandPayloadSchema.safeParse({
          ...input,
          conversationRole: value
        }).success
      ).toBe(false);
    }
  });
});
