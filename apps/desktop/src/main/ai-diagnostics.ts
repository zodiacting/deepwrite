import type {
  CommandEnvelope,
  CommandResult,
  SystemEventEnvelope
} from "@maomaoxiezuo/contracts";
import { appendDiagnosticLine } from "./subagent-call-journal";
import {
  diagnosticFailure,
  diagnosticId,
  diagnosticLabel,
  projectAiDiagnostic
} from "./ai-diagnostic-record";

const COMMANDS = new Set([
  "session.prompt",
  "session.abort",
  "session.user_input_response",
  "extrasAgent.run",
  "extrasAgent.abort"
]);

export function createAiDiagnostics(
  directory: () => string,
  limit = 2 * 1024 * 1024
) {
  let writeFailures = 0;
  function write(record: Record<string, unknown> | undefined): void {
    if (!record) return;
    try {
      appendDiagnosticLine(
        directory(),
        "ai-runtime.jsonl",
        JSON.stringify(record) + "\n",
        limit
      );
    } catch {
      // Disk failures must never break or change an AI run.
      writeFailures++;
    }
  }
  return {
    get writeFailures() {
      return writeFailures;
    },
    event(event: SystemEventEnvelope): void {
      write(projectAiDiagnostic(event));
    },
    command(
      command: CommandEnvelope
    ): ((result?: CommandResult, error?: unknown) => void) | undefined {
      if (!COMMANDS.has(command.type)) return;
      const start = Date.now();
      const identity = {
        schemaVersion: 1,
        command: command.type,
        correlationId: diagnosticId(command.context.correlationId),
        runId: diagnosticId(command.context.runId),
        requestId: diagnosticId(
          "requestId" in command.payload ? command.payload.requestId : undefined
        ),
        sessionId: diagnosticId(
          "sessionId" in command.payload ? command.payload.sessionId : undefined
        )
      };
      write({
        ...identity,
        time: new Date().toISOString(),
        type: "command.started"
      });
      return (result, error) => {
        const rejected =
          result?.status === "rejected" ? result.error : undefined;
        write({
          ...identity,
          time: new Date().toISOString(),
          type: "command.finished",
          status: result?.status ?? "failed",
          durationMs: Date.now() - start,
          code: diagnosticLabel(rejected?.code),
          ...(rejected || error
            ? {
                failure: diagnosticFailure(
                  rejected?.message ??
                    (error instanceof Error ? error.message : "")
                )
              }
            : {})
        });
      };
    }
  };
}
