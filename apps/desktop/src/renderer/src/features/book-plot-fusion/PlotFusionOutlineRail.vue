<script setup lang="ts">
import { computed, ref, onBeforeUnmount, onMounted, nextTick } from "vue";
import type {
  BookPlotFusionNode,
  BookPlotFusionState,
  PlotFusionBlock,
  PlotFusionSessionSummary
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import type { FusionTargetOption } from "./types";
import {
  plotFusionSourceId,
  plotFusionSourceTitle,
  resolvePlotFusionMainSourceId
} from "@maomaoxiezuo/contracts/renderer";

import {
  startFusionDrag,
  clearFusionDrag,
  readFusionDragPayload,
  computeDropPlacement
} from "./plotFusionDrag";
import PlotFusionPasteForm from "./PlotFusionPasteForm.vue";
import {
  isAuthorEvent,
  outlineRows,
  type FusionDropTarget
} from "./plotFusionTree";
const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  state: BookPlotFusionState;
  addBlocks?: (blocks: readonly PlotFusionBlock[]) => Promise<boolean>;
  selectedNodeId: string | null;
  targets: readonly FusionTargetOption[];
  legacySessions: readonly PlotFusionSessionSummary[];
  legacyLoading?: boolean;
  legacyLoadFailed?: boolean;
  legacyMigratingSessionId: string | null;
}>();
const emit = defineEmits<{
  select: [nodeId: string];
  insertBlock: [block: PlotFusionBlock, target: FusionDropTarget];
  move: [
    nodeId: string,
    parentId: string | null,
    anchorId: string | undefined,
    placement: "before" | "child" | "after" | "root_end"
  ];
  openTarget: [target: FusionTargetOption];
  loadLegacy: [];
  migrateLegacy: [sessionId: string];
}>();
const rows = computed(() => outlineRows(props.state.tree));
const legacyExpanded = ref(false);
const dragOverState = ref<
  | { nodeId: string; placement: FusionDropTarget["placement"] }
  | "root_end"
  | null
>(null);
const pulsing = ref<string | null>(null);
const list = ref<HTMLElement | null>(null);
let timer: ReturnType<typeof setTimeout>;
async function locate(id: string) {
  clearTimeout(timer);
  pulsing.value = null;
  await nextTick();
  pulsing.value = id;
  const index = rows.value.findIndex((row) => row.node.nodeId === id);
  list.value?.children[index]?.scrollIntoView?.({ block: "nearest" });
  timer = setTimeout(() => (pulsing.value = null), 950);
}
defineExpose({ locate });
function clear() {
  dragOverState.value = null;
}
function end() {
  clear();
  clearFusionDrag();
}
onMounted(() => window.addEventListener("dragend", end));
onBeforeUnmount(() => {
  window.removeEventListener("dragend", end);
  clearTimeout(timer);
});
function placement(event: DragEvent) {
  return computeDropPlacement(
    event.clientY,
    (event.currentTarget as HTMLElement).getBoundingClientRect()
  );
}
function over(event: DragEvent, node?: BookPlotFusionNode) {
  const payload = readFusionDragPayload(event);
  if (!payload) return;
  event.preventDefault();
  if (event.dataTransfer)
    event.dataTransfer.dropEffect =
      payload.kind === "tree_node" ||
      props.state.tree.some((n) => n.blockId === payload.block.blockId)
        ? "move"
        : "copy";
  dragOverState.value = node
    ? { nodeId: node.nodeId, placement: placement(event) }
    : "root_end";
}
function leave(event: DragEvent) {
  if (
    !(event.currentTarget as HTMLElement).contains(
      event.relatedTarget as Node | null
    )
  )
    clear();
}
function drop(event: DragEvent, node?: BookPlotFusionNode) {
  const payload = readFusionDragPayload(event);
  end();
  if (!payload) return;
  event.preventDefault();
  const where = node ? placement(event) : "root_end";
  const parentId = where === "child" ? node!.nodeId : (node?.parentId ?? null);
  const anchorId = where === "child" ? undefined : node?.nodeId;
  if (payload.kind === "source_block")
    emit("insertBlock", payload.block, {
      parentId,
      anchorId,
      placement: where
    });
  else if (
    props.state.tree.some(
      (n) => n.nodeId === payload.nodeId && n.blockId === payload.blockId
    )
  )
    emit("move", payload.nodeId, parentId, anchorId, where);
}
function flags(node: BookPlotFusionNode) {
  const summary =
    node.rawTextOverride === "force_off" ||
    (node.rawTextOverride === "inherit" && !props.state.includeRawText);
  return [
    node.styleAnchor && t("styleAnchor"),
    summary && t("forceOff"),
    !node.enabled && t("disabled")
  ].filter(Boolean);
}
function linkedTarget(link: BookPlotFusionNode["targetLinks"][number]) {
  return props.targets.find(
    (target) =>
      (target.kind === link.kind &&
        (target.targetId === link.targetId ||
          (link.kind === "long_outline" && link.targetId === "outline"))) ||
      (link.kind === "catalog_stage_doc" &&
        link.targetId === "character_design" &&
        target.kind === "catalog_character" &&
        target.targetId === link.targetId)
  );
}
function openLinkedTarget(link: BookPlotFusionNode["targetLinks"][number]) {
  const target = linkedTarget(link);
  if (target) emit("openTarget", target);
}
function relationLabel(relation: BookPlotFusionNode["relation"]): string {
  switch (relation) {
    case "sequence":
      return t("relationSequence");
    case "sub_arc":
      return t("relationSubArc");
    case "parallel_thread":
      return t("relationParallel");
    case "fusion_group":
      return t("relationFusion");
    case "alt_branch":
      return t("relationBranch");
    case "reference":
      return t("relationReference");
  }
}
function sourceLabel(node: BookPlotFusionNode): string {
  const block = props.state.blocks[node.blockId];
  if (!block) return "";
  if (isAuthorEvent(block)) return t("authorEvent");
  const sourceId = plotFusionSourceId(block.sourceRef);
  const scopeLink = node.targetLinks.find(
    (link) => link.kind === "long_volume" || link.kind === "script_season"
  );
  const mainSourceId = resolvePlotFusionMainSourceId(
    props.state,
    scopeLink
      ? {
          kind: scopeLink.kind as "long_volume" | "script_season",
          id: scopeLink.targetId
        }
      : undefined
  );
  return `[${mainSourceId === sourceId ? t("mainBook") : t("supportingBook")} · ${plotFusionSourceTitle(block.sourceRef)} · ${block.sourceRef.chapterLabel}]`;
}
</script>

