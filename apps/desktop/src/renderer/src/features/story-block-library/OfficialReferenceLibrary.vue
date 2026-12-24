<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import type {
  BookPlotFusionApi,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import PlotFusionSourcePreview from "../book-plot-fusion/PlotFusionSourcePreview.vue";

type Source = {
  kind: "reference";
  id: string;
  title: string;
  chapterCount?: number;
  catalogBookId: string;
  editionId: string;
};
const emit = defineEmits<{
  fuse: [block: PlotFusionBlock];
  adaptScript: [block: PlotFusionBlock];
}>();
const props = defineProps<{
  api?: BookPlotFusionApi | undefined;
}>();
const t = createScopedTranslator("extras.storyBlockLibrary");
const sources = shallowRef<Source[]>([]);
const selectedSource = shallowRef<Source>();
const blocks = shallowRef<PlotFusionBlock[]>([]);
const bookQuery = ref("");
const blockQuery = ref("");
const status = ref("");
const booksLoading = ref(false);
const blocksLoading = ref(false);
const page = ref(0);
const pageSize = 80;
const preview = shallowRef<{ block: PlotFusionBlock; text: string }>();
let active = true;
let sourceRequest = 0;
let blockRequest = 0;
let previewRequest = 0;
onBeforeUnmount(() => {
  active = false;
});
const visibleSources = computed(() => {
  const query = bookQuery.value.trim().toLocaleLowerCase();
  if (!query) return sources.value;
  return sources.value.filter((source) =>
    source.title.toLocaleLowerCase().includes(query)
  );
});
const filteredBlocks = computed(() => {
  const query = blockQuery.value.trim().toLocaleLowerCase();
  if (!query) return blocks.value;
  return blocks.value.filter((block) =>
    [block.title, block.summary, block.sourceRef.chapterLabel].some((value) =>
      value.toLocaleLowerCase().includes(query)
    )
  );
});
const pageCount = computed(() =>
  Math.max(1, Math.ceil(filteredBlocks.value.length / pageSize))
);
const pageBlocks = computed(() =>
  filteredBlocks.value.slice(page.value * pageSize, (page.value + 1) * pageSize)
);
const pageStart = computed(() =>
  filteredBlocks.value.length ? page.value * pageSize + 1 : 0
);
const pageEnd = computed(() =>
  Math.min(filteredBlocks.value.length, (page.value + 1) * pageSize)
);
async function choose(source: Source) {
  const api = props.api;
  if (!api) return;
  const ticket = ++blockRequest;
  selectedSource.value = source;
  blocks.value = [];
  blockQuery.value = "";
  page.value = 0;
  previewRequest += 1;
  preview.value = undefined;
  blocksLoading.value = true;
  try {
    const result = await api.listChapters({
      kind: "reference",
      catalogBookId: source.catalogBookId,
      editionId: source.editionId
    });
    if (active && ticket === blockRequest) blocks.value = result.blocks ?? [];
  } catch (error) {
    if (active && ticket === blockRequest)
      uiMessage.error(
        error instanceof Error ? error.message : t("referenceLoadFailed")
      );
  } finally {
    if (active && ticket === blockRequest) blocksLoading.value = false;
  }
}
async function load(force = false) {
  const api = props.api;
  if (!api) {
    status.value = t("officialUnavailable");
    return;
  }
  const ticket = ++sourceRequest;
  blockRequest += 1;
  previewRequest += 1;
  booksLoading.value = true;
  status.value = "";
  sources.value = [];
  selectedSource.value = undefined;
  blocks.value = [];
  preview.value = undefined;
  try {
    const catalog = await api.refreshReferenceCatalog({ force });
    if (!active || ticket !== sourceRequest) return;
    if (!catalog.ready) {
      status.value = catalog.message || t("officialUnavailable");
      return;
    }
    const rows = (await api.listSources()).filter(
      (source): source is Source =>
        source.kind === "reference" &&
        typeof source.catalogBookId === "string" &&
        typeof source.editionId === "string"
    );
    if (!active || ticket !== sourceRequest) return;
    sources.value = rows;
    if (!rows.length) {
      status.value = t("officialNoBooks");
      return;
    }
    await choose(rows[0]!);
  } catch (error) {
    if (!active || ticket !== sourceRequest) return;
    status.value =
      error instanceof Error ? error.message : t("referenceLoadFailed");
  } finally {
    if (active && ticket === sourceRequest) booksLoading.value = false;
  }
}
async function openPreview(block: PlotFusionBlock) {
  const api = props.api;
  if (!api) return;
  const ticket = ++previewRequest;
  preview.value = { block, text: "" };
  try {
    const result = await api.previewBlock({
      sourceRef: block.sourceRef,
      title: block.title,
      summary: block.summary
    });
    if (active && ticket === previewRequest)
      preview.value = { block, text: result.text };
  } catch (error) {
    if (active && ticket === previewRequest) {
      preview.value = undefined;
      uiMessage.error(
        error instanceof Error ? error.message : t("referenceReadFailed")
      );
    }
  }
}
function closePreview() {
  previewRequest += 1;
  preview.value = undefined;
}
function previousPage() {
  page.value = Math.max(0, page.value - 1);
}
function nextPage() {
  page.value = Math.min(pageCount.value - 1, page.value + 1);
}
onMounted(() => void load());
</script>

<template>
  <div class="sb-official-library">
    <aside class="sb-column sb-official-books" :aria-label="t('officialBooks')">
      <div class="sb-heading">
        <h2>{{ t("officialBooks") }}</h2>
        <button :disabled="booksLoading" @click="load(true)">
          {{ t("refresh") }}
        </button>
      </div>
      <input
        v-model="bookQuery"
        type="search"
        :aria-label="t('searchOfficialBooks')"
        :placeholder="t('searchOfficialBooks')"
      />
      <p v-if="booksLoading" class="sb-muted">{{ t("loading") }}</p>
      <p class="sb-muted">{{ t("officialReadOnlyHelp") }}</p>
      <p v-if="!booksLoading && status" class="sb-muted">{{ status }}</p>
      <button
        v-for="source in visibleSources"
        :key="`${source.catalogBookId}:${source.editionId}`"
        class="sb-official-book"
        :aria-pressed="selectedSource?.id === source.id"
        :disabled="booksLoading"
        @click="choose(source)"
      >
        <strong>{{ source.title }}</strong>
        <small
          >{{ t("officialReadOnly") }} ·
          {{
            t("officialBookMeta", { count: source.chapterCount ?? 0 })
          }}</small
        >
      </button>
      <p
        v-if="!booksLoading && sources.length && !visibleSources.length"
        class="sb-muted"
      >
        {{ t("noMatches") }}
      </p>
    </aside>

    <section
      class="sb-column sb-official-blocks"
      :aria-label="t('officialBlocks')"
    >
      <div class="sb-heading">
        <h2>{{ selectedSource?.title || t("officialBlocks") }}</h2>
        <small v-if="selectedSource">{{
          t("officialBlockCount", { count: blocks.length })
        }}</small>
      </div>
      <input
        v-if="selectedSource"
        v-model="blockQuery"
        type="search"
        :aria-label="t('searchOfficialBlocks')"
        :placeholder="t('searchOfficialBlocks')"
        @input="page = 0"
      />
      <p v-if="blocksLoading" class="sb-muted">{{ t("loading") }}</p>
      <p v-else-if="selectedSource && !blocks.length" class="sb-muted">
        {{ t("officialNoBlocks") }}
      </p>
      <template v-else-if="selectedSource">
        <article
          v-for="block in pageBlocks"
          :key="block.blockId"
          class="sb-official-block"
        >
          <header>
            <strong>{{ block.title }}</strong>
            <small>{{
              t("officialChars", { count: block.charCount.toLocaleString() })
            }}</small>
          </header>
          <p>{{ block.summary || t("noSummary") }}</p>
          <footer>
            <small>{{ block.sourceRef.chapterLabel }}</small>
            <button type="button" @click="openPreview(block)">
              {{ t("preview") }}
            </button>
            <button type="button" @click="emit('fuse', block)">
              {{ t("takeForFusion") }}
            </button>
            <button type="button" @click="emit('adaptScript', block)">
              {{ t("takeForScript") }}
            </button>
          </footer>
        </article>
        <p v-if="!pageBlocks.length" class="sb-muted">{{ t("noMatches") }}</p>
        <div
          v-if="filteredBlocks.length > pageSize"
          class="sb-official-pagination"
        >
          <button :disabled="page === 0" @click="previousPage">
            {{ t("previousPage") }}
          </button>
          <small
            >{{ pageStart }}–{{ pageEnd }} / {{ filteredBlocks.length }}</small
          >
          <button :disabled="page + 1 >= pageCount" @click="nextPage">
            {{ t("nextPage") }}
          </button>
        </div>
      </template>
      <p v-else class="sb-muted">{{ t("chooseOfficialBook") }}</p>
    </section>
    <PlotFusionSourcePreview
      v-if="preview"
      :block="preview.block"
      :text="preview.text"
      :loading="!preview.text"
      @close="closePreview"
    />
  </div>
</template>
