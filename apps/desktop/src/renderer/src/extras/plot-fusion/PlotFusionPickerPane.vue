<script setup lang="ts">
import { computed, ref } from "vue";
import type {
  MaomaoxiezuoApi,
  PlotFusionRequest,
  PlotFusionSliceItem
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { t } from "./messages";
import { kinds, usePlotFusionPicker } from "./usePlotFusionPicker";
import type { FusionController } from "./usePlotFusionSession";
import { report } from "./usePlotFusionRun";
const { api, state } = defineProps<{
  api: MaomaoxiezuoApi;
  state: FusionController;
}>();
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
const canReslice = computed(
  () => !!(slices.value.length || sliceRawText.value || sliceTruncated.value)
);
const rows = computed(() => [...blocks.value, ...slices.value]);
const limit = ref(40);
function inspect(add: boolean, item?: PlotFusionSliceItem) {
  try {
    emit("inspect", request(item), add);
  } catch (error) {
    report(error);
  }
}
</script>
<template>
  <section class="pf-scroll transient-scrollbar" :aria-label="t('picker')">
    <div class="pf-stack">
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
      <small v-if="kind === 'reference'">
        {{
          referenceStatus?.ready
            ? t("referenceReady", {
                n: referenceStatus.catalog?.books.length ?? 0
              })
            : t("referenceUnavailable")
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
          <small v-if="!filtered.length">{{ t("emptyBooks") }}</small>
        </div>
        <h3 v-if="source">{{ source.title }}</h3>
        <small v-if="loading">{{ t("loading") }}</small>
        <small v-else-if="source && !chapters.length && !blocks.length">{{
          t("noChapters")
        }}</small>
      </template>
      <div v-if="chapters.length" class="pf-row">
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
      <div v-if="kind === 'paste' || chapters.length" class="pf-card pf-stack">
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
        v-for="(row, i) in rows.slice(0, limit)"
        :key="i"
        class="pf-card pf-stack"
      >
        <strong>{{ row.title }}</strong>
        <small
          >{{
            "sourceRef" in row ? row.sourceRef.chapterLabel : row.chapterLabel
          }}
          <template v-if="row.charCount"
            >· {{ t("chars", { n: row.charCount.toLocaleString() }) }}</template
          ></small
        >
        <p>{{ row.summary }}</p>
        <div class="pf-row">
          <button
            v-for="add in [false, true]"
            :key="String(add)"
            :disabled="add && addingDisabled"
            :class="{ 'pf-solid': add }"
            @click="
              'sourceRef' in row
                ? $emit(
                    'inspect',
                    {
                      sourceRef: row.sourceRef,
                      title: row.title,
                      summary: row.summary
                    },
                    add
                  )
                : inspect(add, row)
            "
          >
            {{ t(add ? "add" : "preview") }}
          </button>
        </div>
      </article>
      <button v-if="rows.length > limit" @click="limit += 40">
        {{ t("more") }}
      </button>
    </div>
  </section>
</template>
