import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { fetchMaomaoAuthenticated } from "./maomao-authenticated-fetch";

/** Use Pi's serializers and SSE parsers with the authenticated writing envelope. */
export function createMaomaoWritingFetch(
  config: AgentProviderRuntimeConfig,
  accessToken: string,
  fetcher: typeof fetch = globalThis.fetch
): typeof fetch {
  const base = new URL(config.baseUrl);
  const endpoint = new URL("/api/desktop/writing/llm", base);
  return async (input, init) => {
    const request = new Request(input, init);
    const target = new URL(request.url);
    if (
      target.origin !== base.origin ||
      !["/chat/completions", "/responses"].includes(target.pathname) ||
      request.method !== "POST"
    ) {
      throw new Error("毛毛 writing 请求端点无效。");
    }
    if (!accessToken && !config.cloudAuthSessionId)
      throw new Error("请先登录毛毛账号后再调用云端 writing 模型。");
    const requestBody = JSON.parse(await request.text()) as Record<
      string,
      unknown
    >;
    requestBody.model = config.modelId;
    const response = await fetchMaomaoAuthenticated(
      { ...config, apiKey: accessToken },
      endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "maomaoxiezuo",
          action: "writing_generate",
          requestKind: "agent",
          timeoutMs: 180_000,
          requestBody
        }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(180_000)]),
        redirect: "error"
      },
      fetcher
    );
    if (response.status === 401) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error("毛毛登录已失效，请重新登录后继续。");
    }
    return response;
  };
}
