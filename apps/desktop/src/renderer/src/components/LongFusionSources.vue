<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { createScopedTranslator } from "../i18n";
import { useLongWorkspaceStore } from "../stores/longWorkspaceStore";
import {
  fusionBookLimit,
  fusionCardLimit,
  type FusionSource
} from "../utils/longFusionTrial";
import { orderedGuideCards } from "../utils/longWritingGuide";
import LongFusionCardFinder from "./LongFusionCardFinder.vue";
import LongFusionSourceRow from "./LongFusionSourceRow.vue";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{
  bookId: string;
  brief: string;
  disabled: boolean;
}>();
const sources = defineModel<FusionSource[]>({ required: true });
const workspace = useLongWorkspaceStore();
const query = ref("");
const showFinder = ref(false);
const pageSize = 50;
const books = computed(
  () =>
    new Map(
      workspace.longBooks
        .filter(
          (book) =>
            book.id !== props.bookId && book.navigation.bookId === book.id
        )
        .map((book) => [book.id, book])
    )
);
const selected = computed(() => sources.value.map((s) => s.bookId));
const options = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  const result = [];
  for (const book of books.value.values()) {
    if (keyword && !book.title.toLowerCase().includes(keyword)) continue;
    result.push({
      value: book.id,
      label: book.title,
      description: t("fusionBookInfo", {
        genre: book.genre,
        count: book.navigation.chapterCards.length
      }),
      disabled:
        selected.value.length >= fusionBookLimit &&
        !selected.value.includes(book.id)
    });
    if (result.length === pageSize) break;
  }
  return result;
});
function choose(ids: (string | number)[]) {
  if (props.disabled || ids.length > fusionBookLimit) return;
  const chosen: FusionSource[] = [];
  for (const id of new Set(ids.map(String))) {
    const previous = sources.value.find((s) => s.bookId === id);
    const book = books.value.get(id);
    if (previous) chosen.push(previous);
    else if (book)
      chosen.push({
        bookId: id,
        title: book.title,
        updatedAt: book.updatedAt,
        focus: "",
        locked: false
      });
  }
  sources.value = chosen;
}
// A removed or changed reference must not silently become part of a new trial.
watch(
  books,
  (catalog) => {
    for (const source of sources.value) {
      const book = catalog.get(source.bookId);
      if (
        !book ||
        book.updatedAt !== source.updatedAt ||
        book.title !== source.title
      ) {
        source.stale = true;
        delete source.card;
      }
    }
  },
  { immediate: true, flush: "sync" }
);
const chapters = computed(() =>
  selected.value.map((id) => {
    const nav = books.value.get(id)?.navigation;
    return nav ? orderedGuideCards(nav.volumes, nav.chapterCards) : [];
  })
);
const canFind = computed(() =>
  sources.value.some((s, i) => !s.stale && chapters.value[i]?.length)
);
const openings = computed(() =>
  sources.value.flatMap((source, i) => {
    const first = chapters.value[i]?.[0];
    return first && !source.stale && !source.card && !source.focus.trim()
      ? [{ source, first }]
      : [];
  })
);
function previewOpenings() {
  if (props.disabled) return;
  for (const { source, first } of openings.value) {
    source.card = { status: "reading", id: first.id, title: first.title };
  }
}
</script>

<template>
  <section
    v-if="books.size || sources.length"
    class="fusion-sources"
    :aria-label="t('fusionBooks')"
  >
    <input
      v-if="books.size > pageSize"
      v-model="query"
      :disabled="disabled"
      type="search"
      :placeholder="t('fusionFindBook', { count: pageSize })"
      :aria-label="t('fusionFindBook', { count: pageSize })"
    />
    <PopupSelect
      model-value=""
      multiple
      :selected-values="selected"
      :options="options"
      :accessible-label="t('fusionBooks')"
      :disabled="disabled || !options.length"
      :placeholder="
        options.length
          ? t('fusionAddBooks', { limit: fusionBookLimit })
          : t('fusionNoMatch')
      "
      :selected-summary="
        options.length
          ? t('fusionSelected', {
              count: sources.length,
              limit: fusionBookLimit
            })
          : t('fusionNoMatch')
      "
      @update:selected-values="choose"
    />
    <template v-if="sources.length">
      <p>{{ t("fusionSendHint", { limit: fusionCardLimit }) }}</p>
      <div v-if="canFind" class="choices">
        <button
          v-if="openings.length"
          class="preview-openings"
          type="button"
          :disabled="disabled"
          @click="previewOpenings"
        >
          {{ t("fusionOpenings", { count: openings.length }) }}
        </button>
        <button
          type="button"
          class="toggle-finder"
          :aria-expanded="showFinder"
          :disabled="disabled"
          @click="showFinder = !showFinder"
        >
          {{ t("fusionFindByIntent") }}
        </button>
      </div>
      <LongFusionCardFinder
        v-if="canFind && showFinder"
        :sources="sources"
        :chapters="chapters"
        :brief="brief"
        :disabled="disabled"
      />
      <LongFusionSourceRow
        v-for="(source, i) in sources"
        :key="source.bookId"
        :source="source"
        :position="i + 1"
        :chapters="chapters[i] ?? []"
        :disabled="disabled"
        @remove="choose(selected.filter((id) => id !== source.bookId))"
      />
    </template>
  </section>
</template>

<style scoped>
.fusion-sources {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  margin-block: 12px;
}
.fusion-sources p {
  margin: 0;
  font-size: 0.82rem;
  color: var(--text-secondary);
}
input {
  min-width: 0;
  padding: 6px 9px;
  color: inherit;
  font: inherit;
  background: var(--surface-main);
  border: 1px solid var(--theme-line);
  border-radius: 6px;
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.choices button {
  justify-self: start;
  font: inherit;
  cursor: pointer;
  color: var(--text-primary);
  background: var(--accent-soft);
  padding: 5px 10px;
  border: 0;
  border-radius: 6px;
}
.choices button:hover:not(:disabled) {
  background: var(--surface-hover);
}
</style>
