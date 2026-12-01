/** Hard wall-clock deadline for one child subagent run (10 minutes). */
export const DEFAULT_SUBAGENT_TIMEOUT_MS = 10 * 60_000;
/** Per-turn inactivity deadline while a child awaits model output (3 minutes). */
export const DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS = 3 * 60_000;

export function resolveSubagentTimeoutMs(
  timeoutMs: number | undefined
): number {
  return timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs > 0
    ? timeoutMs
    : DEFAULT_SUBAGENT_TIMEOUT_MS;
}

export function resolveSubagentIdleTimeoutMs(
  idleTimeoutMs: number | undefined
): number {
  return idleTimeoutMs !== undefined &&
    Number.isFinite(idleTimeoutMs) &&
    idleTimeoutMs > 0
    ? idleTimeoutMs
    : DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS;
}

export function subagentTimeoutMessage(timeoutMs: number): string {
  return `子智能体超过 ${Math.ceil(timeoutMs / 1_000)} 秒硬截止时间，运行已终止。`;
}

export function subagentIdleTimeoutMessage(idleTimeoutMs: number): string {
  return `子智能体单次模型请求超过 ${Math.ceil(idleTimeoutMs / 1_000)} 秒无响应，运行已终止。`;
}
