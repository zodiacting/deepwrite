import type { ChatMessage } from "../types/conversation";

/** A streamed tool name is not a transfer. Only the runtime's successful receipt counts. */
export function writingHandoff(message: ChatMessage) {
  const tool = message.toolCalls?.find(
    (call) =>
      call.status === "completed" &&
      !call.isError &&
      (call.name === "handoff_to_drafting" ||
        call.name === "handoff_to_planning")
  );
  if (!tool) return;
  const task = (tool.args as { task?: unknown } | null)?.task;
  return {
    role:
      tool.name === "handoff_to_drafting"
        ? ("drafting" as const)
        : ("planning" as const),
    task: typeof task === "string" ? task.trim() : ""
  };
}
