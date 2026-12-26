import { diagnosticLabel, projectAiDiagnostic } from "./ai-diagnostic-record";

const IDS = new Set([
  "correlationId",
  "sessionId",
  "runId",
  "toolCallId",
  "parentToolCallId",
  "subagentRunId",
  "turnId",
  "requestId"
]);
const NUMBERS = new Set([
  "attempt",
  "maxAttempts",
  "failedAttempt",
  "nextAttempt",
  "delayMs",
  "durationMs",
  "sequence",
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "cacheWriteTokens",
  "totalTokens",
  "questionCount",
  "writeApprovalItemCount"
]);
const LABELS = new Set([
  "activity",
  "provider",
  "model",
  "tool",
  "code",
  "worker",
  "inputSource"
]);
const FAILURES = new Set([
  "empty_response",
  "thinking_only",
  "output_limit",
  "content_filter",
  "rate_limit",
  "authorization",
  "timeout",
  "aborted",
  "network",
  "provider_server",
  "unknown"
]);
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};

/** Rebuild exports from known fields; never zip arbitrary files or raw log lines. */
export function exportDiagnosticRecord(
  fileName: string,
  value: unknown
): Record<string, unknown> | undefined {
  const raw = object(value);
  if (fileName.startsWith("subagent-model-calls")) {
    const call = object(raw.call);
    return projectAiDiagnostic({
      type: "subagent.activity",
      timestamp: call.endedAt ?? call.startedAt,
      payload: { ...raw, activity: { type: "model_call", call } }
    });
  }
  if (fileName.startsWith("startup.log")) {
    if (!diagnosticLabel(raw.event)) return;
    const result: Record<string, unknown> = { event: raw.event };
    if (typeof raw.time === "string" && !Number.isNaN(Date.parse(raw.time)))
      result.time = new Date(raw.time).toISOString();
    for (const key of ["errorCode", "reason", "rendererSource", "appVersion"])
      if (diagnosticLabel(raw[key])) result[key] = raw[key];
    if (typeof raw.exitCode === "number" && Number.isSafeInteger(raw.exitCode))
      result.exitCode = raw.exitCode;
    return result;
  }
  const type = raw.type;
  const command = raw.command;
  if (type === "command.started" || type === "command.finished") {
    if (
      ![
        "session.prompt",
        "session.abort",
        "session.user_input_response",
        "extrasAgent.run",
        "extrasAgent.abort"
      ].includes(String(command))
    )
      return;
  } else if (
    !projectAiDiagnostic({
      type,
      payload: { activity: { type: raw.activity } }
    })
  )
    return;
  const result: Record<string, unknown> = { schemaVersion: 1, type };
  if (command && (type === "command.started" || type === "command.finished"))
    result.command = command;
  for (const [key, entry] of Object.entries(raw)) {
    if (
      IDS.has(key) &&
      typeof entry === "string" &&
      /^[a-f0-9]{24}$/.test(entry)
    )
      result[key] = entry;
    if (LABELS.has(key) && diagnosticLabel(entry)) result[key] = entry;
    if (
      NUMBERS.has(key) &&
      typeof entry === "number" &&
      Number.isFinite(entry) &&
      entry >= 0
    )
      result[key] = entry;
  }
  if (typeof raw.time === "string" && !Number.isNaN(Date.parse(raw.time)))
    result.time = new Date(raw.time).toISOString();
  if (
    [
      "running",
      "completed",
      "error",
      "aborted",
      "interrupted",
      "accepted",
      "rejected",
      "failed"
    ].includes(String(raw.status))
  )
    result.status = raw.status;
  if (FAILURES.has(String(raw.failure))) result.failure = raw.failure;
  if (typeof raw.isError === "boolean") result.isError = raw.isError;
  return result;
}
