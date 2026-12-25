<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  watch
} from "vue";
import type {
  BookPlotFusionBookRef,
  FusionDraftScope,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import AppIcon from "../../components/AppIcon.vue";
import PopupSelect, {
  type PopupSelectValue
} from "../../components/PopupSelect.vue";
import WorkspaceFeatureFrame from "../../components/WorkspaceFeatureFrame.vue";
import { uiMessage } from "../../ui-feedback";
import { useBookPlotFusion } from "./useBookPlotFusion";
import { useFusionColumns } from "./useFusionColumns";
import {
  clearFusionDrag,
  getActiveFusionDrag,
  readFusionDragPayload
} from "./plotFusionDrag";
import { outlineRows, type FusionDropTarget } from "./plotFusionTree";
import {
  fusionBookGuideKey,
  type FusionBook,
  type FusionTargetOption
} from "./types";
import PlotFusionStatusBar from "./PlotFusionStatusBar.vue";
import PlotFusionOutlineRail from "./PlotFusionOutlineRail.vue";
import PlotFusionNodeInspector from "./PlotFusionNodeInspector.vue";
import PlotFusionCardComparePane from "./PlotFusionCardComparePane.vue";
import PlotFusionSourceShelf from "./PlotFusionSourceShelf.vue";
import PlotFusionQuickActions, {
  type PlotFusionWorkflowAction
} from "./PlotFusionQuickActions.vue";
import PlotFusionLegacyDraftArchive from "./PlotFusionLegacyDraftArchive.vue";
import PlotFusionDivider from "./PlotFusionDivider.vue";
import PlotFusionStepRoadmap from "./PlotFusionStepRoadmap.vue";
import { persistSelectedFusionBlocks } from "./source-import";
import { onBookPlotFusionPrefixWarning } from "../../composables/agent-conversation/book-plot-fusion-warning";
import {
  clearBookPlotFusionFocusIntent,
  setBookPlotFusionFocusIntent
} from "./focus";
import "./book-plot-fusion-layout.css";
import "./book-plot-fusion-outline.css";
import "./book-plot-fusion-actions.css";
import "./book-plot-fusion-cards.css";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  book: FusionBook;
  treeVisit?: { bookId: string } | undefined;
  draftScope?: import("vue").Ref<FusionDraftScope | undefined> | undefined;
  sessionId?: string | undefined;
  targets: readonly FusionTargetOption[];
  leftCollapsed: boolean;
  editorOpen?: boolean;
  editorAvailable?: boolean;
  editorTarget?: FusionTargetOption | null | undefined;
}>();
const emit = defineEmits<{
  expandLeft: [];
  quickPrompt: [prompt: string];
  openTarget: [target: FusionTargetOption];
  openEditor: [];
  closeEditor: [];
  workflowPrompt: [
    payload: {
      prompt: string;
      role: "planning" | "drafting" | "review";
      sendImmediately: false;
      prepareScope: () => boolean;
    }
  ];
  migrated: [book: BookPlotFusionBookRef];
}>();
const fusion = useBookPlotFusion(() => props.book);
const { state, nodes, selectedNodeId, selectedNode, selectedBlock, loading } =
  fusion;
const { body, grid, widths, collapsed, resizeShelf, resizeTree } =
  useFusionColumns(
    () =>
      props.treeVisit?.bookId === props.book.projectId
        ? props.treeVisit
        : undefined,
    () => !!props.editorOpen
  );
