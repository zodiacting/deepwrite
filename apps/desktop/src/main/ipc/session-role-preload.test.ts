import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CommandEnvelopeSchema,
  type SessionPromptCommandPayload
} from "@maomaoxiezuo/contracts";
import { prompt } from "../../preload/session-models-api";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("electron", () => ({ ipcRenderer: { invoke } }));
beforeEach(() => invoke.mockReset());

const base = { sessionId: "role-session", message: "继续" };

describe("conversation role preload boundary", () => {
  it.each(["auto", "planning", "drafting", "review"] as const)(
    "validates and sends %s in the existing session envelope",
    async (conversationRole) => {
      invoke.mockImplementationOnce(async (_channel, raw) => {
        const command = CommandEnvelopeSchema.parse(raw);
        expect(command.type).toBe("session.prompt");
        expect(command.payload).toEqual({ ...base, conversationRole });
        return {
          status: "accepted",
          requestId: command.id,
          payload: {
            sessionId: base.sessionId,
            runId: "run-role",
            acceptedAt: "2026-12-09T00:00:00.000Z",
            runtime: {
              mode: "local-faux",
              provider: "example",
              model: "fixture"
            }
          }
        };
      });
      expect(await prompt({ ...base, conversationRole })).toMatchObject({
        sessionId: base.sessionId,
        runId: "run-role"
      });
      expect(invoke).toHaveBeenCalledOnce();
    }
  );

  it("rejects invalid role values before IPC", async () => {
    await expect(
      prompt({
        ...base,
        conversationRole: "writer"
      } as unknown as SessionPromptCommandPayload)
    ).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
});
