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

export class MaomaoWritingModelService {
  private epoch = 0;
  private cached:
    | {
        baseUrl: string;
        userId: string | undefined;
        expires: number;
        catalog: MaomaoWritingCatalog;
      }
    | undefined;
  private pending: Promise<MaomaoWritingCatalog> | undefined;

  invalidate(): void {
    this.epoch += 1;
    this.cached = undefined;
    this.pending = undefined;
  }

  async getCatalog(): Promise<MaomaoWritingCatalog> {
    const credential = await maomaoAuthService.getBootstrapCredential();
    if (!credential?.accessToken) {
      this.invalidate();
      return {
        models: [],
        defaultModelId: "",
        message: "请登录毛毛账号以加载云端 writing 模型。"
      };
    }
    if (
      this.cached?.baseUrl === credential.baseUrl &&
      this.cached.userId === credential.userId &&
      this.cached.expires > Date.now()
    )
      return this.cached.catalog;
    if (this.pending) return this.pending;
    const epoch = this.epoch;
    const task = this.fetchCatalog(epoch).finally(() => {
      if (this.pending === task) this.pending = undefined;
    });
    this.pending = task;
    return task;
  }

  private async fetchCatalog(epoch: number): Promise<MaomaoWritingCatalog> {
    let rejectedAccessToken: string | undefined;
    for (const forceRefresh of [false, true]) {
      const credential = await maomaoAuthService.getBootstrapCredential({
        forceRefresh,
        ...(rejectedAccessToken ? { rejectedAccessToken } : {})
      });
      if (!credential?.accessToken)
        throw new Error("毛毛登录已失效，请重新登录。");
      const response = await fetch(
        credential.baseUrl.replace(/\/+$/u, "") + "/api/user/models",
        {
          headers: {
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
      if (!response.ok)
        throw new Error(
          `云端 writing 模型目录请求失败（HTTP ${response.status}）。`
        );
      const text = await response.text();
      if (text.length > 2_000_000)
        throw new Error("云端 writing 模型目录超过大小限制。");
      const catalog = parseMaomaoWritingCatalog(JSON.parse(text));
      if (epoch !== this.epoch) throw new Error("毛毛账号已变化，请重试。");
      this.cached = {
        baseUrl: credential.baseUrl,
        userId: credential.userId,
        expires: Date.now() + 30_000,
        catalog
      };
      return catalog;
    }
    throw new Error("毛毛登录已失效，请重新登录。");
  }

  async resolveRuntime(
    model: ModelConfigInput
  ): Promise<AgentProviderRuntimeConfig> {
    const catalog = await this.getCatalog();
    const current = catalog.models.find(
      (entry) => entry.id === model.id || entry.modelId === model.modelId
    );
    if (!current)
      throw new Error(
        "所选云端 writing 模型已不可用，请刷新模型配置后重新选择。"
      );
    const credential = await maomaoAuthService.getBootstrapCredential();
    if (!credential?.accessToken) throw new Error("请先登录毛毛账号。");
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
