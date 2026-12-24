<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch
} from "vue";
import type {
  BookPlotFusionBookRef,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import WorkspaceFeatureFrame from "../../components/WorkspaceFeatureFrame.vue";
import { uiMessage } from "../../ui-feedback";
import { useBookPlotFusion } from "./useBookPlotFusion";
import { useFusionColumns } from "./useFusionColumns";
import {
  clearFusionDrag,
  getActiveFusionDrag,
  readFusionDragPayload
} from "./plotFusionDrag";
import type { FusionDropTarget } from "./plotFusionTree";
import type { FusionBook, FusionTargetOption } from "./types";
import PlotFusionStatusBar from "./PlotFusionStatusBar.vue";
import PlotFusionOutlineRail from "./PlotFusionOutlineRail.vue";
import PlotFusionNodeInspector from "./PlotFusionNodeInspector.vue";
import PlotFusionCardComparePane from "./PlotFusionCardComparePane.vue";
import PlotFusionSourceShelf from "./PlotFusionSourceShelf.vue";
import PlotFusionQuickActions from "./PlotFusionQuickActions.vue";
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
    }
  ];
  migrated: [book: BookPlotFusionBookRef];
}>();
const fusion = useBookPlotFusion(() => props.book);
const { state, nodes, selectedNodeId, selectedNode, selectedBlock, loading } =
  fusion;
const { body, grid, widths, collapsed, resizeShelf, resizeTree } =
  useFusionColumns();
const rail = ref<InstanceType<typeof PlotFusionOutlineRail>>();
const conversation = ref<HTMLElement>();
const compare = ref(false);
const inspecting = ref(false);
const prefixWarning = ref<string | undefined>();
const reference = shallowRef<PlotFusionBlock | null>(null);
const fullTree = ref(false);
const drawerTarget = shallowRef<FusionTargetOption | null>(null);
const blockIds = computed(() => nodes.value.map((node) => node.blockId));
const index = computed(() =>
  nodes.value.findIndex((n) => n.nodeId === selectedNodeId.value)
);
const workspaceGrid = computed(() => {
  if (!props.editorOpen) return grid.value;
  const width = body.value?.clientWidth || window.innerWidth;
  if (width < 960)
    return {
      gridTemplateColumns:
        "minmax(0,1fr) 6px minmax(240px,0.4fr) 6px minmax(240px,0.4fr)"
    };
  const treeWidth = Math.min(520, Math.max(300, widths.value.tree));
  const conversationWidth = Math.min(
    520,
    Math.max(300, Math.round(width * 0.32))
  );
  const drawerWidth = Math.max(320, width - conversationWidth - treeWidth - 12);
  return {
    gridTemplateColumns: `minmax(0,1fr) 6px minmax(320px,${drawerWidth}px) 6px ${treeWidth}px`
  };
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
  drawerTarget.value = target;
  emit("openTarget", target);
}
function showEditor() {
  if (props.editorAvailable) emit("openEditor");
}
function handleWorkflowAction(action: {
  prompt: string;
  role: "planning" | "drafting" | "review";
  fullTree: boolean;
}) {
  fullTree.value = action.fullTree;
  if (props.book.projectType === "long")
    emit("workflowPrompt", {
      prompt: action.prompt,
      role: action.role,
      sendImmediately: false
    });
  else emit("quickPrompt", action.prompt);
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
      showMapping(false);
      endDrag();
    }
  }
);
watch(fusion.legacyLoadFailed, (failed) => {
  if (failed) uiMessage.error(t("legacyLoadFailed"));
});
onMounted(() => window.addEventListener("keydown", escape));
onBeforeUnmount(() => {
  window.removeEventListener("keydown", escape);
  endDrag();
  clearBookPlotFusionFocusIntent(props.book);
});
watch(
  [
    () => props.book.projectType,
    () => props.book.projectId,
    nodes,
    selectedNodeId,
    fullTree,
    () => props.editorTarget?.kind,
    () => props.editorTarget?.targetId
  ],
  () => {
    const targetFocus = props.editorTarget
      ? nodes.value
          .filter((node) =>
            node.targetLinks.some(
              (link) =>
                link.kind === props.editorTarget?.kind &&
                link.targetId === props.editorTarget.targetId
            )
          )
          .map((node) => node.nodeId)
      : [];
    setBookPlotFusionFocusIntent(props.book, {
      fullTree: fullTree.value,
      ...(targetFocus.length
        ? { focusedNodeIds: targetFocus }
        : selectedNodeId.value
          ? { focusedNodeId: selectedNodeId.value }
          : {}),
      enabledNodeIds: nodes.value
        .filter((node) => node.enabled)
        .map((node) => node.nodeId)
    });
  },
  { immediate: true }
);
watch(
  () => props.editorOpen,
  (open) => {
    if (!open) drawerTarget.value = null;
  }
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
  if (selectedBlock.value)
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
    :label="t('title')"
    :left-collapsed="leftCollapsed"
    expand-button-class="fusion-expand-sidebar"
    @expand-left="emit('expandLeft')"
  >
    <PlotFusionStatusBar
      :nodes="nodes"
      :state="state"
      :targets="targets"
      :state-loading="loading"
      :collapsed="collapsed"
      :warning="prefixWarning"
      @toggle="collapsed = !collapsed"
      @update:style-node="setStyleAnchor"
      @update:main-source="setMainSource"
      @update:include-raw-text="fusion.setIncludeRawText"
      @update:blocked-names="fusion.setBlockedNames"
    />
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
        <div class="fusion-conversation-tools">
          <PlotFusionQuickActions
            :state="state"
            @prompt="handleWorkflowAction"
          />
          <button
            class="fusion-focus-toggle"
            type="button"
            role="switch"
            :aria-checked="fullTree"
            @click="fullTree = !fullTree"
          >
            {{ fullTree ? t("sendFullTreeOn") : t("sendFullTreeOff") }}
          </button>
        </div>
        <slot name="conversation"
          ><div class="fusion-inspector-placeholder">
            {{ t("conversationUnavailable") }}
          </div></slot
        >
        <div v-if="reference" class="fusion-discuss-hint">
          {{ t("discussDrop", { title: reference.title }) }}
        </div>
      </section>
      <PlotFusionDivider
        v-if="!collapsed"
        :label="t('resizeShelf')"
        controls="fusion-shelf"
        :width="widths.shelf"
        :min="widths.shelfMin"
        :max="widths.shelfMax"
        @resize="resizeShelf"
      />
      <section id="fusion-shelf" class="fusion-middle-panel">
        <nav class="fusion-middle-tabs" :aria-label="t('editorDrawer')">
          <button
            type="button"
            :aria-pressed="!editorOpen"
            @click="emit('closeEditor')"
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
            :inert="inspecting && !!selectedNode"
            :state="state"
            :selected-node-id="selectedNodeId"
            :targets="targets"
            :legacy-sessions="fusion.legacySessions.value"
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
