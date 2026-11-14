import { describe, expect, it, vi } from "vitest";
import type { CommandEnvelope, CommandResult } from "@maomaoxiezuo/contracts";
import { releaseTransformationAttempt } from "./transformation-attempt-release";

describe("releaseTransformationAttempt", () => {
  it("releases only the Main-resolved unit attempt through Core", async () => {
    const calls: CommandEnvelope[] = [];
    const requestCore = async (
      command: CommandEnvelope
    ): Promise<CommandResult> => {
      calls.push(command);
      return { status: "accepted", requestId: command.id, payload: {} };
    };
    await releaseTransformationAttempt({
      run: {
        correlationId: "corr",
        runId: "run",
        sessionId: "session",
        transformation: {
          jobId: "job",
          unitId: "unit",
          attemptId: "attempt",
          inputRevision: "revision",
          planVersion: 3,
          workspaceDirectory: "/workspace"
        }
      },
      outcome: "failed",
      requestCore
    });

    expect(calls).toHaveLength(1);
    const command = calls[0]!;
    expect(command.type).toBe("longBookTransformation.core");
    if (command.type !== "longBookTransformation.core")
      throw new Error("wrong command");
    expect(command.payload.paths.book).toBe("/workspace/books");
    expect(command.payload.request).toEqual({
      operation: "releaseUnit",
      jobId: "job",
      unitId: "unit",
      attemptId: "attempt",
      outcome: "failed"
    });
    expect(command.context).toMatchObject({
      sessionId: "session",
      runId: "run",
      resourceId: "job",
      correlationId: "corr"
    });
  });

  it("does nothing for runs without a transformation claim", async () => {
    const requestCore = vi.fn(
      async (_command: CommandEnvelope): Promise<CommandResult> => ({
        status: "accepted",
        requestId: "cmd",
        payload: {}
      })
    );
    await releaseTransformationAttempt({
      run: { correlationId: "corr", runId: "run", sessionId: "session" },
      outcome: "completed",
      requestCore
    });
    expect(requestCore).not.toHaveBeenCalled();
  });
});
