import type { StreamFn, ThinkingLevel } from "@earendil-works/pi-agent-core";
import type { Api, Model } from "@earendil-works/pi-ai";
import type {
  AgentProviderRuntimeConfig,
  AgentRuntimeRef,
  ShortAgentSubagentDefinition,
  ThinkingLevel as ConfiguredThinkingLevel
} from "@maomaoxiezuo/contracts";
import { toPiThinkingLevel } from "./provider-runtime";
import { runtimeFromConfig, runtimeFromModel } from "./subagent-helpers";
import type { BuildSpawnSubagentToolInput } from "./subagent-types";
import { isProseWriterMember } from "./workspace-selected-skills";

/** Model choice of a member or a draw evaluator; `inherit` is the parent's. */
export type SubagentModelSettings = Pick<
  ShortAgentSubagentDefinition,
  "modelMode" | "modelId" | "thinkingLevel" | "temperature"
>;

export interface ResolvedSubagentModel {
  model: Model<Api>;
  streamFn: StreamFn;
  thinkingLevel: ThinkingLevel;
}

function customModelId(settings: SubagentModelSettings): string | undefined {
  return settings.modelMode === "custom"
    ? settings.modelId?.trim() || undefined
    : undefined;
}

export function subagentModelRuntime(
  input: BuildSpawnSubagentToolInput,
  settings: SubagentModelSettings
): AgentRuntimeRef {
  const modelId = customModelId(settings);
  const config = modelId ? input.subagentRuntimeConfigs?.[modelId] : undefined;
  return config
    ? runtimeFromConfig(config)
    : (input.parentRuntime ?? runtimeFromModel(input.model));
}

/** Throws a message naming `owner` when a custom model is unavailable. */
export function resolveSubagentModel(
  input: BuildSpawnSubagentToolInput,
  settings: SubagentModelSettings,
  owner: string
): ResolvedSubagentModel {
  if (settings.modelMode !== "custom") {
    return {
      model: input.model,
      streamFn: input.streamFn,
      thinkingLevel: input.thinkingLevel
    };
  }
  const modelId = customModelId(settings);
  if (!modelId) throw new Error(`${owner}未配置模型。`);
  const runtimeConfig = input.subagentRuntimeConfigs?.[modelId];
  if (!runtimeConfig) {
    throw new Error(
      `${owner}配置的模型不可用，请重新保存智能体团队或刷新模型配置。`
    );
  }
  if (!input.buildCustomModelRuntime) {
    throw new Error("当前运行时不支持子智能体单独配置模型。");
  }
  return input.buildCustomModelRuntime(runtimeConfig, {
    ...(settings.thinkingLevel !== undefined
      ? { thinkingLevel: settings.thinkingLevel }
      : {}),
    ...(settings.temperature !== undefined
      ? { temperature: settings.temperature }
      : {})
  });
}

export interface ResolvedLandingSubagentModel extends ResolvedSubagentModel {
  runtimeConfig: AgentProviderRuntimeConfig | undefined;
  runtimeRef: AgentRuntimeRef;
  tier: "auxiliary" | "member-low" | "writer-fallback" | "default";
}

function pickLowConfiguredThinking(
  config: AgentProviderRuntimeConfig | undefined
): ConfiguredThinkingLevel | undefined {
  if (!config) return undefined;
  if (!config.reasoning) return "off";
  const options = new Set(config.thinkingLevelOptions);
  if (options.has("low")) return "low";
  if (options.has("minimal")) return "minimal";
  if (options.has("off")) return "off";
  return undefined;
}

function findTeamWriterFallback(input: BuildSpawnSubagentToolInput):
  | {
      config: AgentProviderRuntimeConfig;
      thinkingLevel: ConfiguredThinkingLevel;
      temperature?: number;
    }
  | undefined {
  if (!input.buildCustomModelRuntime || !input.subagentRuntimeConfigs)
    return undefined;
  for (const candidate of input.definitions) {
    if (!isProseWriterMember(candidate) || candidate.modelMode !== "custom")
      continue;
    const modelId = candidate.modelId?.trim();
    if (!modelId) continue;
    const config = input.subagentRuntimeConfigs[modelId];
    if (!config) continue;
    const low = pickLowConfiguredThinking(config);
    const thinkingLevel =
      candidate.thinkingLevel === "off" ||
      candidate.thinkingLevel === "minimal" ||
      candidate.thinkingLevel === "low"
        ? candidate.thinkingLevel
        : (low ?? "off");
    // Use low temperature when falling back to an off-thinking writer model for deterministic card extraction.
    const temperature =
      thinkingLevel === "off"
        ? (config.temperatureOptions[0] ?? 0.3)
        : undefined;
    return {
      config,
      thinkingLevel,
      ...(temperature !== undefined ? { temperature } : {})
    };
  }
  return undefined;
}

