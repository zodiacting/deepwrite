import { describe, expect, it } from "vitest";
import { projectAiDiagnostic } from "./ai-diagnostic-record";

describe("AI diagnostic projection", () => {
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
