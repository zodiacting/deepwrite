import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
  toValue,
  type MaybeRefOrGetter
} from "vue";
import type {
  BookPlotFusionNode,
  BookPlotFusionStatePatch,
  BookPlotFusionState,
  BookPlotFusionTargetLink,
  BookPlotFusionMigratedBookResult,
  PlotFusionMainSourceScope,
  PlotFusionBlock,
  PlotFusionSessionSummary
} from "@maomaoxiezuo/contracts/renderer";
import { plotFusionSourceId } from "@maomaoxiezuo/contracts/renderer";
import type { FusionBook } from "./types";

import { uiMessage } from "../../ui-feedback";
import { createScopedTranslator } from "../../i18n";
import type { BookPlotFusionDragPayload } from "./plotFusionDrag";
import { onBookPlotFusionTargetsChanged } from "./target-refresh";
import {
  notifyBookPlotFusionStateChanged,
  prefetchAddedReferences
} from "./state-refresh";
import {
  appendBlocks,
  makeNode,
  outlineRows,
  placeNode,
  withoutBranch,
  type FusionDropTarget
} from "./plotFusionTree";
const t = createScopedTranslator("components.bookPlotFusion");

export function useBookPlotFusion(source: MaybeRefOrGetter<FusionBook>) {
  const state = shallowRef<BookPlotFusionState | null>(null);
  const selectedNodeId = ref<string | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const legacySessions = shallowRef<readonly PlotFusionSessionSummary[]>([]);
  const legacyLoading = ref(false);
  const legacyLoadFailed = ref(false);
  const legacyMigratingSessionId = ref<string | null>(null);
  const api = window.maomaoxiezuo?.bookPlotFusion;
  const bookKey = computed(
    () => `${toValue(source).projectType}:${toValue(source).projectId}`
  );
  function bookRef() {
    const { projectType, projectId } = toValue(source);
    return { projectType, projectId };
  }
  let generation = 0;
  let disposed = false;
  const nodes = computed(() =>
    outlineRows(state.value?.tree ?? []).map((row) => row.node)
  );
  const selectedNode = computed(
    () =>
      nodes.value.find(({ nodeId: id }) => id === selectedNodeId.value) ?? null
  );
  const selectedBlock = computed(() => {
    const current = state.value;
    const node = selectedNode.value;
    return current && node ? (current.blocks[node.blockId] ?? null) : null;
  });

  async function refresh(): Promise<void> {
    if (!api || disposed) return;
    const request = generation;
    loading.value = true;
    try {
      const result = await api.getState({ book: bookRef() });
      if (
        request === generation &&
        (!state.value || result.revision >= state.value.revision)
      )
        state.value = result;
    } catch {
      if (request === generation) uiMessage.error(t("loadFailed"));
    } finally {
      if (request === generation) loading.value = false;
    }
  }

  async function refreshLegacySessions(): Promise<void> {
    if (!api || disposed || legacyLoading.value) return;
    const request = generation;
    legacyLoading.value = true;
    legacyLoadFailed.value = false;
    legacySessions.value = [];
    try {
      const result = await api.listLegacySessions();
      if (request === generation) legacySessions.value = result.sessions;
    } catch {
      if (request === generation) legacyLoadFailed.value = true;
    } finally {
      if (request === generation) legacyLoading.value = false;
    }
  }

  async function migrateLegacySession(
    sessionId: string
  ): Promise<BookPlotFusionMigratedBookResult | null> {
    const session = legacySessions.value.find(
      ({ sessionId: currentId }) => currentId === sessionId
    );
    if (!api || !session || legacyMigratingSessionId.value || disposed)
      return null;
    const request = generation;
    legacyMigratingSessionId.value = sessionId;
    try {
      const result = await api.migrateLegacySession({
        sessionId,
        projectType: bookRef().projectType,
        title: session.title,
        genre: "其他"
      });
      if (request !== generation) return null;
      legacySessions.value = legacySessions.value.filter(
        ({ sessionId: currentId }) => currentId !== sessionId
      );
      return result;
    } catch {
      return null;
    } finally {
      legacyMigratingSessionId.value = null;
    }
  }

  // Build each patch from the latest acknowledged revision, never from a queued snapshot.
  let pending = Promise.resolve();
  function update(
    build: (current: BookPlotFusionState) => BookPlotFusionStatePatch | null
  ) {
    const request = generation;
    const write = pending.then(async () => {
      const current = state.value;
      if (!api || !current || disposed || request !== generation) return false;
      const patch = build(current);
      if (!patch) return false;
      saving.value = true;
      try {
        const result = await api.updateState({
          book: bookRef(),
          expectedRevision: current.revision,
          patch
        });
        if (request !== generation) return false;
        state.value = result;
        if (patch.tree) void prefetchAddedReferences(api, current, result);
        notifyBookPlotFusionStateChanged(bookRef());
        if (!selectedNode.value) selectedNodeId.value = null;
        return true;
      } catch {
        if (request !== generation) return false;
        uiMessage.error(t("saveFailed"));
        await refresh();
        return false;
      } finally {
        saving.value = false;
      }
    });
    pending = write.then(
      () => undefined,
      () => undefined
    );
    return write;
  }

  function addBlocks(blocks: readonly PlotFusionBlock[]) {
    return update((current) => appendBlocks(current, blocks));
  }

  function insertBlockAt(block: PlotFusionBlock, target?: FusionDropTarget) {
    if (!target) return addBlocks([block]);
    const existing = nodes.value.find((node) => node.blockId === block.blockId);
    if (existing)
      return moveNode(
        existing.nodeId,
        target.parentId,
        target.anchorId,
        target.placement
      );
    return update((current) => {
      const found = current.tree.find((node) => node.blockId === block.blockId);
      const node = found ?? makeNode(block.blockId, 0);
      if (!found && target.placement === "child")
        node.relation = "fusion_group";
      const tree = placeNode(current.tree, node, target);
      if (!tree) return null;
      return found
        ? { tree }
        : {
            blocks: { ...current.blocks, [block.blockId]: block },
            tree,
            ...(current.mainSourceId === undefined
              ? { mainSourceId: plotFusionSourceId(block.sourceRef) }
              : {})
          };
    });
  }

  function moveNode(
    id: string,
    parentId: string | null,
    anchorId?: string,
    placement: FusionDropTarget["placement"] = "before"
  ) {
    return update((current) => {
      const node = current.tree.find((n) => n.nodeId === id);
      const tree =
        node &&
        placeNode(current.tree, node, { parentId, anchorId, placement });
      return tree ? { tree } : null;
    });
  }

  function updateNode(
    id: string,
    patch: Partial<Omit<BookPlotFusionNode, "nodeId" | "blockId">>
  ) {
    return update(({ tree }) => {
      if (!tree.some((n) => n.nodeId === id)) return null;
      return {
        tree: tree.map((node) => {
          if (node.nodeId === id) return { ...node, ...patch };
          return patch.styleAnchor && node.styleAnchor
            ? { ...node, styleAnchor: false }
            : node;
        })
      };
    });
  }

  function removeNode(id: string) {
    return update((current) => withoutBranch(current, id));
  }

  function setIncludeRawText(includeRawText: boolean) {
    return update((current) =>
      current.includeRawText === includeRawText ? null : { includeRawText }
    );
  }

  function setBlockedNames(names: readonly string[]) {
    const blockedNames = [
      ...new Set(names.map((name) => name.trim()).filter(Boolean))
    ].slice(0, 500);
    return update((current) =>
      current.blockedNames.length === blockedNames.length &&
      current.blockedNames.every((name, index) => name === blockedNames[index])
        ? null
        : { blockedNames }
    );
  }

  function setMainSource(
    scope: PlotFusionMainSourceScope | null,
    sourceId: string | null
  ) {
    return update((current) => {
      if (!scope)
        return current.mainSourceId === sourceId
          ? null
          : { mainSourceId: sourceId };
      const existing = current.mainSourceOverrides.find(
        (entry) => entry.scopeKind === scope.kind && entry.scopeId === scope.id
      );
      if (existing?.sourceId === sourceId) return null;
      return {
        mainSourceOverrides: [
          ...current.mainSourceOverrides.filter(
            (entry) =>
              entry.scopeKind !== scope.kind || entry.scopeId !== scope.id
          ),
          { scopeKind: scope.kind, scopeId: scope.id, sourceId }
        ]
      };
    });
  }

  function linkTarget(
    payload: BookPlotFusionDragPayload,
    target: BookPlotFusionTargetLink,
    toggle = false
  ) {
    const { kind, targetId } = target;
    return update((current) => {
      const node = current.tree.find((n) =>
        payload.kind === "tree_node"
          ? n.nodeId === payload.nodeId && n.blockId === payload.blockId
          : n.blockId === payload.block.blockId
      );
      if (!node)
        return payload.kind === "source_block"
          ? appendBlocks(current, [payload.block], { kind, targetId })
          : null;
      const rest = node.targetLinks.filter(
        (link) => link.kind !== kind || link.targetId !== targetId
      );
      const linked = rest.length !== node.targetLinks.length;
      if (linked && !toggle) return null;
      const targetLinks = linked ? rest : [...rest, { kind, targetId }];
      return {
        tree: current.tree.map((n) => (n === node ? { ...n, targetLinks } : n))
      };
    });
  }

  function toggleTargetLink(
    node: BookPlotFusionNode,
    target: BookPlotFusionTargetLink
  ) {
    return linkTarget(
      { kind: "tree_node", nodeId: node.nodeId, blockId: node.blockId },
      target,
      true
    );
  }
  watch(
    bookKey,
    () => {
      generation++;
      state.value = null;
      legacySessions.value = [];
      legacyLoading.value = false;
      legacyLoadFailed.value = false;
      selectedNodeId.value = null;
      void refresh();
    },
    { immediate: true }
  );
  const stopTargetRefresh = onBookPlotFusionTargetsChanged((book) => {
    const current = toValue(source);
    if (
      current.projectType === book.projectType &&
      current.projectId === book.projectId
    )
      void refresh();
  });

  onBeforeUnmount(() => {
    disposed = true;
    generation++;
    stopTargetRefresh();
  });

  return {
    state,
    nodes,
    selectedNodeId,
    selectedNode,
    selectedBlock,
    loading,
    saving,
    legacySessions,
    legacyLoading,
    legacyLoadFailed,
    legacyMigratingSessionId,
    refresh,
    refreshLegacySessions,
    migrateLegacySession,
    insertBlockAt,
    addBlocks,
    linkTarget,
    updateNode,
    removeNode,
    setIncludeRawText,
    setBlockedNames,
    setMainSource,
    moveNode,
    toggleTargetLink
  };
}
