import type {
  Agent,
  AgentEvent,
  ThinkingLevel as PiThinkingLevel
} from "@earendil-works/pi-agent-core";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { isGeminiOpenAIConfig } from "../gemini-openai";
import { resolveOpenAICompletionsCompat } from "../provider-completions-compat";
import { findProviderModel } from "../provider-model-catalog";
import { toPiThinkingLevel } from "../provider-runtime";
import type { SubagentToolDetails } from "../subagent-types";

const thinkingLevels: readonly PiThinkingLevel[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh"
];

export function resolveFastToolThinkingLevel(
  config: AgentProviderRuntimeConfig | undefined,
  baseThinkingLevel: PiThinkingLevel
): PiThinkingLevel | undefined {
  if (baseThinkingLevel === "off" || baseThinkingLevel === "minimal")
    return undefined;
  if (!config) return "minimal";

  const supported = new Set(config.thinkingLevelOptions.map(toPiThinkingLevel));
  const baseIndex = thinkingLevels.indexOf(
    baseThinkingLevel === "max" ? "xhigh" : baseThinkingLevel
  );
  const fast = thinkingLevels
    .slice(1, baseIndex)
    .find((level) => supported.has(level));
  if (fast) return fast;

  const builtin = findProviderModel(config);
  const compat = resolveOpenAICompletionsCompat(config, builtin);
  // Maomao routes reach the off fallback only without a lower non-off level,
  // and still share the model and protocol checks below.
  const allowOffMidTurn =
    config.api !== "anthropic-messages" &&
    config.api !== "openai-responses" &&
    !/claude/iu.test(config.modelId) &&
    !/claude/iu.test(config.requestModelId ?? "") &&
    !isGeminiOpenAIConfig(config) &&
    builtin?.thinkingLevelMap?.off !== null &&
    compat?.thinkingFormat !== "zai";
  return allowOffMidTurn ? "off" : undefined;
}

const needsTriage =
  /失败|已中止|已跳过|部分成果|尚缺|任务未完成|\b(?:error|aborted|skipped|incomplete|rejected)\b|\bP0\b|拒收|退回\s*0[23]|返修|不通过/iu;

function spawnNeedsTriage(result: unknown): boolean {
  const output = result as
    | { content?: { type: string; text?: string }[]; details?: unknown }
    | undefined;
  const details = output?.details as SubagentToolDetails | undefined;
  if (details?.kind === "subagent-batch-result")
    return (
      details.hasFailure ||
      details.hasIncompleteResult ||
      details.hasReviewFinding
    );
  if (needsTriage.test(JSON.stringify(output?.details) ?? "")) return true;
  return (
    output?.content?.some(
      (block) =>
        block.type === "text" &&
        needsTriage.test(
          // A clean batch still reports the zero failure count in its header.
          (block.text ?? "").replace(
            /^子智能体任务已全部结束：共 \d+ 个，完成 \d+ 个，失败 0 个，中止 0 个，跳过 0 个。\n/u,
            ""
          )
        )
    ) ?? false
  );
}

export type ToolThinkingGearMode = "dispatch" | "creative";

const READ_ONLY_GATHER_TOOLS: ReadonlySet<string> = new Set([
  "read",
  "list",
  "search",
  "load_skill",
  "query_linked_material_entries",
  "read_team_result",
  "read_adaptation_source",
  "web_search",
  "library_list",
  "library_read",
  "library_search",
  "list_authoring_skills",
  "read_authoring_skill"
]);

/** Fast review prefers minimal/low reasoning when available, avoiding heavy high-thinking latency. */
export function resolveFastReviewThinkingLevel(
  config: AgentProviderRuntimeConfig | undefined,
  baseThinkingLevel: PiThinkingLevel
): PiThinkingLevel {
  if (
    baseThinkingLevel === "off" ||
    baseThinkingLevel === "minimal" ||
    baseThinkingLevel === "low"
  )
    return baseThinkingLevel;
  if (!config) return "low";
  const supported = new Set(config.thinkingLevelOptions.map(toPiThinkingLevel));
  const preferred = (["low", "minimal", "medium"] as const).find((level) =>
    supported.has(level)
  );
  if (preferred) return preferred;
  return (
    resolveFastToolThinkingLevel(config, baseThinkingLevel) ?? baseThinkingLevel
  );
}

export function createToolThinkingGearController({
  agent,
  baseThinkingLevel,
  fastThinkingLevel,
  mode = "dispatch"
}: {
  agent: Pick<Agent, "state">;
  baseThinkingLevel: PiThinkingLevel;
  fastThinkingLevel: PiThinkingLevel;
  mode?: ToolThinkingGearMode;
}) {
  let stepToolCount = 0;
  let stepEscalate = false;
  let stepHasReadOnly = false;
  let stepHasAction = false;
  const restore = () => {
    agent.state.thinkingLevel = baseThinkingLevel;
  };
  restore();

  return {
    observeEvent(event: AgentEvent) {
      if (
        event.type === "message_start" &&
        event.message.role === "assistant"
      ) {
        stepToolCount = 0;
        stepEscalate = false;
        stepHasReadOnly = false;
        stepHasAction = false;
      } else if (event.type === "tool_execution_end") {
        stepToolCount += 1;
        if (READ_ONLY_GATHER_TOOLS.has(event.toolName)) {
          stepHasReadOnly = true;
        } else {
          stepHasAction = true;
        }
        stepEscalate ||=
          event.isError ||
          event.toolName === "ask_user_question" ||
          (event.toolName === "spawn_subagent" &&
            spawnNeedsTriage(event.result));
      } else if (event.type === "turn_end" && stepToolCount > 0) {
        // In creative mode (single-player & subagents), keep base thinking
        // after read-only gathering so planning/drafting never gets starved,
        // and shift to fast gear once a write/submit/delegate step succeeds.
        const keepBase =
          stepEscalate ||
          (mode === "creative" && stepHasReadOnly && !stepHasAction);
        agent.state.thinkingLevel = keepBase
          ? baseThinkingLevel
          : fastThinkingLevel;
      }
    },
    escalate() {
      stepEscalate = true;
      restore();
    },
    restore
  };
}
