import { expect, it } from "vitest";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { createTerminatedToolCompletion } from "./terminated-tool-completion";

it("requires every final-batch tool to terminate successfully and preserves assistant text", () => {
  const state = createTerminatedToolCompletion();
  const message = fauxAssistantMessage(
    [
      { type: "text", text: "正在进入，等待作者命令。" },
      fauxToolCall("handoff", {}, { id: "first" }),
      fauxToolCall("handoff", {}, { id: "second" })
    ],
    { stopReason: "toolUse" }
  );
  const end = { type: "agent_end" as const, messages: [message] };
  expect(state.observe(end)).toBeUndefined();
  state.observe({
    type: "tool_execution_end",
    toolCallId: "first",
    toolName: "handoff",
    result: { content: [], details: {}, terminate: true },
    isError: false
  });
  expect(state.observe(end)).toBeUndefined();
  state.observe({
    type: "tool_execution_end",
    toolCallId: "second",
    toolName: "handoff",
    result: { content: [], details: {}, terminate: true },
    isError: true
  });
  expect(state.observe(end)).toBeUndefined();
  state.observe({
    type: "tool_execution_end",
    toolCallId: "second",
    toolName: "handoff",
    result: { content: [], details: {}, terminate: true },
    isError: false
  });
  expect(state.observe(end)).toMatchObject({
    content: [{ type: "text", text: "正在进入，等待作者命令。" }],
    stopReason: "stop"
  });
  expect(message.content).toHaveLength(3);
});

it("does not turn ordinary, truncated or aborted responses into successful handoffs", () => {
  const state = createTerminatedToolCompletion();
  state.observe({
    type: "tool_execution_end",
    toolCallId: "call",
    toolName: "handoff",
    result: { content: [], details: {}, terminate: true },
    isError: false
  });
  for (const stopReason of ["stop", "length", "aborted", "error"] as const) {
    const message = fauxAssistantMessage(
      fauxToolCall("handoff", {}, { id: "call" }),
      { stopReason }
    );
    expect(
      state.observe({ type: "agent_end", messages: [message] })
    ).toBeUndefined();
  }
});
