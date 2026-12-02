import type {
  AgentProviderRuntimeConfig,
  ThinkingLevel as ConfiguredThinkingLevel
} from "@maomaoxiezuo/contracts";
import { fetchMaomaoAuthenticated } from "./maomao-authenticated-fetch";

/** Fallback bounded timeout for older cloud gateways without client-controlled mode. */
export const MAOMAO_WRITING_FALLBACK_TIMEOUT_MS = 360_000;

/** Use Pi's serializers and SSE parsers with the authenticated writing envelope. */
export function createMaomaoWritingFetch(
  config: AgentProviderRuntimeConfig,
  accessToken: string,
  fetcher: typeof fetch = globalThis.fetch,
  configuredThinkingLevel?: ConfiguredThinkingLevel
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
          deadlineMode: "client-controlled",
          timeoutMs: MAOMAO_WRITING_FALLBACK_TIMEOUT_MS,
          ...(configuredThinkingLevel
            ? { thinkingLevel: configuredThinkingLevel }
            : {}),
          requestBody
        }),
        // Rely on caller cancellation (idle timers, subagent deadlines, and
        // connection-test timeouts) instead of a fixed wall-clock timer that
        // cuts off active reasoning/streaming mid-generation.
        signal: request.signal,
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
