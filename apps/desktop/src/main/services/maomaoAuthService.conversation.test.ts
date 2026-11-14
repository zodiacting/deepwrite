import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import type { UtilityCommandHandlerContext } from "../../utilities/runtime";

const state = vi.hoisted(() => ({ directory: "" }));
vi.mock("electron", () => ({
  app: { getPath: () => state.directory },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(text),
    decryptString: (bytes: Buffer) => bytes.toString()
  }
}));
const baseUrl = "https://cloud.example.test";
let service: (typeof import("./maomaoAuthService"))["maomaoAuthService"];
let withCredentials: typeof import("../../utilities/agent-cloud-credentials").withAgentCloudCredentials;
let writingFetch: typeof import("../../../../../packages/pi-runtime-adapter/src/maomao-writing-fetch").createMaomaoWritingFetch;
let config: AgentProviderRuntimeConfig;
let context: UtilityCommandHandlerContext;
let version: number;
let refreshes: number;
let requests: number;
let rejectNext: boolean;
let rejectRefresh: boolean;
const token = () => `invalid-test-access-${version}`;
const tokens = () => ({
  accessToken: token(),
  refreshToken: `invalid-test-refresh-${version}`,
  accessExpiresAt: new Date(Date.now() + 3600000).toISOString(),
  refreshExpiresAt: new Date(Date.now() + 30 * 86400000).toISOString()
});

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("MAIN_VITE_CLOUD_CONFIG_BASE_URL", baseUrl);
  state.directory = await mkdtemp(join(tmpdir(), "maomao-continuous-auth-"));
  version = 0;
  refreshes = 0;
  requests = 0;
  rejectNext = false;
  rejectRefresh = false;
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/auth/login"))
        return Response.json({
          success: true,
          user: { id: "test-user", name: "test-user" },
          tokens: tokens()
        });
      if (url.pathname.endsWith("/auth/refresh")) {
        refreshes += 1;
        if (rejectRefresh) return new Response(null, { status: 401 });
        expect(JSON.parse(String(init?.body)).refreshToken).toBe(
          `invalid-test-refresh-${version}`
        );
        version += 1;
        return Response.json({ success: true, tokens: tokens() });
      }
      expect(url.pathname).toBe("/api/desktop/writing/llm");
      requests += 1;
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${token()}`
      );
      if (rejectNext) {
        rejectNext = false;
        return new Response(null, { status: 401 });
      }
      return new Response("data: completed\n\n", {
        headers: { "content-type": "text/event-stream" }
      });
    })
  );
  service = (await import("./maomaoAuthService")).maomaoAuthService;
  const { handleMaomaoCredentialCommand } =
    await import("../maomao-credential-bridge");
  withCredentials = (await import("../../utilities/agent-cloud-credentials"))
    .withAgentCloudCredentials;
  writingFetch = (
    await import("../../../../../packages/pi-runtime-adapter/src/maomao-writing-fetch")
  ).createMaomaoWritingFetch;
  await service.login("test-user", "invalid-test-password");
  const initial = (await service.getBootstrapCredential())!;
  config = {
    id: "test",
    label: "Test writer",
    provider: "maomao",
    modelId: "test-writer",
    api: "openai-completions",
    baseUrl,
    apiKey: initial.accessToken!,
    cloudAuthSessionId: initial.sessionId,
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["low"],
    temperatureOptions: [0.1, 0.7, 1]
  };
  context = {
    worker: "agent",
    requestId: "test-parent",
    requestInternalCommand: async (target, command) => {
      const result = await handleMaomaoCredentialCommand({
        source: "agent",
        target,
        message: {
          kind: "utility.internal.command.request",
          worker: "agent",
          target,
          requestId: command.id,
          parentRequestId: "test-parent",
          timeoutMs: 15000,
          command
        }
      });
      if (!result) throw new Error("Unhandled credential request");
      return result;
    }
  };
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(state.directory, { recursive: true, force: true });
});

describe("continuous conversations across credential lifetimes", () => {
  it("keeps the same runtime across 72 simulated hours, repeated refreshes and a rejected token", async () => {
    const send = writingFetch(config, config.apiKey);
    await withCredentials(context, async () => {
      for (let turn = 0; turn < 96; turn += 1) {
        vi.setSystemTime(Date.now() + 45 * 60000);
        if (turn === 23) rejectNext = true;
        expect(
          await (
            await send(new URL("/chat/completions", baseUrl), {
              method: "POST",
              body: JSON.stringify({
                messages: [{ role: "user", content: `test-${turn}` }]
              })
            })
          ).text()
        ).toContain("completed");
      }
    });
    expect(refreshes).toBe(49);
    expect(requests).toBe(97);
    expect(config.apiKey).toBe("invalid-test-access-0");
    expect((await service.getStatus()).authenticated).toBe(true);
  });

  it("shares renewal across parallel model calls and resolves a delayed 401 without another refresh", async () => {
    context.requestInternalCommand = vi.fn(context.requestInternalCommand);
    vi.setSystemTime(Date.now() + 3600000);
    const send = writingFetch(config, config.apiKey);
    await withCredentials(context, () =>
      Promise.all(
        Array.from({ length: 64 }, () =>
          send(new URL("/responses", baseUrl), { method: "POST", body: "{}" })
        )
      )
    );
    expect(refreshes).toBe(1);
    expect(requests).toBe(64);
    // Keep parallel subagents within the bridge's bounded pending-command budget.
    expect(context.requestInternalCommand).toHaveBeenCalledTimes(1);
    const late = await context.requestInternalCommand(
      "core",
      (
        await import("@maomaoxiezuo/contracts")
      ).MaomaoResolveCredentialCommandEnvelopeSchema.parse(
        (await import("@maomaoxiezuo/contracts")).createEnvelope(
          "agent.resolveCloudCredential",
          {
            sessionId: config.cloudAuthSessionId,
            rejectedAccessToken: config.apiKey
          },
          { id: "delayed-401" }
        )
      )
    );
    expect(late.status).toBe("accepted");
    expect(JSON.stringify(late)).not.toContain("invalid-test-refresh");
    expect(refreshes).toBe(1);
  });

  it("stops before model dispatch when the refresh token is revoked", async () => {
    rejectRefresh = true;
    vi.setSystemTime(Date.now() + 3600000);
    await expect(
      withCredentials(context, () =>
        writingFetch(config, config.apiKey)(new URL("/responses", baseUrl), {
          method: "POST",
          body: "{}"
        })
      )
    ).rejects.toThrow("重新登录");
    expect(requests).toBe(0);
    expect((await service.getStatus()).authenticated).toBe(false);
  });

  it("does not continue a cached conversation under a new login", async () => {
    await service.login("test-user", "invalid-test-password");
    await expect(
      withCredentials(context, () =>
        writingFetch(config, config.apiKey)(new URL("/responses", baseUrl), {
          method: "POST",
          body: "{}"
        })
      )
    ).rejects.toThrow("账号已切换");
    expect(requests).toBe(0);
    expect(refreshes).toBe(0);
  });
});
