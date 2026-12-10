import { describe, expect, it, vi } from "vitest";
import {
  CommandEnvelopeSchema,
  createDefaultGeneralSettings,
  createEnvelope,
  type CommandEnvelope
} from "@maomaoxiezuo/contracts";
import { handleSessionCommands } from "./session-commands";
import type { IpcCommandContext } from "./command-types";

function fixture() {
  const requestCommand = vi.fn(async (_worker, command: CommandEnvelope) => ({
    status: "accepted" as const,
    requestId: command.id,
    payload: {
      sessionId: "role-session",
      runId: "role-run",
      acceptedAt: "2026-12-09T00:00:00.000Z",
      runtime: { provider: "example", model: "fixture", mode: "local-faux" }
    }
  }));
  const ctx = {
    activeRuns: new Map(),
    terminalRuns: new Set(),
    pendingUsageContexts: new Map(),
    supervisor: { requestCommand },
    requireModelConfigStore: () => ({ resolve: async () => undefined }),
    requireAgentTeamConfigStore: () => ({}),
    requireGeneralSettingsStore: () => ({
      list: async () => ({ settings: createDefaultGeneralSettings() })
    })
  } as unknown as IpcCommandContext;
  return { ctx, requestCommand };
}

function command(conversationRole?: string) {
  return createEnvelope(
    "session.prompt",
    {
      sessionId: "role-session",
      message: "继续",
      ...(conversationRole ? { conversationRole } : {})
    },
    { id: "role-request", context: { sessionId: "role-session" } }
  );
}

describe("conversation role Main forwarding", () => {
  it.each(["auto", "planning", "drafting", "review", undefined])(
    "forwards %s without changing the legacy omission",
    async (conversationRole) => {
      const { ctx, requestCommand } = fixture();
      const input = CommandEnvelopeSchema.parse(command(conversationRole));
      expect(await handleSessionCommands(ctx, input)).toMatchObject({
        status: "accepted"
      });
      const forwarded = requestCommand.mock.lastCall![1];
      expect(forwarded.type).toBe("agent.prompt");
      if (conversationRole) {
        expect(forwarded.payload).toHaveProperty(
          "conversationRole",
          conversationRole
        );
      } else {
        expect(forwarded.payload).not.toHaveProperty("conversationRole");
      }
    }
  );

  it("rejects an invalid role before dispatch even at the handler boundary", async () => {
    const { ctx, requestCommand } = fixture();
    expect(
      await handleSessionCommands(ctx, command("writer") as CommandEnvelope)
    ).toMatchObject({ status: "rejected" });
    expect(requestCommand).not.toHaveBeenCalled();
    expect(ctx.activeRuns.size).toBe(0);
  });
});
