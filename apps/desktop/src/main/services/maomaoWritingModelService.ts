import {
  AgentProviderRuntimeConfigSchema,
  type AgentProviderRuntimeConfig,
  type ModelConfigInput
} from "@maomaoxiezuo/contracts";
import {
  parseMaomaoWritingCatalog,
  type MaomaoWritingCatalog
} from "../maomao-writing-models";
import { maomaoAuthService } from "./maomaoAuthService";
import { describeMaomaoAuthError } from "./maomao-auth-error";

export class WritingCatalogError extends Error {}

async function catalogRejection(
  response: Response
): Promise<WritingCatalogError> {
  const prefix = `云端写作模型目录请求失败（HTTP ${response.status}）。`;
  if (response.status !== 400) {
    await response.body?.cancel().catch(() => {});
    return new WritingCatalogError(prefix);
  }
  // Only classify known diagnostics. Never forward headers or the response body.
  const reader = response.body?.getReader();
  const chunk = await reader?.read().catch(() => undefined);
  await reader?.cancel().catch(() => {});
  const text = new TextDecoder().decode(chunk?.value?.subarray(0, 8192));
  const detail = text.match(
    /"code"\s*:\s*"((?:[A-Z][A-Z0-9]*_){1,8}(?:INVALID|MISSING|REQUIRED|UNSUPPORTED|MISMATCH|CONFLICT|NOT_FOUND|DUPLICATED|DUPLICATE))"/u
  )?.[1];
  if (detail && detail.length <= 80)
    return new WritingCatalogError(
      `${prefix}请联系管理员核对配置（${detail}）。`
    );
  const reason = /MODEL_PAYLOAD_INVALID|PROVIDER_PAYLOAD_INVALID/u.test(text)
    ? "账号的模型或提供商配置损坏，请联系管理员。"
    : /plain HTTP request was sent to HTTPS port/iu.test(text)
      ? "服务要求使用 HTTPS，请核对云端配置。"
      : /header or cookie too large|request header fields too large/iu.test(
            text
          )
        ? "网关拒绝了过长的请求头。"
        : /INVALID_PARAMS/u.test(text)
          ? "云端参数校验未通过，请联系管理员核对配置。"
          : /<html|<!doctype/iu.test(text)
            ? "网关返回了错误页面，请核对网络与服务配置。"
            : /application\/json/iu.test(
                  response.headers.get("content-type") ?? ""
                )
              ? "云端接口拒绝了目录请求，请联系管理员。"
              : "未收到模型目录，请检查网络与代理设置。";
  return new WritingCatalogError(prefix + reason);
}

export function catalogFailureMessage(error: unknown): string {
  return error instanceof WritingCatalogError
    ? error.message
    : describeMaomaoAuthError(error);
}

export class MaomaoWritingModelService {
  private epoch = 0;
  private cached:
    | {
        baseUrl: string;
        userId: string | undefined;
        sessionId: string;
        expires: number;
        catalog: MaomaoWritingCatalog;
      }
    | undefined;
  private pending:
    { sessionId: string; task: Promise<MaomaoWritingCatalog> } | undefined;

  invalidate(): void {
    this.epoch += 1;
    this.cached = undefined;
    this.pending = undefined;
  }

  async getCatalog(refresh = false): Promise<MaomaoWritingCatalog> {
    const credential = await maomaoAuthService.getBootstrapCredential();
    if (!credential?.accessToken) {
      this.invalidate();
      throw new WritingCatalogError("请登录毛毛账号以加载云端写作模型。");
    }
    if (
      !refresh &&
      this.cached?.baseUrl === credential.baseUrl &&
      this.cached.sessionId === credential.sessionId &&
      this.cached.userId === credential.userId &&
      this.cached.expires > Date.now()
    )
      return this.cached.catalog;
    if (this.pending?.sessionId === credential.sessionId)
      return this.pending.task;
    if (this.pending) this.invalidate();
    const epoch = this.epoch;
    this.cached = undefined;
    const task = this.fetchCatalog(epoch, credential.sessionId).finally(() => {
      if (this.pending?.task === task) this.pending = undefined;
    });
    this.pending = { sessionId: credential.sessionId, task };
    return task;
  }

  private async fetchCatalog(
    epoch: number,
    sessionId: string
  ): Promise<MaomaoWritingCatalog> {
    let rejectedAccessToken: string | undefined;
    for (const forceRefresh of [false, true]) {
      const credential = await maomaoAuthService.getBootstrapCredential({
        forceRefresh,
        sessionId,
        ...(rejectedAccessToken ? { rejectedAccessToken } : {})
      });
      if (!credential?.accessToken)
        throw new WritingCatalogError("毛毛登录已失效，请重新登录。");
      const response = await fetch(
        credential.baseUrl.replace(/\/+$/u, "") + "/api/user/models",
        {
          cache: "no-store",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${credential.accessToken}`,
            ...credential.headers
          },
          redirect: "error",
          signal: AbortSignal.timeout(15_000)
        }
      );
      if (response.status === 401 && !forceRefresh) {
        rejectedAccessToken = credential.accessToken;
        await response.body?.cancel();
        continue;
      }
      if (!response.ok) throw await catalogRejection(response);
      const text = await response.text();
      if (text.length > 2_000_000)
        throw new WritingCatalogError("云端写作模型目录超过大小限制。");
      let catalog: MaomaoWritingCatalog;
      try {
        catalog = parseMaomaoWritingCatalog(JSON.parse(text));
      } catch {
        throw new WritingCatalogError(
          "云端写作模型目录格式不兼容，请刷新或联系管理员。"
        );
      }
      if (epoch !== this.epoch)
        throw new WritingCatalogError("毛毛账号已变化，请重试。");
      this.cached = {
        sessionId,
        baseUrl: credential.baseUrl,
        userId: credential.userId,
        expires: Date.now() + 30_000,
        catalog
      };
      return catalog;
    }
    throw new WritingCatalogError("毛毛登录已失效，请重新登录。");
  }

  async resolveRuntime(
    model: ModelConfigInput
  ): Promise<AgentProviderRuntimeConfig> {
    const epoch = this.epoch;
    const catalog = await this.getCatalog();
    const current = catalog.models.find(
      (entry) => entry.id === model.id || entry.modelId === model.modelId
    );
    if (!current)
      throw new Error(
        "所选云端 writing 模型已不可用，请刷新模型配置后重新选择。"
      );
    const credential = await maomaoAuthService.getBootstrapCredential({
      ...(this.cached ? { sessionId: this.cached.sessionId } : {})
    });
    if (
      !credential?.accessToken ||
      epoch !== this.epoch ||
      this.cached?.catalog !== catalog
    )
      throw new Error("模型授权已变化，请重新选择模型。");
    return AgentProviderRuntimeConfigSchema.parse({
      ...current,
      baseUrl: credential.baseUrl.replace(/\/+$/u, ""),
      apiKey: credential.accessToken,
      cloudAuthSessionId: credential.sessionId,
      cloudAuthHeaders: credential.headers
    });
  }
}

export const maomaoWritingModelService = new MaomaoWritingModelService();
