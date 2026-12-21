import type { maomaoAuthService } from "../../../main/services/maomaoAuthService";
import type { ReferenceContext } from "./reference-cache";
export type AuthService = Pick<
  typeof maomaoAuthService,
  "getBootstrapCredential"
>;
export type SignedObject = { url: string; expiresAt: string };
export class NetworkFailure extends Error {}
export class AccessDenied extends Error {
  constructor() {
    super("UNAUTHORIZED：官方参考书库未授权，请重新登录或检查权限。");
  }
}
function denied(value: unknown, depth = 0): boolean {
  if (depth > 4) return false;
  if (typeof value === "string")
    return /\b(?:UNAUTHORIZED|FORBIDDEN_REFERENCE_KEY)\b/u.test(value);
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.status === 401 ||
    v.status === 403 ||
    denied(v.status, depth + 1) ||
    denied(v.errorCode, depth + 1) ||
    denied(v.code, depth + 1) ||
    denied(v.error, depth + 1) ||
    denied(v.message, depth + 1)
  );
}
export function signBatches(
  entries: readonly { key: string; bookId?: string }[]
) {
  const result: { keys: string[]; bookIds: string[] }[] = [];
  let keys = new Set<string>(),
    bookIds = new Set<string>();
  for (const { key, bookId } of entries) {
    if (
      keys.size >= 64 ||
      (bookId && !bookIds.has(bookId) && bookIds.size >= 8)
    ) {
      result.push({ keys: [...keys], bookIds: [...bookIds] });
      keys = new Set();
      bookIds = new Set();
    }
    if (key.includes("/blobs/ch/") && !bookId)
      throw new Error("参考书章节缺少书目标识。");
    keys.add(key);
    if (bookId) bookIds.add(bookId);
  }
  if (keys.size) result.push({ keys: [...keys], bookIds: [...bookIds] });
  return result;
}
export class ReferenceTransport {
  constructor(
    private readonly auth: AuthService | undefined,
    private readonly fetcher: typeof fetch,
    private readonly check: (ctx: ReferenceContext) => void,
    private readonly revoke: (ctx: ReferenceContext) => Promise<never>
  ) {}
  private async send(
    ctx: ReferenceContext,
    url: URL,
    init: RequestInit,
    timeout: number
  ) {
    this.check(ctx);
    let response: Response;
    try {
      response = await this.fetcher(url, {
        ...init,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(timeout)])
      });
    } catch (error) {
      this.check(ctx);
      if (denied(error)) return this.revoke(ctx);
      if (
        error instanceof Error &&
        /TimeoutError|network|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|offline/iu.test(
          `${error.name} ${error.message}`
        )
      )
        throw new NetworkFailure("参考书库网络暂不可用。");
      throw error;
    }
    this.check(ctx);
    // A 401 can mean the current desktop access token has just expired. The
    // caller owns the bounded refresh-and-retry once; a 403 is a real access
    // denial and must revoke the cached private reference state immediately.
    if (response.status === 403) {
      void response.body?.cancel().catch(() => undefined);
      return this.revoke(ctx);
    }
    if (response.status === 401) return response;
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      this.check(ctx);
      if (denied(body)) return this.revoke(ctx);
      if ([408, 502, 503, 504].includes(response.status))
        throw new NetworkFailure("参考书库服务暂不可用。");
      throw new Error(`官方参考书库请求失败（HTTP ${response.status}）。`);
    }
    return response;
  }
  async request<T>(
    ctx: ReferenceContext,
    path: string,
    init: RequestInit = {}
  ) {
    let rejectedAccessToken: string | undefined;
    for (const forceRefresh of [false, true]) {
      this.check(ctx);
      const credential = await this.auth
        ?.getBootstrapCredential({
          forceRefresh,
          ...(rejectedAccessToken ? { rejectedAccessToken } : {})
        })
        .catch((error) => {
          this.check(ctx);
          if (denied(error)) return this.revoke(ctx);
          throw error;
        });
      this.check(ctx);
      if (
        !credential?.accessToken ||
        (credential.userId && credential.userId !== ctx.accountId)
      )
        return this.revoke(ctx);
      const base = credential.baseUrl.replace(/\/+$/u, "");
      const target = new URL(path, `${base}/`);
      if (
        target.origin !== new URL(base).origin ||
        !/^\/api\/desktop\/fusion-library\/(?:manifest|sign)$/u.test(
          target.pathname
        )
      )
        throw new Error("参考书库请求路径无效。");
      const response = await this.send(
        ctx,
        target,
        {
          ...init,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${credential.accessToken}`,
            ...credential.headers
          }
        },
        20000
      );
      this.check(ctx);
      if (response.status === 401) {
        void response.body?.cancel().catch(() => undefined);
        if (forceRefresh) return this.revoke(ctx);
        rejectedAccessToken = credential.accessToken;
        continue;
      }
      const result: unknown = await response.json();
      this.check(ctx);
      if (denied(result)) return this.revoke(ctx);
      return result as T;
    }
    return this.revoke(ctx);
  }
  async download(ctx: ReferenceContext, url: string, maxBytes: number) {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.hash
    )
      throw new Error("参考书库下载地址不安全。");
    const response = await this.send(ctx, parsed, {}, 45000);
    this.check(ctx);
    if (Number(response.headers.get("content-length")) > maxBytes) {
      void response.body?.cancel().catch(() => undefined);
      throw new Error("参考书库对象超过下载大小限制。");
    }
    if (!response.body) return Buffer.alloc(0);
    const reader = response.body.getReader(),
      chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const part = await reader.read();
        this.check(ctx);
        if (part.done) break;
        size += part.value.byteLength;
        if (size > maxBytes) {
          void reader.cancel().catch(() => undefined);
          throw new Error("参考书库对象超过下载大小限制。");
        }
        chunks.push(part.value);
      }
    } finally {
      reader.releaseLock();
    }
    return Buffer.concat(chunks, size);
  }
  async sign(
    ctx: ReferenceContext,
    entries: readonly { key: string; bookId?: string }[]
  ) {
    const output = new Map<string, SignedObject>();
    for (const { keys, bookIds } of signBatches(entries)) {
      const value = await this.request<{ urls?: Record<string, SignedObject> }>(
        ctx,
        "/api/desktop/fusion-library/sign",
        {
          method: "POST",
          body: JSON.stringify({ keys, ...(bookIds.length ? { bookIds } : {}) })
        }
      );
      this.check(ctx);
      for (const key of keys) {
        const signed = value.urls?.[key];
        if (!signed?.url || !signed.expiresAt)
          throw new Error("参考书库签名对象缺失。");
        output.set(key, signed);
      }
    }
    this.check(ctx);
    return output;
  }
}
