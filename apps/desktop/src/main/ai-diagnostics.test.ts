import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CommandEnvelopeSchema, createEnvelope } from "@maomaoxiezuo/contracts";
import { describe, expect, it } from "vitest";
import { createAiDiagnostics } from "./ai-diagnostics";

describe("AI command diagnostics", () => {
  it("records user-input response lifecycle metadata without answer text", () => {
    const directory = mkdtempSync(join(tmpdir(), "maomao-ai-diagnostics-"));
    try {
      const diagnostics = createAiDiagnostics(() => directory);
      const command = CommandEnvelopeSchema.parse(
        createEnvelope(
          "session.user_input_response",
          {
            sessionId: "session",
            runId: "run",
            requestId: "request",
            answers: [{ id: "approval", text: "private author feedback" }]
          },
          {
            id: "command",
            context: {
              correlationId: "correlation",
              sessionId: "session",
              runId: "run"
            }
          }
        )
      );
      const finish = diagnostics.command(command);
      expect(finish).toBeTypeOf("function");
      finish?.();

      const text = readFileSync(join(directory, "ai-runtime.jsonl"), "utf8");
      const records = text
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as Record<string, unknown>);
      expect(records.map((record) => record.type)).toEqual([
        "command.started",
        "command.finished"
      ]);
      expect(records[0]).toMatchObject({
        command: "session.user_input_response",
        runId: expect.stringMatching(/^[a-f0-9]{24}$/),
        requestId: expect.stringMatching(/^[a-f0-9]{24}$/),
        sessionId: expect.stringMatching(/^[a-f0-9]{24}$/)
      });
      expect(text).not.toContain("private author feedback");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
