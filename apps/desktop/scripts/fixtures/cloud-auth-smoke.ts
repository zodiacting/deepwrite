import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import {
  CommandEnvelopeSchema,
  createEnvelope,
  type SystemEventEnvelope
} from "@maomaoxiezuo/contracts";
import { UtilitySupervisor } from "../../src/main/supervisor";
import {
  authorizeMainInternalCommand,
  AGENT_CORE_QUERY_COMMANDS
} from "../../src/main/internal-command-authorizer";
import { handleMaomaoCredentialCommand } from "../../src/main/maomao-credential-bridge";
import { maomaoAuthService } from "../../src/main/services/maomaoAuthService";

/** Actual built Agent, Main supervisor, SDK SSE and tool execution; isolated fake account only. */
export async function runCloudAuthSmoke(profile: string): Promise<void> {
  const sessionId = randomUUID();
  let version = 0;
  let refreshes = 0;
  let requests = 0;
  let toolNext = true;
  let rejectNext = false;
  const token = () => `invalid-auth-smoke-${version}`;
  const original = maomaoAuthService.getBootstrapCredential;
  const events: SystemEventEnvelope[] = [];
  let drained: (() => void) | undefined;
  const supervisor = new UtilitySupervisor({
    onUtilityEvent(event) {
      events.push(event);
      if (event.type === "agent.run_drained") drained?.();
    },
    onUnexpectedExit(worker, reason) {
      throw new Error(`${worker}: ${reason}`);
    },
    onWorkerRestarted() {},
    internalCommandAllowlist: { core: AGENT_CORE_QUERY_COMMANDS },
    internalCommandAuthorize: (context) =>
      authorizeMainInternalCommand(context, new Map()),
    internalCommandHandle: handleMaomaoCredentialCommand
  });
  const server = createServer(async (request, response) => {
    try {
      assert.equal(request.url, "/api/desktop/writing/llm");
      assert.equal(request.headers.authorization, `Bearer ${token()}`);
      requests += 1;
      if (rejectNext) {
        rejectNext = false;
        response
          .writeHead(401, { "content-type": "application/json" })
          .end(JSON.stringify({ code: "UNAUTHORIZED", category: "AUTH" }));
        return;
      }
      for await (const _chunk of request) {
        /* Drain the request. */
      }
      const delta = toolNext
        ? {
            role: "assistant",
            tool_calls: [
              {
                index: 0,
                id: `test-tool-${version}`,
                type: "function",
                function: {
                  name: "load_skill",
                  arguments: JSON.stringify({ name: "Smoke method" })
                }
              }
            ]
          }
        : { role: "assistant", content: "auth smoke completed" };
      const finish = toolNext ? "tool_calls" : "stop";
      rejectNext = toolNext;
      toolNext = !toolNext;
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(
        [
          { id: "test", choices: [{ index: 0, delta, finish_reason: null }] },
          {
            id: "test",
            choices: [{ index: 0, delta: {}, finish_reason: finish }],
            usage: {
              prompt_tokens: 20,
              completion_tokens: 10,
              total_tokens: 30
            }
          }
        ]
          .map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`)
          .join("") + "data: [DONE]\n\n"
      );
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  try {
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const baseUrl = `http://127.0.0.1:${address.port}`;
    maomaoAuthService.getBootstrapCredential = async (options) => {
      assert.equal(options?.sessionId, sessionId);
      if (options?.rejectedAccessToken === token()) {
        version += 1;
        refreshes += 1;
      }
      return { baseUrl, sessionId, accessToken: token() };
    };
    process.env.MAOMAOXIEZUO_USER_DATA_PATH = profile;
    process.env.MAOMAOXIEZUO_MAIN_INSTANCE_ID = randomUUID();
    delete process.env.MAOMAOXIEZUO_LEGACY_DATA_ROOT;
    delete process.env.MAOMAOXIEZUO_LEGACY_DATA_ROOTS;
    supervisor.startAll();
    const health = await supervisor.collectHealth();
    assert.equal(health.status, "ok");
    for (let round = 0; round < 5; round += 1) {
      events.length = 0;
      const done = new Promise<void>((resolve) => {
        drained = resolve;
      });
      const result = await supervisor.requestCommand(
        "agent",
        CommandEnvelopeSchema.parse(
          createEnvelope(
            "agent.prompt",
            {
              sessionId: "auth-smoke-conversation",
              message: `smoke-round-${round}`,
              runtimeConfig: {
                id: "test",
                label: "Test writer",
                provider: "maomao",
                modelId: "test-writer",
                api: "openai-completions",
                baseUrl,
                apiKey: "invalid-stale-snapshot",
                cloudAuthSessionId: sessionId,
                reasoning: false,
                defaultThinkingLevel: "off",
                thinkingLevelOptions: ["low"],
                temperatureOptions: [0.1, 0.7, 1],
                contextWindow: 128000,
                maxTokens: 2048
              },
              workspaceContext: {
                attachedSkills: [
                  {
                    id: "cloud:smoke-method",
                    source: "attached-skill",
                    title: "Smoke method",
                    content: "Read-only fixture method.",
                    kind: "general"
                  }
                ]
              }
            },
            {
              id: `auth-smoke-${round}`,
              context: { sessionId: "auth-smoke-conversation" }
            }
          )
        ),
        15000
      );
      assert.equal(result.status, "accepted");
      await done;
      assert.deepEqual(
        events.filter((event) => event.type === "agent.error"),
        []
      );
      const completed = events.filter(
        (event) => event.type === "tool.execution_completed"
      );
      assert.equal(completed.length, 2, "one preparation and one model tool");
      assert.equal(
        completed.filter((event) =>
          event.payload.toolCallId.includes(":selected-skill:")
        ).length,
        1,
        "selected method must load once per run"
      );
      assert.equal(
        completed.filter((event) =>
          event.payload.toolCallId.startsWith("test-tool-")
        ).length,
        1,
        "401 must not repeat the completed model tool"
      );
      assert.ok(JSON.stringify(events).includes("auth smoke completed"));
      assert.ok(!JSON.stringify(events).includes("invalid-auth-smoke"));
    }
    assert.equal(refreshes, 5);
    assert.equal(requests, 15);
    console.log("MAOMAOXIEZUO_CLOUD_AUTH_SMOKE_OK");
  } finally {
    await supervisor.shutdownAll();
    maomaoAuthService.getBootstrapCredential = original;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