<template>
  <section class="fusion-outline-scroll" :aria-label="t('outline')">
    <details v-if="addBlocks" class="fusion-author-event">
      <summary>{{ t("writeEvent") }}</summary>
      <PlotFusionPasteForm own-event :add-blocks="addBlocks" />
    </details>
    <div
      v-if="rows.length === 0"
      class="fusion-empty-state"
      :class="{ 'is-over': dragOverState === 'root_end' }"
      @dragover="over($event)"
      @dragleave="leave"
      @drop="drop($event)"
    >
      <strong>{{ t("emptyTitle") }}</strong>
      <p>{{ t("emptyBody") }}</p>
      <div class="fusion-legacy-import">
        <button
          class="fusion-secondary-button"
          type="button"
          :aria-expanded="legacyExpanded"
          @click="
            legacyExpanded = !legacyExpanded;
            if (legacyExpanded && !legacySessions.length) emit('loadLegacy');
          "
        >
          {{
            legacySessions.length
              ? t("importLegacySessions", { count: legacySessions.length })
              : t("showLegacySessions")
          }}
        </button>
        <div v-if="legacyExpanded" class="fusion-legacy-session-list">
          <span v-if="legacyLoading" role="status">{{
            t("legacySessionsLoading")
          }}</span>
          <span v-else-if="legacyLoadFailed" role="status"
            >{{ t("legacyLoadFailed") }}
            <button type="button" @click="emit('loadLegacy')">
              {{ t("retry") }}
            </button></span
          >
          <span v-else-if="!legacySessions.length" role="status">{{
            t("noLegacySessions")
          }}</span>
          <button
            v-for="session in legacySessions"
            :key="session.sessionId"
            class="fusion-legacy-session"
            type="button"
            :disabled="legacyMigratingSessionId !== null"
            @click="emit('migrateLegacy', session.sessionId)"
          >
            <strong>{{ session.title }}</strong>
            <small
              >{{ session.blockCount }} {{ t("blocks") }} ·
              {{ session.turnCount }} {{ t("legacyTurns") }}</small
            >
          </button>
        </div>
      </div>
    </div>
    <ol v-else ref="list" class="fusion-outline-list">
      <li
        v-for="{ node, depth, number } in rows"
        :key="node.nodeId"
        class="fusion-outline-row"
        :class="{
          'is-selected': selectedNodeId === node.nodeId,
          'is-pulsing': pulsing === node.nodeId
        }"
        :data-placement="
          dragOverState &&
          dragOverState !== 'root_end' &&
          dragOverState.nodeId === node.nodeId
            ? dragOverState.placement
            : undefined
        "
        :data-relation="node.relation"
        :style="{ '--fusion-depth': depth }"
        draggable="true"
        @dragstart="
          startFusionDrag($event, {
            kind: 'tree_node',
            nodeId: node.nodeId,
            blockId: node.blockId
          })
        "
        @dragend="end"
        @dragover="over($event, node)"
        @dragleave="leave"
        @drop="drop($event, node)"
      >
        <button
          class="fusion-outline-card"
          type="button"
          @click="emit('select', node.nodeId)"
        >
          <span class="fusion-node-title"
            ><span class="fusion-node-order">{{ number }}</span
            ><strong>{{ state.blocks[node.blockId]?.title }}</strong
            ><small>{{ relationLabel(node.relation) }}</small>
            <small class="fusion-source-role">{{ sourceLabel(node) }}</small>
          </span>
          <span
            class="fusion-node-copy"
            :class="{ 'has-note': node.instruction.trim() }"
            >{{
              node.instruction.trim()
                ? `✎ ${node.instruction}`
                : state.blocks[node.blockId]?.summary || t("noSummary")
            }}</span
          >
        </button>
        <div
          v-if="node.targetLinks.length || flags(node).length"
          class="fusion-linked-chips"
        >
          <button
            v-for="link in node.targetLinks"
            :key="`${link.kind}:${link.targetId}`"
            type="button"
            :disabled="!linkedTarget(link)"
            @click="openLinkedTarget(link)"
          >
            ↗ {{ linkedTarget(link)?.title ?? t("missingTarget") }}
          </button>
          <small v-for="label in flags(node)" :key="String(label)">{{
            label
          }}</small>
        </div>
      </li>
      <li
        class="fusion-root-end-drop"
        :class="{ 'is-over': dragOverState === 'root_end' }"
        @dragover="over($event)"
        @dragleave="leave"
        @drop="drop($event)"
      >
        {{ t("dropAtRootEnd") }}
      </li>
    </ol>
  </section>
</template>
