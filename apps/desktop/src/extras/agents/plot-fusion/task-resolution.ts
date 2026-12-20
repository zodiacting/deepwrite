import { randomUUID } from "node:crypto";
import {
  MAX_PLOT_FUSION_TURNS,
  assertExtrasAgentBudget,
  ExtrasAgentResolvedTaskSchema,
  type ExtrasAgentRunRequest,
  type ExtrasAgentTask,
  type PlotFusionCommittedTurn
} from "@maomaoxiezuo/contracts";
import type { ExtrasAgentConfigStore } from "../config-store";
import type { ExtrasTaskResolution } from "../task-resolver";
import { baseline, type PlotFusionSessionStore } from "./session-store";
import { buildFusionWire, wireHistory } from "./wire";
import type { PlotFusionSourceReader } from "./source-reader";
import { digest } from "./block-identity";

export type Capacity = {
  contextWindow?: number | undefined;
  maxTokens?: number | undefined;
};
export interface PendingTurn {
  store: PlotFusionSessionStore;
  expected: string;
  sessionId: string;
  reset: boolean;
  profilePromptHash: string;
  accountEpoch: number;
  turn: Omit<PlotFusionCommittedTurn, "runId" | "assistantContent"> & {
    userWireBlocks: string[];
  };
}
export async function resolvePlotFusionTask(
  store: PlotFusionSessionStore,
  reader: PlotFusionSourceReader,
  profiles: ExtrasAgentConfigStore,
  request: ExtrasAgentRunRequest,
  capacity: Capacity
): Promise<ExtrasTaskResolution> {
  const { task, conversation, sessionId, modelId, thinkingLevel, temperature } =
    request;
  if (
    task.agentId !== "plot-fusion" ||
    !conversation ||
    sessionId !== task.input.sessionId
  )
    throw new Error("融梗会话不匹配。");
  const {
    tree,
    blocks,
    cacheRetention,
    includeRawText,
    rebuildContext,
    draftSummary,
    draftTarget
  } = task.input;
  const accountEpoch = store.epoch;
  const current = await store.updateSession(sessionId, {
    tree,
    blocks,
    cacheRetention,
    includeRawText,
    ...(modelId ? { modelId } : {}),
    ...(thinkingLevel ? { thinkingLevel } : {}),
    ...(temperature !== undefined ? { temperature } : {})
  });
  store.assertEpoch(accountEpoch);
  if (current.turns.length >= MAX_PLOT_FUSION_TURNS)
    throw new Error("融梗会话已达 400 轮，请新建会话。");
  const turnId = randomUUID();
  const draft = current.drafts.find((d) => d.draftId === current.activeDraftId);
  if (
    draftTarget &&
    (!draft ||
      draft.draftId !== draftTarget.draftId ||
      draft.content.slice(draftTarget.start, draftTarget.end) !==
        draftTarget.text)
  )
    throw new Error("改写目标已变化，请重新选择。");
  const draftTargetSnapshot =
    draftTarget && draft
      ? {
          sessionId,
          turnId,
          draftId: draft.draftId,
          version: draft.version,
          start: draftTarget.start,
          end: draftTarget.end,
          targetHash: digest(draftTarget.text)
        }
      : undefined;

  const profile = await profiles.resolve(task.agentId, task.profileId);
  store.assertEpoch(accountEpoch);
  const profilePromptHash = digest(profile.systemPrompt);
  const profileChanged =
    current.profilePromptHash !== profilePromptHash &&
    (current.profilePromptHash !== null || current.turns.length > 0);
  const history = await store.wireTurns(
    current,
    !!rebuildContext || profileChanged
  );
  store.assertEpoch(accountEpoch);
  const { fields, autoRebuild } = await buildFusionWire(
    current,
    conversation.message,
    reader,
    {
      forceRebuild: !!rebuildContext || profileChanged || !history,
      manualRebuild: !!rebuildContext,
      profilePromptChanged: profileChanged,
      ...(draftSummary !== undefined ? { draftSummary } : {}),
      ...(draftTarget ? { draftTarget } : {})
    }
  );
  store.assertEpoch(accountEpoch);
  if (autoRebuild && history?.length) {
    await store.wireTurns(current, true);
    store.assertEpoch(accountEpoch);
  }
  const resolved = ExtrasAgentResolvedTaskSchema.parse({
    agentId: task.agentId,
    profile,
    input: {
      sessionId,
      contextGeneration: fields.contextGeneration,
      profilePromptHash,
      historyMode: fields.rebuiltContext ? "replace" : "append",
      ...(profileChanged ? { profilePromptChanged: true } : {}),
      ...(draftTarget ? { draftTarget } : {}),
      cacheRetention,
      corpusRootHash: fields.corpusRootHash,
      userWireBlocks: fields.userWireBlocks,
      wireHistory: wireHistory(history ?? [], fields.contextGeneration)
    }
  });
  assertExtrasAgentBudget(resolved, capacity);
  return {
    task: resolved,
    plotFusionPendingTurn: {
      store,
      accountEpoch,
      expected: baseline(current),
      sessionId,
      reset: autoRebuild,
      profilePromptHash,
      turn: {
        ...fields,
        turnId,
        ...(draftTargetSnapshot ? { draftTargetSnapshot } : {}),
        createdAt: new Date().toISOString()
      }
    }
  };
}
export async function resolvePlotFusionSliceTask(
  reader: PlotFusionSourceReader,
  profiles: ExtrasAgentConfigStore,
  task: Extract<ExtrasAgentTask, { agentId: "plot-fusion-slice" }>,
  capacity: Capacity
): Promise<ExtrasTaskResolution> {
  const resolved = ExtrasAgentResolvedTaskSchema.parse({
    agentId: task.agentId,
    profile: await profiles.resolve(task.agentId, task.profileId),
    input: await reader.sliceInput(task.input)
  });
  assertExtrasAgentBudget(resolved, capacity);
  return { task: resolved };
}
