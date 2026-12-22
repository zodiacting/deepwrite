<script setup lang="ts">
import { computed } from "vue";
import type { PlotFusionRequest } from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { t } from "./messages";
import { report } from "./usePlotFusionRun";
import { draggingItem, clearPlotFusionDrag } from "./plotFusionDrag";
import type { PlotFusionPicker } from "./usePlotFusionPicker";

const props = defineProps<{
  picker: PlotFusionPicker;
  locked: boolean;
  addingDisabled: boolean;
}>();
const emit = defineEmits<{
  inspect: [input: PlotFusionRequest<"previewBlock">, add?: boolean];
}>();
const {
  kind,
  source,
  chapters,
  start,
  end,
  title,
  summary,
  label,
  text,
  checking,
  sliceTruncated,
  sliceRawText,
  slices,
  slice,
  request
} = props.picker;
const options = computed(() =>
  chapters.value.map((chapter) => ({
    value: chapter.index,
    label: `${chapter.index + 1}. ${chapter.title}`
  }))
);
const range = computed(() =>
  t("range", { first: start.value + 1, last: end.value + 1 })
);
const rangeOptions = computed(
  () => kind.value !== "story_block_pack" && chapters.value.length > 0
);
const canReslice = computed(
  () => !!(slices.value.length || sliceRawText.value || sliceTruncated.value)
);
function startRangeDrag(event: DragEvent) {
  if (props.addingDisabled) {
    event.preventDefault();
    return;
  }
  try {
    const input = request();
    draggingItem.value = {
      kind: "picker",
      title: input.title ?? range.value,
      request: input
    };
    event.dataTransfer?.setData(
      "application/x-plot-fusion-block",
      JSON.stringify(input)
    );
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
  } catch (error) {
    event.preventDefault();
    report(error);
  }
}
function inspect(add: boolean) {
  try {
    emit("inspect", request(), add);
  } catch (error) {
    report(error);
  }
}
</script>

<template>
  <div v-if="rangeOptions" class="pf-row">
    <PopupSelect
      class="pf-grow"
      :disabled="checking"
      :accessible-label="t('start')"
      :model-value="start"
      :options="options"
      @update:model-value="
        start = Number($event);
        end = Math.max(end, start);
      "
    />
    –
    <PopupSelect
      class="pf-grow"
      :disabled="checking"
      :accessible-label="t('end')"
      :model-value="end"
      :options="options.slice(start)"
      @update:model-value="end = Number($event)"
    />
  </div>
  <small
    v-if="kind === 'reference' && chapters.length"
    class="pf-reference-status"
  >
    {{ t("chapterFallbackHint") }}
  </small>
  <div
    v-if="kind === 'paste' || (rangeOptions && kind !== 'reference')"
    class="pf-card pf-stack"
  >
    <input
      v-model="title"
      maxlength="1024"
      :aria-label="t('blockTitle')"
      :placeholder="kind === 'paste' ? t('blockTitle') : range"
    />
    <template v-if="kind === 'paste'">
      <input
        v-model="label"
        maxlength="1024"
        :placeholder="t('chapterLabel')"
        :aria-label="t('chapterLabel')"
      />
      <textarea
        v-model="text"
        rows="6"
        maxlength="2000000"
        :placeholder="t('body')"
        :aria-label="t('body')"
      />
    </template>
    <textarea
      v-model="summary"
      maxlength="32000"
      rows="3"
      :aria-label="t('summary')"
      :placeholder="t('summaryHint')"
    />
    <div class="pf-row">
      <button @click="inspect(false)">{{ t("preview") }}</button>
      <button
        class="pf-solid"
        :disabled="addingDisabled"
        @click="inspect(true)"
      >
        {{ t("add") }}
      </button>
    </div>
  </div>
  <small v-if="sliceTruncated">{{ t("truncatedSlice") }}</small>
  <small v-if="sliceRawText" class="pf-card pf-prose">{{ sliceRawText }}</small>
  <template v-if="kind === 'saved' && chapters.length">
    <button
      class="pf-pill"
      :disabled="locked || checking"
      @click="slice(canReslice)"
    >
      {{ t(checking ? "slicing" : canReslice ? "reslice" : "slice") }}
    </button>
    <small>{{ t("sliceHint", { range }) }}</small>
  </template>
  <slot />
  <article
    v-if="kind === 'reference' && source && chapters.length"
    class="pf-card pf-stack pf-picker-block pf-range-fallback"
    :draggable="!addingDisabled"
    @dragstart="startRangeDrag"
    @dragend="clearPlotFusionDrag"
  >
    <strong>{{ t("chapterFallback") }} · {{ range }}</strong>
    <div class="pf-block-meta">
      <span class="pf-meta-pill pf-meta-kind">{{
        t("blockTypeSourceRange")
      }}</span>
      <span>{{ range }}</span>
      <span class="pf-meta-pill">{{ t("chapterFallbackText") }}</span>
      <span>{{ t("chapterCount", { n: end - start + 1 }) }}</span>
    </div>
    <p class="pf-block-summary">{{ t("chapterFallbackHint") }}</p>
    <div class="pf-row">
      <button @click="inspect(false)">{{ t("preview") }}</button>
      <button
        class="pf-solid"
        :aria-label="t('chapterFallback')"
        :disabled="addingDisabled"
        @click="inspect(true)"
      >
        {{ t("add") }}
      </button>
    </div>
  </article>
</template>
