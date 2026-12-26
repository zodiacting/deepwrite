import { describe, expect, it } from "vitest";
import { projectAiDiagnostic } from "./ai-diagnostic-record";
import { exportDiagnosticRecord } from "./diagnostic-export-records";

describe("AI diagnostic projection", () => {
  it("records the kind and size of a pending approval without its content", () => {
    const projected = projectAiDiagnostic({
      type: "agent.user_input_requested",
      payload: {
        runId: "run",
        requestId: "question",
        toolCallId: "call",
        source: "write_approval",
        questions: [
          {
            question: "private manuscript direction",
            options: [{ label: "private choice" }]
          }
        ],
        writeApproval: { toolCallIds: ["call", "call_two"] }
      }
    });
    expect(projected).toMatchObject({
      type: "agent.user_input_requested",
      requestId: expect.stringMatching(/^[a-f0-9]{24}$/),
      inputSource: "write_approval",
      questionCount: 1,
      writeApprovalItemCount: 2
    });
    expect(exportDiagnosticRecord("ai-runtime.jsonl", projected)).toMatchObject(
      { type: "agent.user_input_requested", requestId: projected?.requestId }
    );
    expect(JSON.stringify(projected)).not.toContain("private");
  });
  it("records response command outcomes without answers", () => {
    const response = exportDiagnosticRecord("ai-runtime.jsonl", {
      schemaVersion: 1,
      type: "command.finished",
      command: "session.user_input_response",
      status: "accepted",
      sessionId: "a".repeat(24),
      runId: "b".repeat(24),
      requestId: "c".repeat(24),
      answer: "private manuscript"
    });
    expect(response).toMatchObject({
      type: "command.finished",
      command: "session.user_input_response",
      status: "accepted",
      sessionId: "a".repeat(24),
      runId: "b".repeat(24),
      requestId: "c".repeat(24)
    });
    expect(JSON.stringify(response)).not.toContain("private manuscript");
  });
  it.each([
    ["模型线路返回了空回复", "empty_response"],
    ["模型只返回了思考内容", "thinking_only"],
    ["模型达到单次输出上限", "output_limit"],
    ["Provider finish_reason: content_filter", "content_filter"]
  ])(
    "preserves the failure category for %s through export",
    (message, failure) => {
      const projected = projectAiDiagnostic({
        type: "agent.error",
        payload: { message }
      });
      expect(projected).toMatchObject({ failure });
      expect(
        exportDiagnosticRecord("ai-runtime.jsonl", projected)
      ).toMatchObject({ failure });
      expect(projected).not.toHaveProperty("message");
    }
  );
  it("keeps runtime metadata while dropping private payloads", () => {
    const projected = projectAiDiagnostic({
      type: "agent.error",
      timestamp: "2026-12-09T00:00:00.000Z",
      context: { correlationId: "corr" },
      payload: {
        sessionId: "session",
        runId: "run",
        code: "provider.failed",
        message: "request failed with 429",
        prompt: "private manuscript text",
        runtime: { provider: "gateway", model: "model", mode: "provider" }
      }
    });
    expect(projected).toMatchObject({
      type: "agent.error",
      failure: "rate_limit",
      code: "provider.failed"
    });
    expect(projected).not.toHaveProperty("prompt");
    expect(JSON.stringify(projected)).not.toContain("private manuscript text");
    expect(projected?.sessionId).toMatch(/^[a-f0-9]{24}$/);
  });

  it("does not record unsupported event payloads", () => {
    expect(
      projectAiDiagnostic({
        type: "agent.message_delta",
        payload: { delta: "正文" }
      })
    ).toBeUndefined();
  });
});
