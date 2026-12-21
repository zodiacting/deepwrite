<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type {
  MaomaoxiezuoApi,
  PlotFusionBlock,
  PlotFusionRequest,
  PlotFusionSliceItem
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { t } from "./messages";
import { describeBlockChapters } from "./plotFusionTree";
import { kinds, usePlotFusionPicker } from "./usePlotFusionPicker";
import type { FusionController } from "./usePlotFusionSession";
import { report } from "./usePlotFusionRun";
import { draggingItem, clearPlotFusionDrag } from "./plotFusionDrag";
const { api, state } = defineProps<{
  api: MaomaoxiezuoApi;
  state: FusionController;
}>();
onBeforeUnmount(() => clearPlotFusionDrag());
const emit = defineEmits<{
  inspect: [input: PlotFusionRequest<"previewBlock">, add?: boolean];
}>();
const {
  kind,
  query,
  filtered,
  source,
  blocks,
  slices,
  chapters,
  options,
  range,
  start,
  end,
  title,
  summary,
  label,
  text,
  loading,
  checking,
  importing,
  referenceStatus,
  sliceTruncated,
  sliceRawText,
  refresh,
  refreshReferenceCatalog,
  select,
  importBook,
  slice,
  request
} = usePlotFusionPicker(api, state);
const { locked } = state;
const addingDisabled = computed(() => locked.value || !!state.adding.value);
const choices = computed(() =>
  kinds.map((value) => ({ value, label: t(value) }))
);
const featuredKinds = ["shelf", "reference"] as const;
const canReslice = computed(
  () => !!(slices.value.length || sliceRawText.value || sliceTruncated.value)
);
const eventQuery = ref("");
watch(source, () => {
  eventQuery.value = "";
});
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
  if (kind.value === "reference") return all;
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
  if (kind.value !== "reference" || !eventQuery.value.trim()) return rows.value;
  const needle = eventQuery.value.trim().toLocaleLowerCase("zh-CN");
  return rows.value.filter((row) => {
    const label = "sourceRef" in row ? row.sourceRef.chapterLabel : "";
    return [row.title, row.summary, label]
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
  if (locked.value) {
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
function inspect(add: boolean, item?: PlotFusionSliceItem) {
  try {
    emit("inspect", request(item), add);
  } catch (error) {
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
  <section class="pf-scroll transient-scrollbar" :aria-label="t('picker')">
    <div class="pf-stack">
      <div class="pf-pane-heading">
        <div>
          <strong>{{
            t(kind === "reference" ? "eventPicker" : "picker")
          }}</strong>
          <small>{{
            t(kind === "reference" ? "eventPickerHint" : "pickerHint")
          }}</small>
        </div>
        <span class="pf-drag-hint">↗ {{ t("dragToTree") }}</span>
      </div>
      <div class="pf-row">
        <PopupSelect
          v-model="kind"
          class="pf-grow"
          :accessible-label="t('source')"
          :options="choices"
          :disabled="importing || checking"
        />
        <button
          v-if="kind !== 'paste'"
          :disabled="importing || checking"
          @click="
            kind === 'reference' ? refreshReferenceCatalog(true) : refresh()
          "
        >
          {{ t("refresh") }}
        </button>
      </div>
      <div
        class="pf-row pf-source-shortcuts"
        role="group"
        :aria-label="t('featuredSources')"
      >
        <button
          v-for="featuredKind in featuredKinds"
          :key="featuredKind"
          type="button"
          :aria-pressed="kind === featuredKind"
          :disabled="importing || checking"
          @click="kind = featuredKind"
        >
          {{ t(featuredKind) }}
        </button>
      </div>
      <small v-if="kind === 'reference'" class="pf-reference-status">
        {{ t("referenceAccount") }}
      </small>
      <small
        v-if="kind === 'reference' && referenceStatus"
        class="pf-reference-status"
        :class="{ 'is-error': !referenceStatus.ready }"
      >
        {{
          referenceStatus.ready
            ? t("referenceReady", {
                n: referenceStatus.catalog?.books.length ?? 0
              })
            : referenceStatus.message || t("referenceUnavailable")
        }}
      </small>
      <small v-if="kind === 'reference' && checking">{{
        t("referenceRefreshing")
      }}</small>
      <div v-if="kind === 'saved'" class="pf-row">
        <button :disabled="importing || checking" @click="importBook(false)">
          {{ t("txt") }}
        </button>
        <button :disabled="importing || checking" @click="importBook(true)">
          {{ t("directory") }}
        </button>
      </div>
      <template v-if="kind !== 'paste'">
        <input
          v-model="query"
          type="search"
          :placeholder="t('filter')"
          :aria-label="t('filter')"
        />
        <div class="pf-books transient-scrollbar">
          <button
            v-for="book in filtered"
            :key="book.id"
            :aria-pressed="source?.id === book.id"
            :disabled="checking || importing"
            @click="select(book)"
          >
            {{ book.title }}
            <small v-if="book.chapterCount">{{
              t("chapters", { n: book.chapterCount })
            }}</small>
          </button>
          <small
            v-if="
              kind === 'reference' && referenceStatus?.ready && !filtered.length
            "
          >
            {{
              referenceStatus.catalog?.books.length
                ? t("referenceNoMatches")
                : t("referenceCatalogEmpty")
            }}
          </small>
          <small v-else-if="kind !== 'reference' && !filtered.length">{{
            t("emptyBooks")
          }}</small>
        </div>
        <div v-if="source" class="pf-source-heading">
          <h3>{{ source.title }}</h3>
          <small v-if="blocks.length">
            {{
              t(kind === "reference" ? "orderedByEvent" : "orderedByChapter")
            }}
          </small>
        </div>
        <input
          v-if="kind === 'reference' && source && blocks.length"
          v-model="eventQuery"
          type="search"
          :placeholder="t('filterEvents')"
          :aria-label="t('filterEvents')"
        />
        <small v-if="loading">{{ t("loading") }}</small>
        <small v-else-if="source && !chapters.length && !blocks.length">{{
          t("noChapters")
        }}</small>
      </template>
      <div v-if="chapters.length && kind !== 'reference'" class="pf-row">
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
      <div
        v-if="kind === 'paste' || (chapters.length && kind !== 'reference')"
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
      <small v-if="sliceRawText" class="pf-card pf-prose">{{
        sliceRawText
      }}</small>
      <small
        v-if="
          kind === 'reference' && source && blocks.length && !visibleRows.length
        "
      >
        {{ t("noEventMatches") }}
      </small>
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
          <span v-if="kind === 'reference'" class="pf-meta-pill">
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
    </div>
  </section>
</template>
