import type {
  StreamFn,
  ThinkingLevel as PiThinkingLevel
} from "@earendil-works/pi-agent-core";
import {
  normalizeContext,
  type Api,
  type Context,
  type Model,
  type SimpleStreamOptions,
  type ThinkingLevelMap
} from "@earendil-works/pi-ai";
import { providerStreams } from "./provider-streams";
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
import {
  isHajimiOpenAICompatibility,
  providerPayloadHook
} from "./provider-payload";
import {
  resolveOpenAICompletionsCompat,
  resolveOpenAIResponsesCompat
} from "./provider-completions-compat";
import { isMaomaoProvider } from "./maomao-auth-token";
import { createMaomaoWritingFetch } from "./maomao-writing-fetch";
import { isNativeDeepSeekSearch } from "./deepseek-web-search";
import { recoverUnnamedToolCalls } from "./tool-stream";

export { isHajimiOpenAICompatibility };

/** Streaming requests rely on idle timers and AbortSignal rather than OpenAI SDK's 10-minute default header timeout. */
const DEFAULT_STREAMING_HEADER_TIMEOUT_MS = 60 * 60_000;
type RuntimeOptions = ProviderRuntimeCompatibilityOptions & {
  cacheRetention?: "none" | "short" | "long";
  cacheSessionKey?: string;
};

type ProviderStreamFn = (
  model: Model<Api>,
  context: Context,
  options?: SimpleStreamOptions
) => ReturnType<StreamFn>;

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
  compatibility: RuntimeOptions = {}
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
  compatibility: RuntimeOptions = {}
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
    const { cacheRetention, cacheSessionKey } = compatibility;
    if (cacheRetention) {
      const explicitlySupported =
        requestModel.compat &&
        "supportsLongCacheRetention" in requestModel.compat
          ? requestModel.compat.supportsLongCacheRetention
          : undefined;
      const modelId = requestModel.id.toLowerCase();
      const endpointHost = (() => {
        try {
          return new URL(config.baseUrl).hostname.toLowerCase();
        } catch {
          return "";
        }
      })();
      const nativeOpenAi =
        config.provider === "openai" &&
        endpointHost === "api.openai.com" &&
        (config.api === "openai-responses" || config.api === "openai-completions") &&
        /^(?:gpt-4\.1|gpt-5|o3|o4)(?:[-.]|$)/u.test(modelId);
      const nativeAnthropic =
        config.provider === "anthropic" &&
        endpointHost === "api.anthropic.com" &&
        config.api === "anthropic-messages" &&
        /^claude-(?:sonnet-4|opus-4|haiku-4|3-7-|3-5-)/u.test(modelId);
      const supportsLong = explicitlySupported === true || nativeOpenAi || nativeAnthropic;
      requestModel = {
        ...requestModel,
        compat: {
          ...requestModel.compat,
          supportsLongCacheRetention: supportsLong
        }
      };
      streamOptions.cacheRetention =
        cacheRetention === "long" && !supportsLong ? "short" : cacheRetention;
    }
    if (cacheSessionKey !== undefined)
      streamOptions.sessionId = cacheSessionKey;
    const hook = providerPayloadHook(config, requestModel, streamOptions, {
      nativeSearch:
        !!compatibility.webSearchEnabled && isNativeDeepSeekSearch(config),
      serialize: serializeHajimiToolCalls
    });
    if (hook) streamOptions.onPayload = hook;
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