export function landingSubagentRuntime(
  input: BuildSpawnSubagentToolInput,
  settings: SubagentModelSettings
): AgentRuntimeRef {
  if (input.compactionRuntimeConfig && input.buildCustomModelRuntime) {
    return runtimeFromConfig(input.compactionRuntimeConfig);
  }
  const memberModelId = customModelId(settings);
  const memberConfig = memberModelId
    ? input.subagentRuntimeConfigs?.[memberModelId]
    : input.parentRuntimeConfig;
  const memberLow = pickLowConfiguredThinking(memberConfig);
  if (
    settings.thinkingLevel === "off" ||
    settings.thinkingLevel === "minimal" ||
    settings.thinkingLevel === "low" ||
    (memberLow && memberLow !== "off")
  ) {
    return subagentModelRuntime(input, settings);
  }
  const writerFallback = findTeamWriterFallback(input);
  if (writerFallback) return runtimeFromConfig(writerFallback.config);
  return subagentModelRuntime(input, settings);
}

/**
 * Deterministic 3-tier fast model resolver for `output_kind: "landing"` tasks.
 * Keeps one fixed model & thinking tier for the whole child run so upstream
 * prompt caches stay warm and never thrash across high/low backend pools.
 */
export function resolveLandingSubagentModel(
  input: BuildSpawnSubagentToolInput,
  settings: SubagentModelSettings,
  owner: string
): ResolvedLandingSubagentModel {
  const memberModelId = customModelId(settings);
  const memberConfig = memberModelId
    ? input.subagentRuntimeConfigs?.[memberModelId]
    : input.parentRuntimeConfig;

  // Tier 1: Optional user-configured lightweight/summary model (contextCompaction.modelId).
  if (input.compactionRuntimeConfig && input.buildCustomModelRuntime) {
    const auxConfig = input.compactionRuntimeConfig;
    const auxThinking =
      pickLowConfiguredThinking(auxConfig) ?? auxConfig.defaultThinkingLevel;
    const auxTemp =
      auxThinking === "off"
        ? (auxConfig.temperatureOptions[0] ?? 0.3)
        : undefined;
    const resolved = input.buildCustomModelRuntime(auxConfig, {
      thinkingLevel: auxThinking,
      ...(auxTemp !== undefined ? { temperature: auxTemp } : {})
    });
    return {
      ...resolved,
      runtimeConfig: auxConfig,
      runtimeRef: runtimeFromConfig(auxConfig),
      tier: "auxiliary"
    };
  }

  // Tier 2: Member's own / planning model fixed at `low` / `minimal` (or already off/low).
  const baseResolved = resolveSubagentModel(input, settings, owner);
  if (
    baseResolved.thinkingLevel === "off" ||
    baseResolved.thinkingLevel === "minimal" ||
    baseResolved.thinkingLevel === "low"
  ) {
    return {
      ...baseResolved,
      runtimeConfig: memberConfig,
      runtimeRef: subagentModelRuntime(input, settings),
      tier: "member-low"
    };
  }
  const memberLow = pickLowConfiguredThinking(memberConfig);
  if (memberLow && memberLow !== "off") {
    if (
      settings.modelMode === "custom" &&
      memberConfig &&
      input.buildCustomModelRuntime
    ) {
      const rebuilt = input.buildCustomModelRuntime(memberConfig, {
        thinkingLevel: memberLow
      });
      return {
        ...rebuilt,
        runtimeConfig: memberConfig,
        runtimeRef: runtimeFromConfig(memberConfig),
        tier: "member-low"
      };
    }
    return {
      ...baseResolved,
      thinkingLevel: toPiThinkingLevel(memberLow),
      runtimeConfig: memberConfig,
      runtimeRef: subagentModelRuntime(input, settings),
      tier: "member-low"
    };
  }

  // Tier 3: Upstream `-high`-only planning model without low/minimal -> fall back to team writer model (off/low).
  const writerFallback = findTeamWriterFallback(input);
  if (writerFallback && input.buildCustomModelRuntime) {
    const rebuilt = input.buildCustomModelRuntime(writerFallback.config, {
      thinkingLevel: writerFallback.thinkingLevel,
      ...(writerFallback.temperature !== undefined
        ? { temperature: writerFallback.temperature }
        : {})
    });
    return {
      ...rebuilt,
      runtimeConfig: writerFallback.config,
      runtimeRef: runtimeFromConfig(writerFallback.config),
      tier: "writer-fallback"
    };
  }

  // Safe final fallback: keep member's own model unchanged.
  return {
    ...baseResolved,
    runtimeConfig: memberConfig,
    runtimeRef: subagentModelRuntime(input, settings),
    tier: "default"
  };
}

/**
 * The visible turn coordinator owns the complete retry budget. Keep provider
 * SDK retries disabled for inherited and custom child models as well,
 * otherwise one child attempt can fan out into 2+ requests.
 */
export function withoutProviderRetries(streamFn: StreamFn): StreamFn {
  return (requestModel, streamContext, options) =>
    streamFn(requestModel, streamContext, { ...options, maxRetries: 0 });
}
