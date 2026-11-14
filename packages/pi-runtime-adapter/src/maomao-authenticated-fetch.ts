import type {
  AgentProviderRuntimeConfig,
  MaomaoCloudCredential,
  MaomaoCredentialRequest
} from "@maomaoxiezuo/contracts";
import {
  resolveMaomaoCredential,
  MaomaoCredentialError
} from "./maomao-auth-token";

async function credentialFor(
  request: MaomaoCredentialRequest,
  signal?: AbortSignal | null
): Promise<MaomaoCloudCredential> {
  signal?.throwIfAborted();
  const pending = resolveMaomaoCredential(request);
  if (!signal) return pending;
  return new Promise((resolve, reject) => {
    const abort = () => {
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    void pending
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

/** Only a rejected, unstarted HTTP request is replayed; completed tools and SSE are untouched. */
export async function fetchMaomaoAuthenticated(
  config: AgentProviderRuntimeConfig,
  endpoint: URL,
  init: RequestInit,
  fetcher: typeof fetch = globalThis.fetch
): Promise<Response> {
  const origin = new URL(config.baseUrl).origin;
  if (endpoint.origin !== origin) throw new Error("毛毛请求端点无效。");
  let rejectedAccessToken: string | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    init.signal?.throwIfAborted();
    const credential = config.cloudAuthSessionId
      ? await credentialFor(
          {
            sessionId: config.cloudAuthSessionId,
            ...(rejectedAccessToken ? { rejectedAccessToken } : {})
          },
          init.signal
        )
      : {
          baseUrl: config.baseUrl,
          accessToken: config.apiKey,
          headers: config.cloudAuthHeaders
        };
    init.signal?.throwIfAborted();
    if (!credential.accessToken)
      throw new Error("请先登录毛毛账号后再调用云端服务。");
    if (new URL(credential.baseUrl).origin !== origin)
      throw new Error("毛毛账号服务已变化，请重新发起对话。");
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${credential.accessToken}`);
    for (const key of ["x-organization-id", "x-team-id"] as const) {
      headers.delete(key);
      const value = credential.headers?.[key];
      if (value) headers.set(key, value);
    }
    const response = await fetcher(endpoint, {
      ...init,
      headers,
      redirect: "error"
    });
    if (response.status !== 401) return response;
    // Gateway-marked responses came from the model provider, not account auth.
    if (response.headers.get("x-writing-agent-llm-proxy") === "1") {
      await response.body?.cancel().catch(() => undefined);
      throw new Error("云端模型线路鉴权失败，请联系管理员检查模型线路。");
    }
    if (!config.cloudAuthSessionId) return response;
    await response.body?.cancel().catch(() => undefined);
    if (attempt === 1) break;
    rejectedAccessToken = credential.accessToken;
  }
  throw new MaomaoCredentialError("毛毛登录已失效，请重新登录后继续。");
}
