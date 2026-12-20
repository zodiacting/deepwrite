import type { AgentRuntimeEvent } from "../runtime-types";
import type { BoundExtrasTaskAgent } from "./definition";
type CompletedEvent = Extract<AgentRuntimeEvent, { type: "agent.completed" }>;

export function finalOutputEvents(
  agent: BoundExtrasTaskAgent,
  completed: CompletedEvent
): AgentRuntimeEvent[] {
  const { runId, sessionId, payload } = completed;
  if (!agent.finalOutput || payload.stopReason === "aborted") return [];
  const failure = (code: string, message: string): AgentRuntimeEvent => ({
    type: "agent.error",
    runId,
    sessionId,
    payload: { code, message, runtime: payload.runtime }
  });
  const truncated = payload.stopReason === "length";
  if (
    truncated &&
    !(agent.agentId === "plot-fusion-slice" && payload.content.trim())
  ) {
    return [
      failure(
        "extras_agent.output_truncated",
        agent.truncatedOutputMessage ?? "模型输出达到长度上限，结果不完整。"
      )
    ];
  }
  try {
    const output = agent.finalOutput(payload.content);
    if (truncated && output.kind === "plot-fusion-slice") {
      output.truncated = true;
      output.catalog.truncated = true;
    }
    return [
      {
        type: "extras_agent.output_updated",
        runId,
        sessionId,
        payload: {
          agentId: agent.agentId,
          jobId: agent.jobId,
          output,
          runtime: payload.runtime
        }
      }
    ];
  } catch (error: unknown) {
    return [
      failure(
        "extras_agent.invalid_output",
        error instanceof Error ? error.message : "模型未返回有效结果。"
      )
    ];
  }
}
