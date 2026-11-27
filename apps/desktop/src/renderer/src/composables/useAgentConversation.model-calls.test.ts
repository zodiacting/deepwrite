import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  createDeferredApi,
  createEnvelope,
  describe,
  document,
  eventOptions,
  expect,
  it,
  runtime,
  useAgentConversation
} from "./useAgentConversation.test-support";
import { parseStoredSubagentRun } from "./agent-conversation/parse-subagent";
import { cloneSubagentRun } from "./agent-conversation/clone";
import SubagentRunDetail from "../components/SubagentRunDetail.vue";
import type { AgentSubagentRun } from "../types/conversation";

const call = {
  requestId: "call-one",
  sequence: 1,
  requestedProvider: "test-provider",
  requestedModel: "test-model",
  responseModel: null,
  responseModelEvidence: "unknown" as const,
  startedAt: "2026-11-25T10:00:00.000Z",
  status: "running" as const,
  snapshot: { systemPrompt: "private-fixture-prompt", messages: [], tools: [] }
};
describe("subagent model call records", () => {
  it("updates a call once, drops prompt snapshots, and restores records with the conversation", async () => {
    const deferred = createDeferredApi();
    const controller = useAgentConversation({ api: () => deferred.api });
    controller.draft.value = "Review the fixture";
    const sessionId = controller.sessionId.value;
    const runId = "run-calls";
    const sending = controller.sendMessage(document);
    deferred.resolveAccepted(0, {
      sessionId,
      runId,
      acceptedAt: call.startedAt,
      runtime
    });
    await sending;
    const payload = {
      sessionId,
      runId,
      parentToolCallId: "spawn",
      subagentRunId: "child",
      subagentId: "reviewer",
      name: "Reviewer",
      runtime
    };
    controller.handleEvent(
      createEnvelope(
        "subagent.started",
        { ...payload, task: "Review" },
        eventOptions(sessionId, runId, "started")
      )
    );
    for (const [index, next] of [
      call,
      {
        ...call,
        status: "completed" as const,
        endedAt: "2026-11-25T10:00:01.000Z",
        durationMs: 1000
      },
      call
    ].entries()) {
      controller.handleEvent(
        createEnvelope(
          "subagent.activity",
          { ...payload, activity: { type: "model_call" as const, call: next } },
          eventOptions(sessionId, runId, `call-${index}`)
        )
      );
    }
    const run = controller.messages.value.at(-1)!.subagentRuns![0]!;
    expect(run.modelCalls).toHaveLength(1);
    expect(run.modelCalls![0]).toMatchObject({
      status: "completed",
      durationMs: 1000
    });
    expect(JSON.stringify(run.modelCalls)).not.toContain(
      "private-fixture-prompt"
    );
    const copy = cloneSubagentRun(run);
    copy.modelCalls![0]!.requestedModel = "changed-copy";
    expect(run.modelCalls![0]!.requestedModel).toBe("test-model");
    const restored = parseStoredSubagentRun(JSON.parse(JSON.stringify(run)))!;
    expect(restored.modelCalls).toEqual(run.modelCalls);
    const html = await renderToString(
      createSSRApp({ render: () => h(SubagentRunDetail, { run: restored }) })
    );
    expect(html).toContain("test-provider / test-model");
    expect(html).toContain("call-one");
    expect(html).toContain("1000 ms");
    expect(html).not.toContain("private-fixture-prompt");
    controller.dispose();
  });

  it("marks unfinished calls as interrupted and tolerates corrupt records on restore", () => {
    const run: AgentSubagentRun = {
      parentToolCallId: "spawn",
      subagentRunId: "child",
      subagentId: "reviewer",
      name: "Reviewer",
      task: "Review",
      status: "running",
      runtime,
      startedAt: call.startedAt,
      toolCalls: [],
      processingSteps: [],
      modelCalls: [call]
    };
    const restored = parseStoredSubagentRun({
      ...run,
      modelCalls: [call, { status: "broken" }]
    })!;
    expect(restored.modelCalls).toHaveLength(1);
    expect(restored.modelCalls![0]!.status).toBe("interrupted");
    expect(restored.modelCalls![0]).not.toHaveProperty("snapshot");
  });
});