const treeOnly = computed(
  () =>
    props.treeVisit?.bookId === props.book.projectId &&
    collapsed.value &&
    !props.editorOpen
);
const rail = ref<InstanceType<typeof PlotFusionOutlineRail>>();
const conversation = ref<HTMLElement>();
const headerTarget = shallowRef<HTMLElement>();
const channelTarget = shallowRef<HTMLElement>();
const quickActions = ref<InstanceType<typeof PlotFusionQuickActions>>();
const shelf = ref<InstanceType<typeof PlotFusionSourceShelf>>();
const compare = ref(false);
const inspecting = ref(false);
const prefixWarning = ref<string | undefined>();
const reference = shallowRef<PlotFusionBlock | null>(null);
const pinned = computed(() => {
  const scope = props.draftScope?.value;
  return scope?.book.projectId === props.book.projectId &&
    scope.book.projectType === props.book.projectType
    ? scope
    : undefined;
});
const fullTree = computed(() => pinned.value?.fullTree ?? true);
const scopeLabel = computed(() =>
  fullTree.value
    ? t("fullTreeReference")
    : t("continueScope", { count: pinned.value?.nodeIds.length ?? 0 })
);
const scopeOptions = computed(() => {
  const current = state.value;
  const group = { key: "focus", label: t("chooseFocus") };
  return [
    { value: 0, label: t("fullTreeReference") },
    ...outlineRows(current?.tree ?? []).flatMap(({ node, number }) => {
      const title = current?.blocks[node.blockId]?.title;
      return node.enabled && title
        ? [{ value: node.nodeId, label: `${number} ${title}`, group }]
        : [];
    })
  ];
});
function chooseScope(value: PopupSelectValue) {
  if (value === 0) {
    if (pinned.value && props.draftScope) props.draftScope.value = undefined;
  } else if (typeof value === "string") pinScope([value], false);
}
function pinScope(ids: string[], all: boolean) {
  if (!props.draftScope || !state.value || !ids.length) return;
  const { projectId, projectType } = props.book;
  props.draftScope.value = {
    book: { projectId, projectType },
    revision: state.value.revision,
    nodeIds: [...ids],
    fullTree: all
  };
}
function enabledIds() {
  return nodes.value.filter((node) => node.enabled).map((node) => node.nodeId);
}
if (props.book.projectType === "long") {
  const enabled = computed(() => enabledIds().length);
  const status = computed(() => {
    if (loading.value) return "loading";
    if (!state.value) return "error";
    if (!nodes.value.length) return "empty";
    return enabled.value ? "ready" : "disabled";
  });
  provide(fusionBookGuideKey, {
    enabled,
    status,
    guideOpen: shallowRef(),
    pending: computed(() => quickActions.value?.pending ?? 0),
    start(intent) {
      switch (status.value) {
        case "loading":
          return;
        case "error":
          void fusion.refresh();
          return;
        case "empty":
          if (props.editorOpen) emit("closeEditor");
          collapsed.value = false;
          void nextTick(() => shelf.value?.showSources());
          return;
        case "disabled":
          showMapping(false);
          selectNode(nodes.value[0]!.nodeId);
          void nextTick(() =>
            body.value
              ?.querySelector?.<HTMLInputElement>(
                ".fusion-inspector-scroll .fusion-toggle input"
              )
              ?.focus()
          );
          return;
        case "ready":
          quickActions.value?.prepareGuide(intent);
      }
    }
  });
}
const drawerTarget = computed(() =>
  props.editorOpen ? (props.editorTarget ?? null) : null
);
const blockIds = computed(() => nodes.value.map((node) => node.blockId));
const index = computed(() =>
  nodes.value.findIndex((n) => n.nodeId === selectedNodeId.value)
);
const workspaceGrid = computed(() => {
  if (treeOnly.value)
    return {
      gridTemplateColumns: `minmax(0,1fr) 6px 0 0 ${widths.value.tree}px`
    };
  return grid.value;
});
function showMapping(value: boolean) {
  compare.value = value;
  inspecting.value = false;
}
function hoverTab(event: DragEvent, value: boolean) {
  if (!getActiveFusionDrag()) return;
  event.preventDefault();
  showMapping(value);
}
function selectNode(id: string) {
  selectedNodeId.value = id;
  compare.value = false;
  inspecting.value = true;
  void nextTick(() => rail.value?.locate(id));
}
function openTarget(target: FusionTargetOption) {
  emit("openTarget", target);
}
function showEditor() {
  if (props.editorAvailable) emit("openEditor");
}
function handleWorkflowAction(action: PlotFusionWorkflowAction) {
  const source = state.value;
  emit("workflowPrompt", {
    prompt: action.prompt,
    role: action.role,
    sendImmediately: false,
    // A role switch can await history. Do not retarget an occupied draft,
    // a different tree or a conversation that has left this workspace.
    prepareScope() {
      if (!conversation.value || source !== state.value) return false;
      const ids = action.fullTree ? enabledIds() : action.focusedNodeIds;
      if (ids?.length) pinScope(ids, action.fullTree);
      void nextTick(() =>
        conversation.value?.querySelector("textarea")?.focus()
      );
      return true;
    }
  });
}
function locate(blockId: string, open = false) {
  const node = nodes.value.find((n) => n.blockId === blockId);
  if (!node) return;
  if (open) selectNode(node.nodeId);
  else void rail.value?.locate(node.nodeId);
}
function step(delta: number) {
  const node = nodes.value[index.value + delta];
  if (node) selectNode(node.nodeId);
}
function back() {
  inspecting.value = false;
  if (selectedNodeId.value) void rail.value?.locate(selectedNodeId.value);
}
function escape(event: KeyboardEvent) {
  if (
    event.key !== "Escape" ||
    event.defaultPrevented ||
    !inspecting.value ||
    event.isComposing
  )
    return;
  if (body.value?.querySelector?.(".fusion-books")) return;
  const active = document.activeElement as HTMLElement | null;
  if (active?.closest?.(".fusion-inspector-scroll")) active.blur();
  back();
}
function endDrag() {
  reference.value = null;
  clearFusionDrag();
}
watch(
  () => [props.book.projectType, props.book.projectId] as const,
  ([type, id], [oldType, oldId]) => {
    if (type !== oldType || id !== oldId) {
      clearBookPlotFusionFocusIntent({
        projectType: oldType,
        projectId: oldId
      });
      prefixWarning.value = undefined;
      showMapping(false);
      endDrag();
    }
  }
);
onMounted(() => window.addEventListener("keydown", escape));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", escape);
  endDrag();
  clearBookPlotFusionFocusIntent(props.book);
});
const scopeHint = computed(() => {
  const scope = pinned.value;
  if (!scope) return t("sendAllHint");
  if (scope.fullTree) return t("sendPinnedTreeHint");
  const ids = scope.nodeIds;
  const node =
    ids.length === 1 && nodes.value.find((item) => item.nodeId === ids[0]);
  const title = node && state.value?.blocks[node.blockId]?.title;
  return t("sendFocusHint", { scope: title || scopeLabel.value });
});
// Only explicit draft references carry IDs. Browsing nodes or opening the
// linked editor never narrows the live tree resolved by Main at send time.
watch(
  [() => props.book.projectType, () => props.book.projectId, pinned],
  () => {
    const scope = pinned.value;
    setBookPlotFusionFocusIntent(
      props.book,
      !scope
        ? { fullTree: true }
        : scope.fullTree
          ? { fullTree: true, enabledNodeIds: scope.nodeIds }
          : { fullTree: false, focusedNodeIds: scope.nodeIds }
    );
  },
  { immediate: true }
);
const stopPrefixWarning = onBookPlotFusionPrefixWarning(({ book, warning }) => {
  if (
    book.projectType === props.book.projectType &&
    book.projectId === props.book.projectId
  )
    prefixWarning.value = warning ?? undefined;
});
onBeforeUnmount(stopPrefixWarning);
function addBlocks(blocks: readonly PlotFusionBlock[]) {
  return persistSelectedFusionBlocks(blocks, {
    addBlocks: fusion.addBlocks,
    onAdded: () => {
      const last = blocks.at(-1);
      if (last) locate(last.blockId);
    },
    onFailure: () => {
      if (!state.value) uiMessage.error(t("addFailed"));
    }
  });
}
async function insertBlock(block: PlotFusionBlock, target: FusionDropTarget) {
  await fusion.insertBlockAt(block, target);
  locate(block.blockId);
}
async function moveNode(...args: Parameters<typeof fusion.moveNode>) {
  await fusion.moveNode(...args);
  void rail.value?.locate(args[0]);
}
function setStyleAnchor(id: string | null) {
  const current = id ?? nodes.value.find((node) => node.styleAnchor)?.nodeId;
  if (current) void fusion.updateNode(current, { styleAnchor: !!id });
}
function setMainSource(input: {
  scope:
    import("@maomaoxiezuo/contracts/renderer").PlotFusionMainSourceScope | null;
  sourceId: string | null;
}) {
  void fusion.setMainSource(input.scope, input.sourceId);
}
function selectedBranchChildCount(): number {
  const rootId = selectedNodeId.value;
  if (!rootId) return 0;
  const descendants = new Set([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes.value) {
      if (
        node.parentId &&
        descendants.has(node.parentId) &&
        !descendants.has(node.nodeId)
      ) {
        descendants.add(node.nodeId);
        changed = true;
      }
    }
  }
  return descendants.size - 1;
}
function removeSelectedNode() {
  const selected = selectedNode.value;
  if (!selected) return;
  const childCount = selectedBranchChildCount();
  const message = childCount
    ? t("removeNodeConfirmWithChildren", { count: childCount })
    : t("removeNodeConfirm");
  if (window.confirm(message)) void fusion.removeNode(selected.nodeId);
}
function toggleTarget(target: FusionTargetOption) {
  if (selectedNode.value)
    void fusion.toggleTargetLink(selectedNode.value, target);
}
async function prompt(text: string) {
  emit("quickPrompt", text);
  await nextTick();
  conversation.value
    ?.querySelector?.<HTMLTextAreaElement>(".composer-input-surface textarea")
    ?.focus();
}
function createCardPrompt() {
  const target =
    props.book.projectType === "long"
      ? t("longCardType")
      : t("catalogCardType");
  if (!selectedBlock.value) return;
  if (!pinned.value && selectedNode.value?.enabled)
    pinScope([selectedNode.value.nodeId], false);
  void prompt(
    t("createCardPrompt", { title: selectedBlock.value.title, target })
  );
}
function discuss(event: DragEvent, drop = false) {
  const payload = readFusionDragPayload(event);
  if (drop) endDrag();
  if (!payload) return;
  const block =
    payload.kind === "source_block"
      ? payload.block
      : nodes.value.some(
            (n) => n.nodeId === payload.nodeId && n.blockId === payload.blockId
          )
        ? state.value?.blocks[payload.blockId]
        : null;
  if (!block) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  if (drop)
    void prompt(
      t("referencePrompt", {
        title: block.title,
        chapter: block.sourceRef.chapterLabel
      })
    );
  else reference.value = block;
}
function leave(event: DragEvent) {
  if (!conversation.value?.contains(event.relatedTarget as Node | null))
    reference.value = null;
}
async function migrateLegacySession(sessionId: string) {
  const result = await fusion.migrateLegacySession(sessionId);
  if (!result) {
    uiMessage.error(t("legacyMigrationFailed"));
    return;
  }
  uiMessage.success(t("legacyMigrated"));
  emit("migrated", result.book);
}
</script>
<template>
  <WorkspaceFeatureFrame
    class="book-plot-fusion-workspace"
    data-conversation-surface
    :label="treeOnly ? t('outline') : t('title')"
    :left-collapsed="leftCollapsed"
    expand-button-class="fusion-expand-sidebar"
    @expand-left="emit('expandLeft')"
  >
    <PlotFusionStatusBar
      :book="book"
      :nodes="nodes"
      :state="state"
      :targets="targets"
      :state-loading="loading"
      :collapsed="collapsed && !editorOpen"
      :tree-only="treeOnly"
      :editor-open="!!editorOpen"
      :warning="prefixWarning"
      @toggle="
        if (editorOpen) emit('closeEditor');
        collapsed = editorOpen || !collapsed;
      "
      @update:style-node="setStyleAnchor"
      @update:main-source="setMainSource"
      @update:include-raw-text="fusion.setIncludeRawText"
      @update:blocked-names="fusion.setBlockedNames"
    >
      <template #settings>
        <div v-if="book.projectType === 'long'" ref="channelTarget" />
        <PlotFusionLegacyDraftArchive
          :drafts="state?.legacyDrafts ?? []"
          :active-draft-id="state?.activeLegacyDraftId ?? null"
        />
        <PlotFusionStepRoadmap
          v-if="book.projectType !== 'short'"
          :book="book"
          :node-count="nodes.length"
          :target="drawerTarget"
        />
        <div class="fusion-legacy-upgrade">
          <slot name="legacy-upgrade" />
        </div>
      </template>
      <div class="fusion-conversation-tools">
        <PlotFusionQuickActions
          ref="quickActions"
          :project-type="book.projectType"
          :state="state"
          @prompt="handleWorkflowAction"
        />
        <PopupSelect
          class="fusion-focus-toggle"
          :class="{ 'is-focused': !fullTree }"
          variant="compact"
          size="small"
          :model-value="pinned ? '' : 0"
          :placeholder="scopeLabel"
          :accessible-label="t('chooseFocus')"
          :title="scopeHint"
          :options="scopeOptions"
          @update:model-value="chooseScope"
        >
          <template #prefix>
            <AppIcon :name="fullTree ? 'list' : 'pin'" :size="14" />
          </template>
        </PopupSelect>
      </div>
      <div ref="headerTarget" class="fusion-records" />
    </PlotFusionStatusBar>
    <div
      ref="body"
      class="fusion-workspace-body"
      :style="workspaceGrid"
      @dragend="endDrag"
      @drop="endDrag"
    >
      <section
        ref="conversation"
        class="fusion-conversation-panel"
        :aria-label="t('aiConversation')"
        @dragover.capture="discuss($event)"
        @drop.capture="discuss($event, true)"
        @dragleave="leave"
      >
        <slot
          name="conversation"
          :header-target="headerTarget"
          :channel-target="channelTarget"
          ><div class="fusion-inspector-placeholder">
            {{ t("conversationUnavailable") }}
          </div></slot
        >
        <div v-if="reference" class="fusion-discuss-hint">
          {{ t("discussDrop", { title: reference.title }) }}
        </div>
      </section>
      <PlotFusionDivider
        v-if="!collapsed || editorOpen"
        :label="t('resizeShelf')"
        controls="fusion-shelf"
        :width="widths.shelf"
        :min="widths.shelfMin"
        :max="widths.shelfMax"
        @resize="resizeShelf"
      />
      <section
        v-show="!treeOnly"
        id="fusion-shelf"
        class="fusion-middle-panel"
        :class="{ folded: collapsed && !editorOpen }"
      >
        <nav
          v-if="!collapsed || editorOpen"
          class="fusion-middle-tabs"
          :aria-label="t('editorDrawer')"
        >
          <button
            type="button"
            :aria-pressed="!editorOpen"
            @click="
              collapsed = false;
              emit('closeEditor');
            "
          >
            {{ t("sourceShelfTab") }}
          </button>
          <button
            type="button"
            :aria-pressed="!!editorOpen"
            :disabled="!editorAvailable && !editorOpen"
            @click="showEditor"
          >
            {{ editorTarget?.title ?? t("editorTab") }}
          </button>
        </nav>
        <section v-if="editorOpen" class="fusion-shelf fusion-editor-drawer">
          <div class="fusion-editor-drawer-content">
            <slot name="editor" />
          </div>
        </section>
        <PlotFusionSourceShelf
          v-else
          ref="shelf"
          :key="`${book.projectType}:${book.projectId}`"
          class="fusion-shelf"
          :book="book"
          :collapsed="collapsed"
          :existing-block-ids="blockIds"
          :add-blocks="addBlocks"
          @expand="collapsed = false"
          @locate="locate($event, true)"
        />
      </section>
      <PlotFusionDivider
        :class="{ 'beside-middle': !collapsed || editorOpen }"
        :label="t('resizeTree')"
        controls="fusion-tree"
        :width="widths.tree"
        :min="widths.treeMin"
        :max="widths.treeMax"
        @resize="resizeTree"
      />
      <aside id="fusion-tree" class="fusion-tree">
        <header class="fusion-tree-tabs">
          <button
            type="button"
            :aria-pressed="!compare"
            @click="showMapping(false)"
            @dragover="hoverTab($event, false)"
          >
            {{ t("outline") }} ({{ nodes.length }})
          </button>
          <button
            type="button"
            :aria-pressed="compare"
            @click="showMapping(true)"
            @dragover="hoverTab($event, true)"
          >
            {{ t("compare") }}
          </button>
        </header>
        <template v-if="state">
          <PlotFusionOutlineRail
            ref="rail"
            v-show="!compare"
            :add-blocks="addBlocks"
            :inert="inspecting && !!selectedNode"
            :state="state"
            :selected-node-id="selectedNodeId"
            :targets="targets"
            :key="`${book.projectType}:${book.projectId}`"
            :legacy-sessions="fusion.legacySessions.value"
            :legacy-loading="fusion.legacyLoading.value"
            :legacy-load-failed="fusion.legacyLoadFailed.value"
            @load-legacy="fusion.refreshLegacySessions"
            :legacy-migrating-session-id="fusion.legacyMigratingSessionId.value"
            @select="selectNode"
            @insert-block="insertBlock"
            @move="moveNode"
            @open-target="openTarget"
            @migrate-legacy="migrateLegacySession"
          />
          <PlotFusionCardComparePane
            v-if="compare"
            :state="state"
            :node="selectedNode"
            :targets="targets"
            @select="selectNode"
            @link="fusion.linkTarget"
            @toggle="toggleTarget"
            @create-from-node="createCardPrompt"
          />
          <PlotFusionNodeInspector
            v-if="inspecting && selectedNode"
            :key="selectedNode.nodeId"
            :node="selectedNode"
            :block="selectedBlock"
            :targets="targets"
            :previous="index > 0"
            :next="index < nodes.length - 1"
            @back="back"
            @step="step"
            @patch="
              selectedNode && fusion.updateNode(selectedNode.nodeId, $event)
            "
            @remove="removeSelectedNode"
            @toggle-target="toggleTarget"
          />
        </template>
        <div v-else class="fusion-inspector-placeholder">
          {{ loading ? t("stateLoading") : t("loadFailed") }}
        </div>
      </aside>
    </div>
  </WorkspaceFeatureFrame>
</template>
