import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import type { Api, Model } from "@earendil-works/pi-ai";
import { isMaomaoProvider } from "./maomao-auth-token";
import {
  GEMINI_OPENAI_COMPLETIONS_COMPAT,
  isGeminiOpenAIConfig
} from "./gemini-openai";
import {
  isVolcengineProvider,
  VOLCENGINE_COMPLETIONS_COMPAT
} from "./volcengine-runtime";

const NON_STRICT_OPENAI_RESPONSES_PROVIDERS = new Set([
  "xai",
  "meta",
  "github-copilot",
  "opencode",
  "opencode-go"
]);

export function resolveOpenAICompletionsCompat(
  config: AgentProviderRuntimeConfig,
  builtin: Model<Api> | undefined
): Model<"openai-completions">["compat"] | undefined {
  if (config.api !== "openai-completions") {
    return undefined;
  }

  const compat: NonNullable<Model<"openai-completions">["compat"]> = {
    ...(!isMaomaoProvider(config.provider) && isGeminiOpenAIConfig(config)
      ? GEMINI_OPENAI_COMPLETIONS_COMPAT
      : {}),
    ...(builtin?.api === "openai-completions" ? builtin.compat : {})
  };

  const provider = config.provider.toLowerCase();
  const baseUrl = config.baseUrl.toLowerCase();
  if (isMaomaoProvider(provider)) {
    compat.supportsStore = false;
    compat.maxTokensField = "max_tokens";
    compat.supportsReasoningEffort = config.reasoning;
    if (/::deepseek/iu.test(config.modelId)) {
      compat.requiresReasoningContentOnAssistantMessages = true;
      compat.thinkingFormat = "deepseek";
    }
  } else if (isVolcengineProvider(provider)) {
    Object.assign(compat, VOLCENGINE_COMPLETIONS_COMPAT);
  } else if (
    provider === "qwen" ||
    provider === "dashscope" ||
    provider === "qwen-token-plan" ||
    (baseUrl.includes("dashscope") && baseUrl.includes("aliyuncs.com"))
  ) {
    compat.thinkingFormat = "qwen";
  } else if (
    provider === "zai" ||
    provider === "zhipu" ||
    baseUrl.includes("bigmodel.cn")
  ) {
    compat.thinkingFormat = "zai";
  }
  if (config.supportsDeveloperRole !== undefined) {
    compat.supportsDeveloperRole = config.supportsDeveloperRole;
  }
  return Object.keys(compat).length > 0 ? compat : undefined;
}

export function resolveOpenAIResponsesCompat(
  config: AgentProviderRuntimeConfig,
  builtin: Model<Api> | undefined
): Model<"openai-responses">["compat"] | undefined {
  if (config.api !== "openai-responses") {
    return undefined;
  }

  const responsesBuiltin =
    builtin?.api === "openai-responses" ? builtin : undefined;
  const compat: NonNullable<Model<"openai-responses">["compat"]> = {
    ...responsesBuiltin?.compat
  };
  const provider = config.provider.toLowerCase();
  const isKnownNonStrictResponsesProvider =
    NON_STRICT_OPENAI_RESPONSES_PROVIDERS.has(provider) ||
    (responsesBuiltin &&
      NON_STRICT_OPENAI_RESPONSES_PROVIDERS.has(
        responsesBuiltin.provider.toLowerCase()
      ));
  if (
    compat.supportsStrictMode === undefined &&
    !isKnownNonStrictResponsesProvider &&
    (isMaomaoProvider(provider) ||
      !responsesBuiltin ||
      responsesBuiltin.provider === "openai")
  ) {
    // OpenAI Responses defaults omitted strict to true. This makes Pi emit
    // strict: false for ordinary tools, preserving optional parameters.
    compat.supportsStrictMode = true;
  }
  if (config.supportsDeveloperRole !== undefined) {
    compat.supportsDeveloperRole = config.supportsDeveloperRole;
  }
  return Object.keys(compat).length > 0 ? compat : undefined;
}
