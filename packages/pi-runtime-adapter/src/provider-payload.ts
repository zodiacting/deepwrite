import type { Api, Model, SimpleStreamOptions } from "@earendil-works/pi-ai";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { appendDeepSeekWebSearchTool } from "./deepseek-web-search";
import { isGeminiOpenAIConfig } from "./gemini-openai";
import { withGeminiCacheAnchor } from "./gemini-cache-anchor";

const HAJIMI_PROVIDER_MARKER = /hajimi|哈基米|哈吉米/iu;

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

type Block = Record<string, unknown>;
function object(value: unknown): value is Block {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Count only request breakpoints, not fields inside tool schemas or arguments.
function controls(payload: unknown): unknown[] {
  if (!object(payload)) return [];
  const result: unknown[] = [];
  function collect(value: unknown) {
    if (object(value) && "cache_control" in value)
      result.push(value.cache_control);
  }
  collect(payload);
  for (const group of [payload.system, payload.tools, payload.messages]) {
    if (!Array.isArray(group)) continue;
    for (const item of group) {
      collect(item);
      if (object(item) && Array.isArray(item.content))
        item.content.forEach(collect);
    }
  }
  return result;
}

function markCorpus(payload: unknown, hour: boolean): unknown {
  if (!object(payload) || !Array.isArray(payload.messages)) return payload;
  const messages: unknown[] = payload.messages;
  for (const [i, message] of messages.entries()) {
    if (
      !object(message) ||
      message.role !== "user" ||
      !Array.isArray(message.content)
    )
      continue;
    const content: unknown[] = message.content;
    for (const [j, block] of content.entries()) {
      if (
        !object(block) ||
        block.type !== "text" ||
        typeof block.text !== "string" ||
        !/<fusion_source_corpus(?=[\s>])/u.test(block.text)
      )
        continue;
      if ("cache_control" in block || controls(payload).length >= 4)
        return payload;
      const parts = content.slice();
      parts[j] = {
        ...block,
        cache_control: { type: "ephemeral", ...(hour ? { ttl: "1h" } : {}) }
      };
      const updated = messages.slice();
      updated[i] = { ...message, content: parts };
      return { ...payload, messages: updated };
    }
  }
  return payload;
}

export function providerPayloadHook(
  config: AgentProviderRuntimeConfig,
  model: Model<Api>,
  { onPayload, cacheRetention }: SimpleStreamOptions,
  { nativeSearch, serialize }: { nativeSearch: boolean; serialize: boolean }
): SimpleStreamOptions["onPayload"] {
  const gemini =
    cacheRetention !== "none" &&
    isGeminiOpenAIConfig(config) &&
    !isOfficialGoogleEndpoint(model.baseUrl);
  const compat = (model as Model<"openai-completions">).compat;
  const anthropic =
    cacheRetention !== "none" &&
    (model.api === "anthropic-messages" ||
      (model.api === "openai-completions" &&
        (compat?.cacheControlFormat === "anthropic" ||
          (compat?.cacheControlFormat === undefined &&
            model.provider === "openrouter" &&
            model.id.startsWith("anthropic/")))));
  if (!nativeSearch && !serialize && !gemini && !anthropic) return onPayload;
  return async (payload) => {
    // pi-ai has already resolved provider defaults, environment and long-cache support.
    const sdkControls = anthropic ? controls(payload) : [];
    const supportsLong =
      compat?.supportsLongCacheRetention ??
      (model.api === "anthropic-messages" && model.provider === "anthropic");
    const hour =
      cacheRetention === "long" &&
      supportsLong &&
      (sdkControls.some((value) => object(value) && value.ttl === "1h") ||
        !sdkControls.length);
    const transformed = await onPayload?.(payload, model);
    let next = transformed === undefined ? payload : transformed;
    if (nativeSearch) next = appendDeepSeekWebSearchTool(next, config.api);
    if (serialize) next = disableParallelToolCalls(next);
    if (gemini) next = withGeminiCacheAnchor(next);
    return anthropic ? markCorpus(next, hour) : next;
  };
}
