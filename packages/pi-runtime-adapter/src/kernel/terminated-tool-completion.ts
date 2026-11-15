import type { AgentEvent } from "@earendil-works/pi-agent-core";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { isAssistantMessage } from "../event-mapping";

/** Pi can finish on a terminating tool batch without a final text-only message. */
export function createTerminatedToolCompletion() {
  const terminated = new Set<string>();
  return {
    observe(event: AgentEvent): AssistantMessage | undefined {
      if (event.type === "tool_execution_end") {
        if (!event.isError && event.result?.terminate === true)
          terminated.add(event.toolCallId);
        else terminated.delete(event.toolCallId);
      }
      if (event.type !== "agent_end") return;
      const assistant = event.messages.findLast(isAssistantMessage);
      if (!assistant || assistant.stopReason !== "toolUse") return;
      const calls = assistant.content.filter(
        (part) => part.type === "toolCall"
      );
      if (!calls.length || !calls.every((call) => terminated.has(call.id)))
        return;
      return {
        ...assistant,
        content: assistant.content.filter((part) => part.type !== "toolCall"),
        stopReason: "stop"
      };
    }
  };
}
