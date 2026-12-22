<script setup lang="ts">
import { computed, ref } from "vue";
import type {
  PlotFusionBlock,
  PlotFusionRequest,
  PlotFusionSliceItem
} from "@maomaoxiezuo/contracts/renderer";
import { t } from "./messages";
import { describeBlockChapters } from "./plotFusionTree";
import { report } from "./usePlotFusionRun";
import { draggingItem, clearPlotFusionDrag } from "./plotFusionDrag";
import type { PlotFusionPicker } from "./usePlotFusionPicker";

const props = defineProps<{
  picker: PlotFusionPicker;
  eventSource: boolean;
  eventQuery: string;
  locked: boolean;
  addingDisabled: boolean;
}>();
const emit = defineEmits<{
  inspect: [input: PlotFusionRequest<"previewBlock">, add?: boolean];
}>();
const { source, blocks, slices, request } = props.picker;
function chapterOrder(row: PlotFusionBlock | PlotFusionSliceItem) {
  if (!("sourceRef" in row))
    return [row.startChapterIndex, row.endChapterIndex, 1] as const;
  const ref = row.sourceRef;
  if (ref.kind === "saved" || ref.kind === "long")
    return [
      ref.startChapterIndex ?? 0,
      ref.endChapterIndex ?? ref.startChapterIndex ?? 0,
      0
    ] as const;
  if (ref.kind === "decomposition")
    return [ref.startOrder, ref.endOrder, 0] as const;
  const first = Number(ref.chapterLabel.match(/第(\d+)/u)?.[1] ?? 999999);
  return [first, first, 0] as const;
}
const rows = computed(() => {
  const all = [...blocks.value, ...slices.value];
  // Official cards are already returned in canonical event order (first
  // occurrence, then event range). Do not reframe them as chapter slices in
  // the UI; chapters are evidence attached to an event card.
  if (props.eventSource) return all;
  return all.sort((a, b) => {
    const left = chapterOrder(a);
    const right = chapterOrder(b);
    return (
      left[0] - right[0] ||
      left[1] - right[1] ||
      left[2] - right[2] ||
      a.title.localeCompare(b.title, "zh-CN")
    );
  });
});
const visibleRows = computed(() => {
  if (!props.eventSource || !props.eventQuery.trim()) return rows.value;
  const needle = props.eventQuery.trim().toLocaleLowerCase("zh-CN");
  return rows.value.filter((row) => {
    const label = "sourceRef" in row ? row.sourceRef.chapterLabel : "";
    const meta = "sourceRef" in row ? row.meta : undefined;
    return [
      row.title,
      row.summary,
      label,
      meta?.conflict,
      ...(meta?.characters ?? []),
      ...(meta?.tags ?? [])
    ]
      .join("\n")
      .toLocaleLowerCase("zh-CN")
      .includes(needle);
  });
});
const limit = ref(40);
function startBlockDrag(
  event: DragEvent,
  row: PlotFusionBlock | PlotFusionSliceItem
) {
  if (props.addingDisabled) {
    event.preventDefault();
    return;
  }
  try {
    const input: PlotFusionRequest<"previewBlock"> =
      "sourceRef" in row
        ? { sourceRef: row.sourceRef, title: row.title, summary: row.summary }
        : request(row);
    if ("blockId" in row) {
      draggingItem.value = { kind: "block", block: row };
      event.dataTransfer?.setData(
        "application/x-plot-fusion-resolved-block",
        JSON.stringify(row)
      );
    } else {
      draggingItem.value = { kind: "picker", title: row.title, request: input };
      event.dataTransfer?.setData(
        "application/x-plot-fusion-block",
        JSON.stringify(input)
      );
    }
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
  } catch (error) {
    event.preventDefault();
    report(error);
  }
}
function addOrInspect(
  row: PlotFusionBlock | PlotFusionSliceItem,
  add: boolean
) {
  try {
    const input: PlotFusionRequest<"previewBlock"> =
      "sourceRef" in row
        ? { sourceRef: row.sourceRef, title: row.title, summary: row.summary }
        : request(row);
    emit("inspect", input, add);
  } catch (error) {
    report(error);
  }
}
</script>

<template>
  <small v-if="eventSource && source && blocks.length && !visibleRows.length">
    {{ t("noEventMatches") }}
  </small>
  <article
    v-for="row in visibleRows.slice(0, limit)"
    :key="
      'blockId' in row
        ? row.blockId
        : `${row.title}:${row.startChapterIndex}:${row.endChapterIndex}`
    "
    class="pf-card pf-stack pf-picker-block"
    :draggable="!locked"
    @dragstart="startBlockDrag($event, row)"
    @dragend="clearPlotFusionDrag"
  >
    <strong>{{ row.title }}</strong>
    <div class="pf-block-meta">
      <span class="pf-meta-pill pf-meta-kind">{{
        describeBlockChapters(row).type
      }}</span>
      <span>{{ describeBlockChapters(row).range }}</span>
      <span v-if="eventSource" class="pf-meta-pill">
        {{ t("eventTextAttached") }}
      </span>
      <span v-if="describeBlockChapters(row).chapterCount">
        {{
          t("chapterCount", {
            n: describeBlockChapters(row).chapterCount
          })
        }}
      </span>
      <span v-if="row.charCount">
        {{ t("chars", { n: row.charCount.toLocaleString() }) }}
      </span>
    </div>
    <p class="pf-block-summary">
      <span class="pf-summary-label">{{ t("plot") }}：</span
      >{{ row.summary || t("noSummary") }}
    </p>
    <div v-if="'sourceRef' in row && row.meta" class="pf-block-meta">
      <span v-if="row.meta.conflict">{{ row.meta.conflict }}</span>
      <span
        v-for="(chip, index) in [...row.meta.characters, ...row.meta.tags]"
        :key="index"
        class="pf-meta-pill"
        >{{ chip }}</span
      >
    </div>
    <div class="pf-row">
      <button
        v-for="add in [false, true]"
        :key="String(add)"
        :disabled="add && addingDisabled"
        :class="{ 'pf-solid': add }"
        @click="addOrInspect(row, add)"
      >
        {{ t(add ? "add" : "preview") }}
      </button>
    </div>
  </article>
  <button v-if="visibleRows.length > limit" @click="limit += 40">
    {{ t("more") }}
  </button>
</template>
