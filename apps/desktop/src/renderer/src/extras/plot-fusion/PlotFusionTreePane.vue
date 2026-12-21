<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  resolveEffectivePlotNodeIds,
  PlotTreeRelationSchema,
  PlotTreeNodeSchema,
  PlotFusionRequests,
  PlotFusionBlockSchema,
  type PlotFusionRequest,
  type PlotTreeNode
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import type { FusionController } from "./usePlotFusionSession";
import { treeRows, sourceLabel, describeBlockChapters } from "./plotFusionTree";
import { compact } from "./plotFusionBudget";
import { t } from "./messages";
import type { PopupSelectValue } from "../../types/popupSelect";
import { uiMessage } from "../../ui-feedback";
import {
  draggingItem,
  clearPlotFusionDrag,
  isLeavingPlotFusionDropTarget
} from "./plotFusionDrag";
const { state } = defineProps<{ state: FusionController }>();
defineEmits<{ inspect: [input: PlotFusionRequest<"previewBlock">] }>();
const { locked, session, edit, move } = state;
const s = computed(() => session.value!);
const cache = computed(() => state.corpus.value!);
const budget = computed(() => state.budget.value!);
const rows = computed(() =>
  treeRows(s.value.tree).map((row) => ({
    ...row,
    block: s.value.blocks[row.node.blockId]!
  }))
);
const effective = computed(() => resolveEffectivePlotNodeIds(s.value.tree));
const anchor = computed(() =>
  rows.value.find(
    (r) => effective.value.has(r.node.nodeId) && r.node.styleAnchor
  )
);
const noStyleAnchor = "__no_style_anchor__";
const styleAnchorValue = computed(
  () => anchor.value?.node.nodeId ?? noStyleAnchor
);
const styleOptions = computed(() => [
  {
    value: noStyleAnchor,
    label: t("styleNone"),
    description: t("styleSelectionHint")
  },
  ...rows.value
    .filter((row) => effective.value.has(row.node.nodeId))
    .map((row) => ({
      value: row.node.nodeId,
      label: `${row.number}. ${row.block.title}`,
      description: t("styleOptionDescription", {
        level: row.depth + 1,
        range: describeBlockChapters(row.block).range
      })
    }))
]);
function selectStyleAnchor(value: PopupSelectValue) {
  if (locked.value) return;
  const selectedId =
    String(value) === noStyleAnchor ? undefined : String(value);
  const tree = s.value.tree.map((node) => ({
    ...node,
    styleAnchor: node.nodeId === selectedId
  }));
  if (
    tree.some(
      (node, index) => node.styleAnchor !== s.value.tree[index]?.styleAnchor
    )
  )
    state.patch({ tree });
}
const relations = computed(() =>
  PlotTreeRelationSchema.options.map((value) => ({
    value,
    label: t(value === "reference" ? "referenceOnly" : value)
  }))
);
const override = PlotTreeNodeSchema.shape.rawTextOverride;
const modes = computed(() =>
  override.options.map((value) => ({ value, label: t(value) }))
);
const dropHint = ref<{
  target: string;
  position: "before" | "child" | "after";
}>();
let hintFrame: number | undefined;
let queuedHint: typeof dropHint.value;
function sameHint(left: typeof dropHint.value, right: typeof dropHint.value) {
  return left?.target === right?.target && left?.position === right?.position;
}
function scheduleDropHint(next: typeof dropHint.value) {
  if (sameHint(dropHint.value, next) && hintFrame === undefined) return;
  queuedHint = next;
  if (hintFrame !== undefined) return;
  hintFrame = requestAnimationFrame(() => {
    dropHint.value = queuedHint;
    queuedHint = undefined;
    hintFrame = undefined;
  });
}
function clearDropHint() {
  queuedHint = undefined;
  if (hintFrame !== undefined) {
    cancelAnimationFrame(hintFrame);
    hintFrame = undefined;
  }
  if (dropHint.value) dropHint.value = undefined;
}
function start(e: DragEvent, node: PlotTreeNode) {
  draggingItem.value = {
    kind: "node",
    nodeId: node.nodeId,
    title: s.value.blocks[node.blockId]?.title ?? ""
  };
  e.dataTransfer?.setData("application/x-plot-node", node.nodeId);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
}
function dragOver(event: DragEvent, target: string) {
  const draggedNode = draggingItem.value;
  if (
    !draggedNode ||
    (draggedNode.kind === "node" && draggedNode.nodeId === target)
  )
    return;
  if (event.dataTransfer)
    event.dataTransfer.dropEffect =
      draggedNode.kind === "node" ? "move" : "copy";
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const ratio = (event.clientY - rect.top) / rect.height;
  const position = ratio < 0.25 ? "before" : ratio > 0.75 ? "after" : "child";
  scheduleDropHint({ target, position });
}
function parseBlockRequest(payload: string | undefined) {
  if (!payload) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    uiMessage.warning(t("failed"));
    return null;
  }
  const result = PlotFusionRequests.previewBlock.safeParse(parsed);
  if (!result.success) {
    uiMessage.warning(t("failed"));
    return null;
  }
  return result.data;
}
function parseResolvedBlock(payload: string | undefined) {
  if (!payload) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    uiMessage.warning(t("failed"));
    return null;
  }
  const result = PlotFusionBlockSchema.safeParse(parsed);
  if (!result.success) {
    uiMessage.warning(t("failed"));
    return null;
  }
  return result.data;
}
function drop(target: string, event: DragEvent) {
  const position =
    dropHint.value?.target === target ? dropHint.value.position : "before";
  try {
    const resolved = parseResolvedBlock(
      event.dataTransfer?.getData("application/x-plot-fusion-resolved-block")
    );
    if (resolved === null) return;
    const payload = event.dataTransfer?.getData(
      "application/x-plot-fusion-block"
    );
    const parsed = parseBlockRequest(payload);
    if (parsed === null) return;
    const dragged = draggingItem.value;
    const node =
      dragged?.kind === "node"
        ? s.value.tree.find((item) => item.nodeId === dragged.nodeId)
        : undefined;
    const blockRequest =
      parsed ?? (dragged?.kind === "picker" ? dragged.request : undefined);
    const block =
      resolved ?? (dragged?.kind === "block" ? dragged.block : undefined);
    if (block)
      state.addResolvedBlock(block, { targetNodeId: target, position });
    else if (blockRequest)
      state.add(blockRequest, { targetNodeId: target, position });
    else if (node) move(node, { target, position });
  } catch {
    uiMessage.warning(t("failed"));
  } finally {
    clearPlotFusionDrag();
    clearDropHint();
  }
}
function dropRoot(event: DragEvent) {
  try {
    const resolved = parseResolvedBlock(
      event.dataTransfer?.getData("application/x-plot-fusion-resolved-block")
    );
    if (resolved === null) return;
    const payload = event.dataTransfer?.getData(
      "application/x-plot-fusion-block"
    );
    const parsed = parseBlockRequest(payload);
    if (parsed === null) return;
    const roots = rows.value.filter((row) => row.depth === 0);
    const last = roots.at(-1)?.node;
    const dragged = draggingItem.value;
    const blockRequest =
      parsed ?? (dragged?.kind === "picker" ? dragged.request : undefined);
    const block =
      resolved ?? (dragged?.kind === "block" ? dragged.block : undefined);
    if (block) state.addResolvedBlock(block, { position: "root_end" });
    else if (blockRequest) state.add(blockRequest, { position: "root_end" });
    else {
      const node =
        dragged?.kind === "node"
          ? s.value.tree.find((item) => item.nodeId === dragged.nodeId)
          : undefined;
      if (node && last && node.nodeId !== last.nodeId)
        move(node, { target: last.nodeId, position: "after" });
      else if (node && !last) move(node, "outdent");
    }
  } catch {
    uiMessage.warning(t("failed"));
  } finally {
    clearPlotFusionDrag();
    clearDropHint();
  }
}
function showRootDropHint() {
  if (draggingItem.value)
    scheduleDropHint({ target: "root", position: "after" });
}
function onDragLeave(event: DragEvent) {
  if (
    isLeavingPlotFusionDropTarget(
      event.currentTarget as HTMLElement | null,
      event.relatedTarget as Node | null
    )
  )
    clearDropHint();
}
function onGlobalDragEnd() {
  clearPlotFusionDrag();
  clearDropHint();
}
onMounted(() => window.addEventListener("dragend", onGlobalDragEnd));
onBeforeUnmount(() => {
  window.removeEventListener("dragend", onGlobalDragEnd);
  clearPlotFusionDrag();
  clearDropHint();
});
function useSummaryForMissingChapter(item: {
  catalogBookId: string;
  editionId: string;
  chapterId: string;
}) {
  const affected = rows.value.filter(({ block, node }) => {
    if (!effective.value.has(node.nodeId)) return false;
    const ref = block.sourceRef;
    return (
      ref.kind === "reference" &&
      ref.catalogBookId === item.catalogBookId &&
      ref.editionId === item.editionId &&
      ref.ranges.some((range) => range.chapterId === item.chapterId)
    );
  });
  for (const { node } of affected)
    edit(node.nodeId, { rawTextOverride: "force_off" });
  if (affected.length) uiMessage.info(t("referenceSummaryFallback"));
}
</script>
<template>
  <section class="pf-col pf-grow" :aria-label="t('tree')">
    <div class="pf-tree-summary">
      <div class="pf-row">
        <label
          ><input
            type="checkbox"
            name="includeRawText"
            :checked="s.includeRawText"
            :disabled="locked"
            @change="state.patch({ includeRawText: !s.includeRawText })"
          />
          {{ t("raw") }}</label
        >
        <small>{{
          t("rawCount", {
            n: cache.rawCount,
            chars: cache.rawChars.toLocaleString()
          })
        }}</small>
        <small class="pf-tree-anchor" :title="anchor?.block.title">
          ★
          {{
            anchor ? `${anchor.number}. ${anchor.block.title}` : t("styleNone")
          }}
        </small>
      </div>
      <section class="pf-style-card" :aria-label="t('styleSelection')">
        <div class="pf-style-card-heading">
          <div>
            <strong>{{ t("styleSelection") }}</strong>
            <small>{{ t("styleSelectionHint") }}</small>
          </div>
          <span :class="['pf-style-state', { 'is-selected': anchor }]">
            {{ t(anchor ? "styleSelected" : "styleUnselected") }}
          </span>
        </div>
        <PopupSelect
          class="pf-style-select"
          size="small"
          :disabled="locked || !rows.length"
          :accessible-label="t('styleSelection')"
          :model-value="styleAnchorValue"
          :options="styleOptions"
          :wrap-descriptions="true"
          @update:model-value="selectStyleAnchor"
        />
        <div v-if="anchor" class="pf-style-current">
          <span class="pf-style-star" aria-hidden="true">★</span>
          <div class="pf-grow">
            <strong>{{ anchor.number }}. {{ anchor.block.title }}</strong>
            <small>
              {{ t("treeLevel", { n: anchor.depth + 1 }) }} ·
              {{ describeBlockChapters(anchor.block).range }}
            </small>
          </div>
          <button
            type="button"
            class="pf-text-button"
            :disabled="locked"
            @click="selectStyleAnchor(noStyleAnchor)"
          >
            {{ t("clearStyle") }}
          </button>
        </div>
      </section>
      <div class="pf-row" :class="{ 'pf-high': budget.high }">
        <progress
          class="pf-grow"
          :max="1"
          :value="Math.min(1, budget.ratio)"
          :aria-label="t('budget')"
        />
        <small>{{
          budget.window
            ? t("estimate", {
                total: compact(budget.total),
                window: compact(budget.window),
                ratio: Math.round(budget.ratio * 100)
              })
            : t("noWindow")
        }}</small>
        <small v-if="state.referencePrefetch.value">{{
          state.referencePrefetching.value
            ? t("referenceRefreshing")
            : t("referenceProgress", {
                ready: state.referencePrefetch.value.readyChapters,
                total: state.referencePrefetch.value.totalChapters
              })
        }}</small>
        <button
          v-if="state.referencePrefetch.value?.missingChapters.length"
          @click="state.retryReferencePrefetch"
        >
          {{ t("referenceRetry") }}
        </button>
      </div>
      <div
        v-for="item in state.referencePrefetch.value?.missingChapters ?? []"
        :key="`${item.catalogBookId}:${item.editionId}:${item.chapterId}`"
        class="pf-row pf-warning"
      >
        <small class="pf-grow"
          >{{ item.title }} · {{ t("referenceMissing") }}</small
        >
        <button
          :disabled="state.referencePrefetching.value"
          @click="state.retryReferenceChapter(item)"
        >
          {{ t("referenceRetryChapter") }}
        </button>
        <button :disabled="locked" @click="useSummaryForMissingChapter(item)">
          {{ t("referenceUseSummary") }}
        </button>
      </div>
      <button
        v-if="cache.suggestRebuild"
        class="pf-high"
        :disabled="locked"
        @click="state.toggleRebuild"
      >
        {{ t("unused", { percent: Math.round(cache.unusedRatio * 100) }) }} ·
        {{ t("rebuild") }}
      </button>
    </div>
    <div class="pf-scroll transient-scrollbar">
      <p
        v-if="!rows.length"
        class="pf-empty"
        @dragover.prevent="showRootDropHint"
        @dragleave="onDragLeave"
        @drop.prevent="dropRoot"
      >
        {{ t("emptyTree") }}
      </p>
      <article
        v-for="{
          node,
          block,
          number,
          parentNumber,
          depth,
          first,
          last
        } in rows"
        :key="node.nodeId"
        class="pf-card pf-stack"
        :class="{
          'pf-drop-child':
            dropHint?.target === node.nodeId && dropHint.position === 'child',
          'pf-drop-before':
            dropHint?.target === node.nodeId && dropHint.position === 'before',
          'pf-drop-after':
            dropHint?.target === node.nodeId && dropHint.position === 'after'
        }"
        :style="{ marginInlineStart: `${Math.min(depth, 6) * 0.9}em` }"
        @dragover.prevent="dragOver($event, node.nodeId)"
        @dragleave="onDragLeave"
        @drop.prevent="drop(node.nodeId, $event)"
      >
        <div class="pf-tree-guide" :style="{ '--pf-depth': depth }">
          <div class="pf-row">
            <span class="pf-level"
              >{{ t("treeLevel", { n: depth + 1 }) }}
              {{
                t(
                  depth === 0
                    ? "levelMain"
                    : depth === 1
                      ? "levelSub"
                      : "levelNested"
                )
              }}
              · {{ number }}</span
            >
            <small v-if="parentNumber" class="pf-parent-path">
              {{ t("embeddedIn", { parent: parentNumber }) }}
            </small>
            <span
              class="pf-handle"
              :draggable="!locked"
              :title="t('drag')"
              @dragstart="start($event, node)"
              @dragend="onGlobalDragEnd"
              >⠿</span
            >
            <label class="pf-grow"
              ><input
                type="checkbox"
                :disabled="locked"
                :checked="
                  node.enabled &&
                  (node.relation !== 'alt_branch' || effective.has(node.nodeId))
                "
                @change="
                  edit(node.nodeId, {
                    enabled: ($event.target as HTMLInputElement).checked
                  })
                "
              />
              <strong>{{ number }}. {{ block.title }}</strong></label
            >
          </div>
          <small class="pf-pill">{{
            t(cache.states.get(node.blockId)!)
          }}</small>
        </div>
        <div class="pf-block-meta">
          <span class="pf-meta-pill pf-meta-kind">
            {{ describeBlockChapters(block).type }}
          </span>
          <span>{{ describeBlockChapters(block).range }}</span>
          <span v-if="describeBlockChapters(block).chapterCount">
            {{
              t("chapterCount", {
                n: describeBlockChapters(block).chapterCount
              })
            }}
          </span>
          <span>{{ sourceLabel(block) }}</span>
        </div>
        <div
          v-if="dropHint?.target === node.nodeId"
          class="pf-drop-preview"
          aria-live="polite"
        >
          <template v-if="dropHint.position === 'child'">{{
            t("embeddedChild", {
              target: `${number}. ${block.title}`,
              level: depth + 2
            })
          }}</template>
          <template v-else-if="dropHint.position === 'before'">{{
            t("embeddedBefore", {
              target: `${number}. ${block.title}`,
              level: depth + 1
            })
          }}</template>
          <template v-else>{{
            t("embeddedAfter", {
              target: `${number}. ${block.title}`,
              level: depth + 1
            })
          }}</template>
        </div>
        <p class="pf-node-summary">
          <span class="pf-summary-label">{{ t("plot") }}：</span
          >{{ block.summary || t("noSummary") }}
        </p>
        <div class="pf-row">
          <PopupSelect
            size="small"
            :disabled="locked"
            :accessible-label="t('relation')"
            :model-value="node.relation"
            :options="relations"
            @update:model-value="
              edit(node.nodeId, {
                relation: PlotTreeRelationSchema.parse($event)
              })
            "
          />
          <PopupSelect
            size="small"
            :disabled="locked"
            :accessible-label="t('override')"
            :model-value="node.rawTextOverride"
            :options="modes"
            @update:model-value="
              edit(node.nodeId, { rawTextOverride: override.parse($event) })
            "
          />
          <button
            :disabled="locked || !effective.has(node.nodeId)"
            :aria-pressed="node.styleAnchor"
            :class="{ 'pf-anchor-toggle': true, 'is-active': node.styleAnchor }"
            @click="
              selectStyleAnchor(node.styleAnchor ? noStyleAnchor : node.nodeId)
            "
          >
            {{ node.styleAnchor ? "★" : "☆" }} {{ t("anchor") }}
          </button>
        </div>
        <details>
          <summary>
            {{ t("notes") }}{{ node.instruction ? " · ✓" : "" }}
          </summary>
          <div class="pf-row pf-note-shortcuts">
            <button
              v-for="key in [
                'noteHook',
                'noteMechanism',
                'noteFuse',
                'noteRelation'
              ]"
              :key="key"
              type="button"
              :disabled="locked"
              @click="
                edit(node.nodeId, {
                  instruction: [node.instruction, t(key)]
                    .filter(Boolean)
                    .join('；')
                })
              "
            >
              {{ t(key) }}
            </button>
          </div>
          <textarea
            rows="3"
            :aria-label="t('notes')"
            :placeholder="t('noteHint')"
            maxlength="8000"
            :disabled="locked"
            :value="node.instruction"
            @input="
              edit(node.nodeId, {
                instruction: ($event.target as HTMLTextAreaElement).value
              })
            "
          />
        </details>
        <div class="pf-row">
          <button
            :disabled="locked || first"
            :aria-label="t('up')"
            @click="move(node, 'up')"
          >
            ↑
          </button>
          <button
            :disabled="locked || last"
            :aria-label="t('down')"
            @click="move(node, 'down')"
          >
            ↓
          </button>
          <button :disabled="locked || first" @click="move(node, 'indent')">
            {{ t("indent") }}
          </button>
          <button :disabled="locked || !depth" @click="move(node, 'outdent')">
            {{ t("outdent") }}
          </button>
          <button
            @click="
              $emit('inspect', {
                sourceRef: block.sourceRef,
                title: block.title,
                summary: block.summary
              })
            "
          >
            {{ t("preview") }}
          </button>
          <button :disabled="locked" @click="move(node, 'remove')">
            {{ t("remove") }}
          </button>
        </div>
      </article>
      <button
        class="pf-root-drop"
        :class="{ 'is-drop-active': dropHint?.target === 'root' }"
        @dragover.prevent="
          draggingItem && (dropHint = { target: 'root', position: 'after' })
        "
        @dragleave="onDragLeave"
        @drop.prevent="dropRoot"
      >
        {{ t("rootDrop") }}
      </button>
    </div>
  </section>
</template>
