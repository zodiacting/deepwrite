import { computed, onMounted, onScopeDispose, ref, watch } from "vue";
import type {
  MaomaoxiezuoApi,
  ModelSettings,
  PlotFusionPatch,
  PlotFusionSliceTaskInput,
  PlotTreeNode
} from "@maomaoxiezuo/contracts/renderer";
import { createDecompositionModelCapacities } from "../long-book-decomposition/model-capacity";
import { uiMessage } from "../../ui-feedback";
import { editNode, moveNode, type TreeMove } from "./plotFusionTree";
import {
  corpusState,
  estimateBudget,
  budgetWarning,
  requireBudget
} from "./plotFusionBudget";
import { report, usePlotFusionRun } from "./usePlotFusionRun";
import { usePlotFusionStorage } from "./usePlotFusionStorage";
import { t } from "./messages";
import { usePlotFusionDrafts } from "./usePlotFusionDrafts";
import { usePlotFusionReferences } from "./usePlotFusionReferences";

export function usePlotFusionSession(props: {
  api: MaomaoxiezuoApi;
  settings: ModelSettings | null;
}) {
  const { api } = props;
  const storage = usePlotFusionStorage(api.plotFusion!);
  const { session, sessions, unsaved } = storage;
  const run = usePlotFusionRun(api);
  const busy = ref(false);
  const syncRun = ref("");
  const acceptedRun = ref(false);
  const locked = computed(() => busy.value || !!syncRun.value);
  const composerDisabled = computed(() => busy.value && !acceptedRun.value);
  const message = ref("");
  let pendingSubmittedMessage: string | undefined;
  const drafts = new Map<string, string>();
  const summary = ref("");
  const rebuild = ref(false);
  const models = computed(
    () => props.settings?.models.filter((m) => m.enabled !== false) ?? []
  );
  const selected = computed(() => {
    const id = session.value?.modelId;
    // Never silently send a previous model's source material to a different provider.
    if (id) return models.value.find((m) => m.id === id);
    return (
      models.value.find((m) => m.id === props.settings?.defaultModelId) ??
      models.value[0]
    );
  });

  const referenceState = usePlotFusionReferences(
    api,
    session,
    locked,
    storage.add
  );

  const capacities = createDecompositionModelCapacities(() => api);
  onScopeDispose(capacities.dispose);
  watch(
    selected,
    (m) => {
      if (api.plotFusion && m && !m.contextWindow)
        void capacities.resolve(m).catch(() => {
          if (selected.value === m) uiMessage.warning(t("noWindow"));
        });
    },
    { immediate: true }
  );
  const model = computed(() => {
    const m = selected.value;
    if (!m || m.contextWindow) return m;
    const capacity = capacities.peek(m);
    return capacity
      ? {
          ...m,
          contextWindow: capacity.contextWindow,
          maxTokens: capacity.maxTokens
        }
      : m;
  });
  const levels = computed(() => [
    "off",
    ...(model.value?.reasoning ? model.value.thinkingLevelOptions : [])
  ]);
  const thinking = computed(() => {
    const level = session.value?.thinkingLevel;
    return level && levels.value.includes(level)
      ? level
      : model.value?.reasoning
        ? model.value.defaultThinkingLevel
        : "off";
  });
  const temperatures = computed(() =>
    thinking.value === "off" ? (model.value?.temperatureOptions ?? []) : []
  );
  const temperature = computed(
    () =>
      temperatures.value.find((v) => v === session.value?.temperature) ??
      temperatures.value[1] ??
      temperatures.value[0]
  );
  const corpus = computed(
    () => session.value && corpusState(session.value, rebuild.value)
  );
  const budget = computed(
    () =>
      session.value &&
      estimateBudget(
        session.value,
        model.value,
        message.value,
        corpus.value,
        rebuild.value ? summary.value : session.value.draftSummary
      )
  );
  const notify = budgetWarning(uiMessage.warning);
  watch(
    () => budget.value?.high,
    (high) => notify(!!high)
  );
  watch(
    () => session.value?.sessionId,
    (next, previous) => {
      if (previous) drafts.set(previous, message.value);
      message.value = next ? (drafts.get(next) ?? "") : "";
      summary.value = "";
      rebuild.value = false;
      notify(false);
      notify(!!budget.value?.high);
    },
    { flush: "sync" }
  );
  async function guard(operation: () => Promise<void> | void) {
    if (busy.value) return;
    busy.value = true;
    try {
      await storage.flush();
      await operation();
    } catch (error) {
      report(error);
    } finally {
      busy.value = false;
    }
  }
  const load = (id?: string) =>
    guard(async () => {
      if (!api.plotFusion) throw new Error(t("desktop"));
      await storage.load(id);
      syncRun.value = "";
    });
  onMounted(() => void load());
  function patch(changes: PlotFusionPatch) {
    if (!locked.value) storage.patch(changes);
  }
  // A draft revision must not become active until Main acknowledges the write.
  async function commitDraft(changes: PlotFusionPatch) {
    const current = session.value;
    if (!current || locked.value) return false;
    busy.value = true;
    try {
      await storage.flush();
      if (
        current.sessionId !== session.value?.sessionId ||
        current.activeDraftId !== session.value.activeDraftId
      )
        return false;
      const saved = await api.plotFusion!.updateSession({
        sessionId: current.sessionId,
        patch: changes
      });
      if (
        saved.sessionId !== current.sessionId ||
        saved.activeDraftId !== changes.activeDraftId ||
        !saved.drafts.some(
          (d) =>
            d.draftId === changes.activeDraftId &&
            d.content === changes.drafts?.at(-1)?.content
        )
      )
        throw new Error(t("notCommitted"));
      storage.accept(saved);
      return true;
    } catch (error) {
      report(error);
      return false;
    } finally {
      busy.value = false;
    }
  }
  const draftState = usePlotFusionDrafts(session, patch, locked, commitDraft);
  function selectModel(id: string) {
    const next = models.value.find((m) => m.id === id);
    if (next)
      patch({
        modelId: id,
        thinkingLevel: next.reasoning ? next.defaultThinkingLevel : "off",
        temperature: next.temperatureOptions?.[1]
      });
  }
  function edit(id: string, changes: Parameters<typeof editNode>[2]) {
    if (session.value)
      patch({ tree: editNode(session.value.tree, id, changes) });
  }
  function move(node: PlotTreeNode, action: TreeMove) {
    const s = session.value;
    if (!s) return;
    const tree = moveNode(s.tree, node.nodeId, action);
    if (tree === s.tree) return;
    if (action !== "remove" || tree.some((n) => n.blockId === node.blockId))
      return patch({ tree });
    const blocks = { ...s.blocks };
    delete blocks[node.blockId];
    patch({ tree, blocks });
  }
  function setSummary(text: string) {
    if (text.length > 32000) return uiMessage.warning(t("summaryLimit"));
    summary.value = summary.value === text ? "" : text;
    uiMessage.info(t(summary.value ? "selectedSummary" : "unsetSummary"));
  }
  function toggleRebuild() {
    if (!rebuild.value && !window.confirm(t("confirmRebuild"))) return;
    rebuild.value = !rebuild.value;
  }
  async function refresh() {
    const current = await api.plotFusion!.getSession({
      sessionId: session.value!.sessionId
    });
    if (!current.turns.some((turn) => turn.runId === syncRun.value)) {
      // A successful disk read with no corresponding turn (e.g. empty answer)
      // is distinct from an unknown commit after an IPC failure.
      syncRun.value = "";
      throw new Error(t("notCommitted"));
    }
    storage.accept(current);
    const committed = current.turns.find(
      (turn) => turn.runId === syncRun.value
    );
    if (committed?.uiBadge.profilePromptChanged)
      uiMessage.info(t("profileRebuilt"));
    if (message.value === pendingSubmittedMessage) message.value = "";
    pendingSubmittedMessage = undefined;
    if (rebuild.value) summary.value = "";
    rebuild.value = false;
    syncRun.value = "";
  }
  function send() {
    if (locked.value || !message.value.trim()) return;
    const submittedMessage = message.value;
    return guard(async () => {
      const s = session.value;
      if (!s || !model.value || !budget.value) throw new Error(t("noWindow"));
      requireBudget(budget.value);
      const { sessionId, tree, blocks, includeRawText, cacheRetention } = s;
      pendingSubmittedMessage = submittedMessage;
      acceptedRun.value = false;
      message.value = "";
      try {
        const result = await run.chat(
          {
            sessionId,
            blocks,
            tree,
            includeRawText,
            cacheRetention,
            ...(rebuild.value
              ? { rebuildContext: true, draftSummary: summary.value }
              : {}),
            ...(draftState.draftTarget.value
              ? { draftTarget: draftState.draftTarget.value }
              : {})
          },
          submittedMessage.trim(),
          model.value,
          thinking.value,
          temperature.value,
          () => {
            acceptedRun.value = true;
          }
        );
        if (!result) {
          if (!message.value) message.value = submittedMessage;
          pendingSubmittedMessage = undefined;
          return;
        }
        if (!result.runId) throw new Error(t("notCommitted"));
        syncRun.value = result.runId;
        await refresh();
      } catch (error) {
        if (!message.value) message.value = submittedMessage;
        if (!syncRun.value) pendingSubmittedMessage = undefined;
        throw error;
      } finally {
        acceptedRun.value = false;
      }
    });
  }
  async function slice(input: PlotFusionSliceTaskInput) {
    if (locked.value) return;
    busy.value = true;
    try {
      await storage.flush();
      if (!model.value) throw new Error(t("noWindow"));
      return await run.slice(input, model.value);
    } finally {
      busy.value = false;
    }
  }
  return {
    session,
    sessions,
    unsaved,
    busy,
    locked,
    composerDisabled,
    models,
    model,
    levels,
    thinking,
    temperature,
    temperatures,
    selectModel,
    corpus,
    budget,
    patch,
    adding: storage.adding,
    addResolvedBlock: storage.addResolvedBlock,
    addResolvedBlocks: storage.addResolvedBlocks,
    ...referenceState,
    ...draftState,
    edit,
    move,
    load,
    create: () => guard(storage.create),
    remove: () => guard(storage.remove),
    guard,
    syncRun,
    refresh: () => guard(refresh),
    message,
    summary,
    setSummary,
    rebuild,
    toggleRebuild,
    send,
    slice,
    run
  };
}
export type FusionController = ReturnType<typeof usePlotFusionSession>;
