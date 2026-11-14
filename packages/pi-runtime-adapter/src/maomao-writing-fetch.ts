import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";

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
    if (!accessToken)
      throw new Error("请先登录毛毛账号后再调用云端 writing 模型。");
    const requestBody = JSON.parse(await request.text()) as Record<
      string,
      unknown
    >;
    requestBody.model = config.modelId;
    const headers = new Headers({
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`
    });
    for (const [key, value] of Object.entries(config.cloudAuthHeaders || {})) {
      if (value) headers.set(key, value);
    }
    return fetcher(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        projectId: "maomaoxiezuo",
        action: "writing_generate",
        requestKind: "agent",
        timeoutMs: 180_000,
        requestBody
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(180_000)]),
      redirect: "error"
    });
  };
}
