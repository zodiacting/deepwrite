import type {
  StreamFn,
  ThinkingLevel as PiThinkingLevel
} from "@earendil-works/pi-agent-core";
import {
  normalizeContext,
  type Api,
  type Context,
  type Model,
  type ProviderStreams,
  type SimpleStreamOptions,
  type ThinkingLevelMap
} from "@earendil-works/pi-ai";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { googleGenerativeAIApi } from "@earendil-works/pi-ai/api/google-generative-ai.lazy";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import {
  DEFAULT_CUSTOM_MODEL_CONTEXT_WINDOW,
  DEFAULT_CUSTOM_MODEL_MAX_TOKENS,
  isCloudWebSearchAvailable,
  type AgentProviderRuntimeConfig,
  type ThinkingLevel as ConfiguredThinkingLevel
} from "@maomaoxiezuo/contracts";
import {
  applyProviderToolSchemaCompatibility,
  isOllamaProviderName,
  type ProviderRuntimeCompatibilityOptions
} from "./portable-tool-schema";
import { findProviderModel } from "./provider-model-catalog";
import { enforceProviderToolSchemaCompatibility } from "./provider-tool-schema-compat";
import { applyGoogleClaudeThinkingCompatibility } from "./google-claude-thinking";
import { applyGeminiWritingSafetySettings } from "./gemini-safety";
import { createOpenCodeRequestHeaders } from "./opencode-request-headers";
import {
  isGeminiOpenAIConfig,
  withGeminiOpenAIToolSignatures
} from "./gemini-openai";
import { withGeminiCacheAnchor } from "./gemini-cache-anchor";
import {
  resolveOpenAICompletionsCompat,
  resolveOpenAIResponsesCompat
} from "./provider-completions-compat";
import { isMaomaoProvider } from "./maomao-auth-token";
import { createMaomaoWritingFetch } from "./maomao-writing-fetch";
import {
  appendDeepSeekWebSearchTool,
  isNativeDeepSeekSearch
} from "./deepseek-web-search";
import { recoverUnnamedToolCalls } from "./tool-stream";

/** Streaming requests rely on idle timers and AbortSignal rather than OpenAI SDK's 10-minute default header timeout. */
const DEFAULT_STREAMING_HEADER_TIMEOUT_MS = 60 * 60_000;
const HAJIMI_PROVIDER_MARKER = /hajimi|哈基米|哈吉米/iu;

type ProviderStreamFn = (
  model: Model<Api>,
  context: Context,
  options?: SimpleStreamOptions
) => ReturnType<StreamFn>;

function providerStreams(
  api: AgentProviderRuntimeConfig["api"]
): ProviderStreams {
  if (api === "openai-completions") {
    return openAICompletionsApi();
  }
  if (api === "openai-responses") {
    return openAIResponsesApi();
  }
  if (api === "anthropic-messages") {
    return anthropicMessagesApi();
  }
  return googleGenerativeAIApi();
}

type ProviderRuntimeIdentity = Pick<
  AgentProviderRuntimeConfig,
  "api" | "provider" | "modelId" | "baseUrl"
> &
  Partial<Pick<AgentProviderRuntimeConfig, "requestModelId">>;

export function isHajimiOpenAICompatibility(
  config: ProviderRuntimeIdentity
): boolean {
  return (
    config.api === "openai-completions" &&
    [
      config.provider,
      config.modelId,
      config.requestModelId ?? "",
      config.baseUrl
    ].some((value) => HAJIMI_PROVIDER_MARKER.test(value))
  );
}

function disableParallelToolCalls(payload: unknown): unknown {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return payload;
  }
  const request = payload as Record<string, unknown>;
  if (!Array.isArray(request.tools) || request.tools.length === 0)
    return payload;
  return { ...request, parallel_tool_calls: false };
}

function isOfficialGoogleEndpoint(baseUrl: string): boolean {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    return (
      hostname === "googleapis.com" || hostname.endsWith(".googleapis.com")
    );
  } catch {
    return false;
  }
}

export function toPiThinkingLevel(
  level: ConfiguredThinkingLevel
): PiThinkingLevel {
  if (
    level === "off" ||
    level === "minimal" ||
    level === "low" ||
    level === "medium" ||
    level === "high" ||
    level === "xhigh"
  ) {
    return level;
  }
  // Pi exposes five reasoning carriers. The model-level map below rewrites the
  // xhigh carrier to max or to the user's provider-specific custom value.
  return "xhigh";
}

