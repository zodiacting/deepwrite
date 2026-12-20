import {
  resolveEffectivePlotNodeIds,
  CONSERVATIVE_TEXT_TOKEN_WEIGHTS,
  estimateTextTokens,
  type ModelConfig,
  type PlotFusionCommittedTurn,
  type PlotFusionInjectedBlock,
  type PlotFusionSession
} from "@maomaoxiezuo/contracts/renderer";
import { t } from "./messages";

export type CacheState =
  "cached_fulltext" | "cached_summary" | "pending_upgrade" | "pending_new";
const tokens = (text: string) =>
  estimateTextTokens(text, CONSERVATIVE_TEXT_TOKEN_WEIGHTS);
// Turn objects are immutable; don't rescan a novel on every keystroke.
const historyCosts = new WeakMap<PlotFusionCommittedTurn, number>();
function historyCost(turn: PlotFusionCommittedTurn) {
  const cached = historyCosts.get(turn);
  if (cached !== undefined) return cached;
  const cost =
    32 +
    tokens(turn.assistantContent) +
    (turn.wireTokens ?? tokens(turn.userDisplayText));
  historyCosts.set(turn, cost);
  return cost;
}
export function corpusState(s: PlotFusionSession, rebuild = false) {
  const sent = new Map<string, PlotFusionInjectedBlock>();
  let history = 0;
  if (!rebuild)
    for (const turn of s.turns) {
      if (turn.contextGeneration !== s.contextGeneration) continue;
      history += historyCost(turn);
      for (const entry of turn.injectedBlocks) sent.set(entry.blockId, entry);
    }
  const effective = resolveEffectivePlotNodeIds(s.tree);
  const selected = new Map<string, boolean>();
  for (const n of s.tree) {
    if (!effective.has(n.nodeId)) continue;
    const raw =
      n.rawTextOverride === "force_on" ||
      (n.rawTextOverride === "inherit" && s.includeRawText);
    selected.set(n.blockId, raw || !!selected.get(n.blockId));
  }
  const states = new Map<string, CacheState>();
  let rawCount = 0,
    rawChars = 0,
    additions = 0;
  for (const [id, block] of Object.entries(s.blocks)) {
    const previous = sent.get(id);
    const raw = selected.get(id);
    const state =
      previous?.mode === "fulltext"
        ? "cached_fulltext"
        : previous
          ? raw
            ? "pending_upgrade"
            : "cached_summary"
          : "pending_new";
    states.set(id, state);
    if (raw) {
      rawCount++;
      rawChars += previous?.rawTextChars ?? block.charCount;
    }
    if (raw === undefined || (previous && state !== "pending_upgrade"))
      continue;
    additions += tokens(block.title) + tokens(block.summary) + 48;
    // Main estimates a non-ASCII character at 1 token in preview and 1.5 in preflight.
    if (raw) additions += Math.ceil(block.estimatedTokens * 1.5);
  }
  let removed = 0,
    removedChars = 0,
    cachedChars = 0;
  for (const [id, entry] of sent) {
    cachedChars += entry.rawTextChars ?? 0;
    if (!selected.has(id)) {
      removed++;
      removedChars += entry.rawTextChars ?? 0;
    }
  }
  // Older summary-only entries have no length in the manifest. Count blocks then.
  const unusedRatio = cachedChars
    ? removedChars / cachedChars
    : removed / Math.max(1, sent.size);
  return {
    states,
    topology:
      tokens(
        JSON.stringify(
          s.tree.map((n) =>
            effective.has(n.nodeId) ? n : { ...n, instruction: "" }
          )
        )
      ) +
      s.tree.length * 12,
    history,
    additions,
    rawCount,
    rawChars,
    unusedRatio,
    suggestRebuild: unusedRatio > 0.35
  };
}
export function estimateBudget(
  s: PlotFusionSession,
  model: Pick<ModelConfig, "contextWindow" | "maxTokens"> | undefined,
  message: string,
  corpus = corpusState(s),
  summary = s.draftSummary
) {
  const window = model?.contextWindow ?? 0;
  const reserve = 2048 + Math.min(model?.maxTokens ?? 4096, 8192);
  const total =
    reserve +
    corpus.history +
    corpus.additions +
    tokens(message) +
    tokens(summary ?? "") +
    corpus.topology;
  const ratio = window ? total / window : 0;
  return {
    total,
    window,
    ratio,
    high: ratio > 0.75,
    blocked: !window || total > window
  };
}
export function budgetWarning(warn: (message: string) => void) {
  let notified = false;
  return (high: boolean) => {
    if (high && !notified) warn(t("warning"));
    notified = high;
  };
}
export function requireBudget(budget: ReturnType<typeof estimateBudget>) {
  if (!budget.window) throw new Error(t("noWindow"));
  if (budget.blocked)
    throw new Error(
      t("overLimit", { total: budget.total, window: budget.window })
    );
}
export const compact = (n: number) =>
  n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`;
