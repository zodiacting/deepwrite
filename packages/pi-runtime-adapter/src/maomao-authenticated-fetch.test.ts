import { describe, expect, it, vi } from "vitest";
import type {
  AgentProviderRuntimeConfig,
  MaomaoCloudCredential,
  MaomaoCredentialRequest
} from "@maomaoxiezuo/contracts";
import {
  withMaomaoCredentialProvider,
  MaomaoCredentialError
} from "./maomao-auth-token";
import { createMaomaoWritingFetch } from "./maomao-writing-fetch";
import { fetchMaomaoAuthenticated } from "./maomao-authenticated-fetch";
import { searchMaomaoCloud } from "./maomao-web-search-client";

const config: AgentProviderRuntimeConfig = {
  id: "test-writer",
  label: "Test",
  provider: "maomao",
  modelId: "test-writer",
  api: "openai-completions",
  baseUrl: "https://cloud.example.test",
  reasoning: false,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["low"],
  temperatureOptions: [0.1, 0.7, 1],
  apiKey: "invalid-snapshot-token",
  cloudAuthSessionId: "00000000-0000-4000-8000-000000000001",
  cloudAuthHeaders: { "x-team-id": "stale-test-team" }
};
const endpoint = new URL("/api/desktop/writing/llm", config.baseUrl);
const credential = (
  token = "invalid-current-token"
): MaomaoCloudCredential => ({
  baseUrl: config.baseUrl,
  accessToken: token,
  headers: { "x-organization-id": "test-org" }
});
const init = { method: "POST", body: JSON.stringify({ test: true }) };

describe("per-request Main account credentials", () => {
  it("keeps the login-expired guidance when search credential renewal is rejected", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      withMaomaoCredentialProvider(
        async () => {
          throw new MaomaoCredentialError("毛毛登录已失效，请重新登录后继续。");
        },
        () =>
          searchMaomaoCloud(
            config,
            { query: "public test", count: 1 },
            { fetch: fetcher }
          )
      )
    ).rejects.toThrow("重新登录");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("resolves credentials again after each tool turn and replays only the rejected request", async () => {
    const provider = vi.fn(async (_request: MaomaoCredentialRequest) =>
      credential()
    );
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response("first"))
      .mockResolvedValueOnce(new Response("second"));
    await withMaomaoCredentialProvider(provider, async () => {
      const send = createMaomaoWritingFetch(config, config.apiKey, fetcher);
      expect(
        await (
          await send(new URL("/chat/completions", config.baseUrl), init)
        ).text()
      ).toBe("first");
      provider.mockResolvedValue(credential("invalid-next-token"));
      expect(
        await (
          await send(new URL("/chat/completions", config.baseUrl), init)
        ).text()
      ).toBe("second");
    });
    expect(provider).toHaveBeenNthCalledWith(2, {
      sessionId: config.cloudAuthSessionId,
      rejectedAccessToken: "invalid-current-token"
    });
    const sent = fetcher.mock.calls.map(([, options]) => options!);
    expect(sent[0]!.body).toBe(sent[1]!.body);
    expect(new Headers(sent[0]!.headers).get("authorization")).toBe(
      "Bearer invalid-current-token"
    );
    expect(new Headers(sent[2]!.headers).get("authorization")).toBe(
      "Bearer invalid-next-token"
    );
    expect(new Headers(sent[2]!.headers).get("x-team-id")).toBeNull();
    expect(new Headers(sent[2]!.headers).get("x-organization-id")).toBe(
      "test-org"
    );
  });

  it("keeps parallel command contexts isolated", async () => {
    const send = (token: string) =>
      withMaomaoCredentialProvider(
        async () => {
          await new Promise<void>((resolve) => setImmediate(resolve));
          return credential(token);
        },
        () =>
          fetchMaomaoAuthenticated(
            config,
            endpoint,
            init,
            async (_input, options) =>
              new Response(new Headers(options?.headers).get("authorization"))
          )
      );
    const responses = await Promise.all([
      send("invalid-token-a"),
      send("invalid-token-b")
    ]);
    expect(
      await Promise.all(responses.map((response) => response.text()))
    ).toEqual(["Bearer invalid-token-a", "Bearer invalid-token-b"]);
  });

  it("bounds 401 recovery to one retry and hides raw auth response bodies", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        Response.json(
          { code: "UNAUTHORIZED", secret: "raw-server-detail" },
          { status: 401 }
        )
      );
    await expect(
      withMaomaoCredentialProvider(
        async () => credential(),
        () => fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
      )
    ).rejects.toThrow("重新登录");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it.each([403, 429, 500])(
    "leaves status %s to existing error handling without replay",
    async (status) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status }));
      const response = await withMaomaoCredentialProvider(
        async () => credential(),
        () => fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
      );
      expect(response.status).toBe(status);
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  );

  it("does not refresh an upstream provider's rejected API key", async () => {
    const provider = vi.fn(async () => credential());
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, {
        status: 401,
        headers: { "x-writing-agent-llm-proxy": "1" }
      })
    );
    await expect(
      withMaomaoCredentialProvider(provider, () =>
        fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
      )
    ).rejects.toThrow("模型线路鉴权失败");
    expect(provider).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("never falls back to the snapshot when the Main bridge or login is unavailable", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
    ).rejects.toThrow("凭证通道不可用");
    await expect(
      withMaomaoCredentialProvider(
        async () => {
          throw new Error("登录已失效");
        },
        () => fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
      )
    ).rejects.toThrow("登录已失效");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects a changed cloud origin before sending credentials", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      withMaomaoCredentialProvider(
        async () => ({
          ...credential(),
          baseUrl: "https://other.example.test"
        }),
        () => fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
      )
    ).rejects.toThrow("服务已变化");
    await expect(
      fetchMaomaoAuthenticated(
        config,
        new URL("https://other.example.test"),
        init,
        fetcher
      )
    ).rejects.toThrow("端点无效");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("cancels while waiting for credentials without replaying or sending afterward", async () => {
    const controller = new AbortController();
    let finish!: (value: MaomaoCloudCredential) => void;
    const provider = vi.fn(
      () =>
        new Promise<MaomaoCloudCredential>((resolve) => {
          finish = resolve;
        })
    );
    const fetcher = vi.fn<typeof fetch>();
    const pending = withMaomaoCredentialProvider(provider, () =>
      fetchMaomaoAuthenticated(
        config,
        endpoint,
        { ...init, signal: controller.signal },
        fetcher
      )
    );
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    finish(credential());
    await Promise.resolve();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("preserves a successful SSE stream without replay after streaming begins", async () => {
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("data: hello\n\n"));
          controller.error(new Error("stream interrupted"));
        }
      }),
      { headers: { "content-type": "text/event-stream" } }
    );
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    const result = await withMaomaoCredentialProvider(
      async () => credential(),
      () => fetchMaomaoAuthenticated(config, endpoint, init, fetcher)
    );
    await expect(result.text()).rejects.toThrow("stream interrupted");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("renews cloud search credentials through the same bridge", async () => {
    const provider = vi.fn(async () => credential());
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({
          success: true,
          data: { query: "public test", results: [] }
        })
      );
    expect(
      await withMaomaoCredentialProvider(provider, () =>
        searchMaomaoCloud(
          config,
          { query: "public test", count: 1 },
          { fetch: fetcher }
        )
      )
    ).toEqual([]);
    expect(provider).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
