<script setup lang="ts">
import { computed, ref } from "vue";
import {
  resolveEffectivePlotNodeIds,
  PlotTreeRelationSchema,
  PlotTreeNodeSchema,
  type PlotFusionRequest,
  type PlotTreeNode
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import type { FusionController } from "./usePlotFusionSession";
import { treeRows, sourceLabel } from "./plotFusionTree";
import { compact } from "./plotFusionBudget";
import { t } from "./messages";
import { uiMessage } from "../../ui-feedback";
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
const dragging = ref("");
function start(e: DragEvent, node: PlotTreeNode) {
  dragging.value = node.nodeId;
  e.dataTransfer?.setData("application/x-plot-node", node.nodeId);
}
function drop(target: string) {
  const n = s.value.tree.find((n) => n.nodeId === dragging.value);
  if (n) move(n, { target });
  dragging.value = "";
}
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
    <div class="pf-bar pf-stack">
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
      </div>
      <div v-if="state.referencePrefetch.value" class="pf-row">
        <small>
          {{
            state.referencePrefetching.value
              ? t("referenceRefreshing")
              : t("referenceProgress", {
                  ready: state.referencePrefetch.value.readyChapters,
                  total: state.referencePrefetch.value.totalChapters
                })
          }}
        </small>
        <button
          v-if="state.referencePrefetch.value.missingChapters.length"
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
      <small
        >{{ t("anchor") }} ·
        {{ anchor ? sourceLabel(anchor.block) : t("combined") }}</small
      >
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
      </div>
      <small v-if="s.turns.length">{{ t("frozen") }}</small>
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
      <p v-if="!rows.length" class="pf-empty">{{ t("emptyTree") }}</p>
      <article
        v-for="{ node, block, number, depth, first, last } in rows"
        :key="node.nodeId"
        class="pf-card pf-stack"
        :style="{ marginInlineStart: `${Math.min(depth, 6) * 0.9}em` }"
        @dragover.prevent
        @drop.prevent="drop(node.nodeId)"
      >
        <div class="pf-row">
          <span
            class="pf-handle"
            :draggable="!locked"
            :title="t('drag')"
            @dragstart="start($event, node)"
            @dragend="dragging = ''"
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
          <small class="pf-pill">{{
            t(cache.states.get(node.blockId)!)
          }}</small>
        </div>
        <small>{{ sourceLabel(block) }}</small>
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
            :disabled="locked"
            :aria-pressed="node.styleAnchor"
            @click="edit(node.nodeId, { styleAnchor: !node.styleAnchor })"
          >
            {{ node.styleAnchor ? "★" : "☆" }} {{ t("anchor") }}
          </button>
        </div>
        <details>
          <summary>
            {{ t("notes") }}{{ node.instruction ? " · ✓" : "" }}
          </summary>
          <p>{{ block.summary || t("noSummary") }}</p>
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
    </div>
  </section>
</template>
