import {
  CloudWebSearchRequestSchema,
  CloudWebSearchResponseSchema,
  isMaomaoWebSearchCompatible,
  type AgentProviderRuntimeConfig,
  type CloudWebSearchHit,
  type CloudWebSearchRequest
} from "@maomaoxiezuo/contracts";
import { fetchMaomaoAuthenticated } from "./maomao-authenticated-fetch";
import { MaomaoCredentialError } from "./maomao-auth-token";

const RESPONSE_LIMIT_BYTES = 2 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 20_000;

class CloudWebSearchError extends Error {}

function failureFor(status: number): CloudWebSearchError {
  if (status === 401)
    return new CloudWebSearchError(
      "毛毛登录已失效，请重新登录后再使用联网搜索。"
    );
  if (status === 402)
    return new CloudWebSearchError(
      "云端搜索服务余额不足，请稍后重试或联系管理员。"
    );
  if (status === 403)
    return new CloudWebSearchError("当前账号暂时不能使用云端搜索。");
  if (status === 400 || status === 413)
    return new CloudWebSearchError("搜索请求无效，请精简公开查询词后重试。");
  if (status === 429)
    return new CloudWebSearchError("联网搜索请求过于频繁，请稍后重试。");
  if (status === 408 || status === 504)
    return new CloudWebSearchError("联网搜索超时，请稍后重试。");
  return new CloudWebSearchError("云端搜索暂时不可用，本次没有获得搜索结果。");
}

async function readBoundedJson(
  response: Response,
  signal: AbortSignal
): Promise<unknown> {
  if (
    !response.body ||
    Number(response.headers.get("content-length")) > RESPONSE_LIMIT_BYTES
  ) {
    await response.body?.cancel().catch(() => undefined);
    throw new CloudWebSearchError("云端搜索结果超过大小限制或为空。");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    signal.throwIfAborted();
    for (;;) {
      const next = await reader.read();
      signal.throwIfAborted();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > RESPONSE_LIMIT_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new CloudWebSearchError("云端搜索结果超过大小限制。");
      }
      text += decoder.decode(next.value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export interface MaomaoWebSearchClientOptions {
  signal?: AbortSignal;
  fetch?: typeof globalThis.fetch;
  /** Tests may shorten the timeout without waiting for a real network. */
  timeoutMs?: number;
}

/** Only the existing desktop token is sent, and only to its cloud origin. */
export async function searchMaomaoCloud(
  config: AgentProviderRuntimeConfig,
  input: CloudWebSearchRequest,
  options: MaomaoWebSearchClientOptions = {}
): Promise<CloudWebSearchHit[]> {
  if (
    !isMaomaoWebSearchCompatible(config) ||
    (!config.apiKey.trim() && !config.cloudAuthSessionId)
  )
    throw new Error("请先登录毛毛账号并选择云端 writing 模型。");
  const request = CloudWebSearchRequestSchema.safeParse(input);
  if (!request.success)
    throw new Error("搜索词须为 1–128 个字符，结果条数须为 1–10。");
  const endpoint = new URL("/api/desktop/writing/search", config.baseUrl);
  const signal = AbortSignal.any([
    ...(options.signal ? [options.signal] : []),
    AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS)
  ]);
  try {
    signal.throwIfAborted();
    const response = await fetchMaomaoAuthenticated(
      config,
      endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.data),
        redirect: "error",
        signal
      },
      options.fetch
    );
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      // The server's error body can contain upstream data; never surface it.
      throw failureFor(response.status);
    }
    const body = CloudWebSearchResponseSchema.safeParse(
      await readBoundedJson(response, signal)
    );
    if (!body.success)
      throw new CloudWebSearchError("云端搜索返回了无效结果。");
    return body.data.data.results.slice(0, request.data.count);
  } catch (error) {
    if (options.signal?.aborted) throw options.signal.reason;
    if (signal.aborted) throw failureFor(504);
    if (
      error instanceof CloudWebSearchError ||
      error instanceof MaomaoCredentialError
    )
      throw error;
    throw new Error("云端搜索暂时不可用，本次没有获得搜索结果。");
  }
}