export function buildWorkspaceProviderRuntimes(
  config: AgentProviderRuntimeConfig,
  temperature?: number,
  configuredThinkingLevel?: ConfiguredThinkingLevel,
  compatibility: ProviderRuntimeCompatibilityOptions = {}
): {
  model: Model<Api>;
  streamFn: ProviderStreamFn;
  spawnStreamFn: ProviderStreamFn;
} {
  const parent = buildProviderRuntime(
    config,
    temperature,
    configuredThinkingLevel,
    compatibility
  );
  if (!compatibility.webSearchEnabled || !isNativeDeepSeekSearch(config)) {
    return { ...parent, spawnStreamFn: parent.streamFn };
  }
  const spawn = buildProviderRuntime(
    config,
    temperature,
    configuredThinkingLevel,
    { ...compatibility, webSearchEnabled: false }
  );
  return { ...parent, spawnStreamFn: spawn.streamFn };
}

/** @internal Exported for runtime-configuration regression tests. */
export function buildProviderRuntime(
  config: AgentProviderRuntimeConfig,
  temperature?: number,
  configuredThinkingLevel?: ConfiguredThinkingLevel,
  compatibility: ProviderRuntimeCompatibilityOptions = {}
): {
  model: Model<Api>;
  streamFn: ProviderStreamFn;
} {
  if (compatibility.webSearchEnabled && !isCloudWebSearchAvailable(config))
    throw new Error("当前模型不支持联网搜索。");
  const builtin = findProviderModel(config);
  const configuredBaseUrl =
    config.baseUrl || (builtin?.api === config.api ? builtin.baseUrl : "");
  // Anthropic's SDK appends /v1/messages itself; saved gateway URLs often
  // already include /v1, unlike the SDK's expected unversioned base URL.
  const baseUrl =
    config.api === "anthropic-messages" && !isMaomaoProvider(config.provider)
      ? configuredBaseUrl.replace(/\/v1\/?$/u, "")
      : configuredBaseUrl;
  if (!baseUrl) {
    throw new Error("当前模型不在 Pi 内置目录中，请填写 API 地址后再试。");
  }
  const requestModelId = config.requestModelId ?? config.modelId;

  const thinkingLevelMap: ThinkingLevelMap = {
    ...(builtin?.thinkingLevelMap ?? {})
  };
  const completionsCompat = resolveOpenAICompletionsCompat(config, builtin);
  const compat =
    completionsCompat ?? resolveOpenAIResponsesCompat(config, builtin);
  if (configuredThinkingLevel && configuredThinkingLevel !== "off") {
    const carrier = toPiThinkingLevel(configuredThinkingLevel);
    if (configuredThinkingLevel !== carrier) {
      thinkingLevelMap[carrier] = configuredThinkingLevel;
    } else if (carrier === "xhigh" && thinkingLevelMap.xhigh === undefined) {
      thinkingLevelMap.xhigh = "xhigh";
    }
  }
  const model = {
    ...(builtin?.api === config.api ? builtin : {}),
    id: requestModelId,
    name: config.label,
    api: config.api,
    provider: config.provider,
    baseUrl,
    // `reasoning` describes a model capability to pi-ai; it is not the
    // per-request switch. Keep that capability enabled while a run selects
    // "off" so pi-ai can serialize the provider-specific disable control
    // (`thinking: disabled`, `enable_thinking: false`, thinkingBudget: 0,
    // etc.). For catalog models, retain the catalog's known capability.
    // For Maomao cloud routes, trust the server-synced capability flag.
    // Unknown/custom models are treated as capable: compatible providers can
    // honor the control, while providers without a control simply omit it.
    reasoning: isMaomaoProvider(config.provider)
      ? config.reasoning
      : (builtin?.reasoning ?? true),
    // A custom endpoint has no Pi catalog metadata. Keep image blocks enabled
    // and let that endpoint return an explicit capability error if its selected
    // model is text-only; silently dropping a user image is never acceptable.
    input: builtin?.input ?? ["text", "image"],
    cost: builtin?.cost ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    // Unknown routes inherit the GPT-5.6 Sol capacity baseline so a missing
    // catalog entry does not unnecessarily constrain long-form writing runs.
    // A saved custom-model override always wins over catalog and baseline.
    contextWindow:
      config.contextWindow ??
      builtin?.contextWindow ??
      DEFAULT_CUSTOM_MODEL_CONTEXT_WINDOW,
    maxTokens:
      config.maxTokens ?? builtin?.maxTokens ?? DEFAULT_CUSTOM_MODEL_MAX_TOKENS,
    ...(builtin?.headers ? { headers: builtin.headers } : {}),
    ...(Object.keys(thinkingLevelMap).length > 0 ? { thinkingLevelMap } : {}),
    ...(compat ? { compat } : {})
  } as Model<Api>;
  const streams = providerStreams(config.api);
  const openCodeRequestHeaders = createOpenCodeRequestHeaders({
    provider: config.provider,
    baseUrl
  });
  const isOllamaProvider = isOllamaProviderName(config.provider);
  const isMaomao = isMaomaoProvider(config.provider);
  const serializeHajimiToolCalls = isHajimiOpenAICompatibility(config);
  const geminiCacheAnchor =
    isGeminiOpenAIConfig(config) && !isOfficialGoogleEndpoint(baseUrl);
  const nativeWebSearch =
    compatibility.webSearchEnabled && isNativeDeepSeekSearch(config);
  const streamFn = async (
    requestModel: Model<Api>,
    context: Context,
    options?: SimpleStreamOptions
  ) => {
    const { temperature: requestTemperature, ...streamOptions } = options ?? {};
    const requestThinkingLevel =
      options?.reasoning === "xhigh" &&
      configuredThinkingLevel &&
      configuredThinkingLevel !== "xhigh" &&
      toPiThinkingLevel(configuredThinkingLevel) === "xhigh"
        ? configuredThinkingLevel
        : (options?.reasoning ?? "off");
    const allowOff = builtin?.thinkingLevelMap?.off !== null;
    const effectiveTemperature =
      requestThinkingLevel === "off" && allowOff
        ? (temperature ?? requestTemperature)
        : undefined;
    // Z.AI rejects Pi's disabled-thinking payload for mandatory-thinking models.
    const mandatoryZaiThinkingFallback =
      requestThinkingLevel === "off" &&
      !allowOff &&
      completionsCompat?.thinkingFormat === "zai";
    const upstreamOnPayload = options?.onPayload;
    const openCodeHeaders = openCodeRequestHeaders(options?.sessionId);

    // Main resolves account credentials before crossing into the Agent process.
    const effectiveApiKey = config.apiKey;

    return streams.streamSimple(
      requestModel,
      normalizeContext(
        applyProviderToolSchemaCompatibility(
          enforceProviderToolSchemaCompatibility(context),
          config.provider,
          config.toolSchemaProfile,
          compatibility.portableToolSchemaProfile
        )
      ),
      applyGoogleClaudeThinkingCompatibility(config.api, requestModel.id, {
        ...(isMaomao
          ? streamOptions
          : applyGeminiWritingSafetySettings(config, streamOptions)),
        ...(options?.timeoutMs === undefined
          ? { timeoutMs: DEFAULT_STREAMING_HEADER_TIMEOUT_MS }
          : {}),
        ...(isMaomao
          ? {
              fetch: createMaomaoWritingFetch(
                config,
                effectiveApiKey,
                options?.fetch,
                requestThinkingLevel
              )
            }
          : {}),
        ...(openCodeHeaders
          ? { headers: { ...options?.headers, ...openCodeHeaders } }
          : {}),
        ...(nativeWebSearch || serializeHajimiToolCalls || geminiCacheAnchor
          ? {
              onPayload: async (payload: unknown) => {
                const transformed = upstreamOnPayload
                  ? await upstreamOnPayload(payload, requestModel)
                  : undefined;
                let nextPayload =
                  transformed === undefined ? payload : transformed;
                if (nativeWebSearch) {
                  nextPayload = appendDeepSeekWebSearchTool(
                    nextPayload,
                    config.api
                  );
                }
                if (serializeHajimiToolCalls) {
                  nextPayload = disableParallelToolCalls(nextPayload);
                }
                if (geminiCacheAnchor) {
                  nextPayload = withGeminiCacheAnchor(nextPayload);
                }
                return nextPayload;
              }
            }
          : {}),
        ...(mandatoryZaiThinkingFallback ? { reasoning: "low" } : {}),
        ...(effectiveTemperature !== undefined
          ? { temperature: effectiveTemperature }
          : {}),
        ...(effectiveApiKey
          ? { apiKey: effectiveApiKey }
          : isOllamaProvider
            ? { apiKey: "ollama" }
            : options?.apiKey
              ? { apiKey: options.apiKey }
              : {})
      })
    );
  };
  const compatibleStreamFn = serializeHajimiToolCalls
    ? recoverUnnamedToolCalls(streamFn)
    : streamFn;
  return {
    model,
    streamFn:
      !isMaomao && isGeminiOpenAIConfig(config)
        ? withGeminiOpenAIToolSignatures(compatibleStreamFn)
        : compatibleStreamFn
  };
}

export function resolveProviderModelCapacity(
  config: AgentProviderRuntimeConfig
): { contextWindow: number; maxTokens: number } {
  const { model } = buildProviderRuntime(
    config,
    undefined,
    config.defaultThinkingLevel
  );
  return {
    contextWindow: model.contextWindow,
    maxTokens: model.maxTokens
  };
}
