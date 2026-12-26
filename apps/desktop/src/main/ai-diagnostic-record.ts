import { createHash } from "node:crypto";

/** No raw payload, errors, URLs, prompts, tool arguments or results on disk. */
export function diagnosticId(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 512
    ? createHash("sha256").update(value).digest("hex").slice(0, 24)
    : undefined;
}

export function diagnosticLabel(value: unknown): string | undefined {
  return typeof value === "string" &&
    /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,119}$/.test(value) &&
    !/sk-|bearer|token|secret|password|:\/\/|[\\/].*[\\/]/i.test(value)
    ? value
    : undefined;
}

export function diagnosticFailure(value: unknown): string {
  const text = typeof value === "string" ? value.slice(0, 8000) : "";
  if (/单次输出上限|finish_reason:\s*length|MAX_TOKENS/i.test(text))
    return "output_limit";
  if (/只返回了思考内容/i.test(text)) return "thinking_only";
  if (/空回复|empty[_ -]response/i.test(text)) return "empty_response";
  if (/content_filter|PROHIBITED_CONTENT|Provider.*\bSAFETY\b/i.test(text))
    return "content_filter";
  if (/\b429\b|rate.?limit|限流|余额.*在途/i.test(text)) return "rate_limit";
  if (/\b401\b|\b403\b|unauthori|forbidden|鉴权|未登录/i.test(text))
    return "authorization";
  if (/timeout|timed.?out|超时/i.test(text)) return "timeout";
  if (/abort|cancel|取消|中止/i.test(text)) return "aborted";
  if (/network|fetch failed|ECONN|ENOTFOUND|网络/i.test(text)) return "network";
  if (/\b5\d\d\b/.test(text)) return "provider_server";
  return "unknown";
}

const TYPES = new Set([
  "agent.turn_started",
  "agent.retry_scheduled",
  "agent.message_completed",
  "agent.usage_observed",
  "agent.error",
  "agent.run_drained",
  "agent.context_compaction",
  "agent.user_input_requested",
  "tool.call_requested",
  "tool.execution_completed",
  "subagent.started",
  "subagent.completed",
  "subagent.activity",
  "system.worker_restarting",
  "system.worker_restarted"
]);
const NUMBERS = [
  "attempt",
  "maxAttempts",
  "failedAttempt",
  "nextAttempt",
  "delayMs",
  "durationMs",
  "sequence",
  "questionCount",
  "writeApprovalItemCount"
];
const IDS = [
  "sessionId",
  "runId",
  "toolCallId",
  "parentToolCallId",
  "subagentRunId",
  "turnId",
  "requestId"
];
const USAGE = [
  "inputTokens",
  "outputTokens",
  "cacheReadTokens",
  "cacheWriteTokens",
  "totalTokens"
];
const USER_INPUT_SOURCES = new Set([
  "ask_user_question",
  "plot_structure_change",
  "cross_stage_write",
  "subagent_draw",
  "agent_team_prompt",
  "write_approval"
]);
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Also used at export time so legacy/tampered records never bypass projection. */
export function projectAiDiagnostic(
  raw: unknown
): Record<string, unknown> | undefined {
  const event = object(raw);
  if (typeof event.type !== "string" || !TYPES.has(event.type)) return;
  const payload = object(event.payload);
  const activity = object(payload.activity);
  if (
    event.type === "subagent.activity" &&
    ![
      "model_call",
      "turn_started",
      "retry_scheduled",
      "tool_requested",
      "tool_completed"
    ].includes(String(activity.type))
  )
    return;
  const call = object(activity.call);
  const details =
    activity.type === "model_call" ? call : { ...payload, ...activity };
  const runtime = object(payload.runtime);
  const result: Record<string, unknown> = {
    schemaVersion: 1,
    time:
      typeof event.timestamp === "string" &&
      !Number.isNaN(Date.parse(event.timestamp))
        ? new Date(event.timestamp).toISOString()
        : new Date().toISOString(),
    type: event.type,
    correlationId: diagnosticId(object(event.context).correlationId),
    activity: diagnosticLabel(activity.type),
    provider: diagnosticLabel(runtime.provider ?? call.requestedProvider),
    model: diagnosticLabel(runtime.model ?? call.requestedModel),
    tool: diagnosticLabel(payload.toolName ?? activity.toolName),
    worker: ["core", "agent", "tool"].includes(String(payload.worker))
      ? payload.worker
      : undefined
  };
  for (const key of IDS) result[key] = diagnosticId(payload[key]);
  for (const key of NUMBERS)
    if (finite(details[key])) result[key] = details[key];
  if (typeof payload.isError === "boolean") result.isError = payload.isError;
  if (typeof activity.isError === "boolean") result.isError = activity.isError;
  if (
    ["running", "completed", "error", "aborted", "interrupted"].includes(
      String(details.status)
    )
  )
    result.status = details.status;
  if (
    event.type === "agent.error" ||
    activity.type === "retry_scheduled" ||
    event.type === "agent.retry_scheduled"
  ) {
    result.code = diagnosticLabel(payload.code);
    result.failure = diagnosticFailure(payload.message ?? details.reason);
  }
  const usage = object(payload.usage);
  for (const key of USAGE) if (finite(usage[key])) result[key] = usage[key];
  if (event.type === "agent.user_input_requested") {
    if (USER_INPUT_SOURCES.has(String(payload.source)))
      result.inputSource = payload.source;
    if (Array.isArray(payload.questions))
      result.questionCount = payload.questions.length;
    const approval = object(payload.writeApproval);
    if (
      payload.source === "write_approval" &&
      Array.isArray(approval.toolCallIds)
    )
      result.writeApprovalItemCount = approval.toolCallIds.length;
  }
  if (activity.type === "model_call")
    result.requestId = diagnosticId(call.requestId);
  return result;
}
