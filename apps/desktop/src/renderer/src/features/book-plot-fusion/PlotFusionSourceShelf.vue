<script setup lang="ts">
import { ref } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import PlotFusionSourcePreview from "./PlotFusionSourcePreview.vue";
import PlotFusionPasteForm from "./PlotFusionPasteForm.vue";
import { startFusionDrag, clearFusionDrag } from "./plotFusionDrag";
import {
  usePlotFusionSourceShelf,
  type ShelfProps
} from "./usePlotFusionSourceShelf";
import "./book-plot-fusion-source-shelf.css";
const props = defineProps<ShelfProps>();
const emit = defineEmits<{ expand: []; locate: [blockId: string] }>();
const pasteOpen = ref(false);
const {
  t,
  kinds,
  filteredSources,
  sourceKindLabel,
  rangeSupported,
  visibleBlocks,
  query,
  filter,
  existingIds,
  sources,
  selectedSource,
  catalog,
  directBlocks,
  search,
  kind,
  busy,
  open,
  closeButton,
  chapterIds,
  selected,
  batch,
  preview,
  reading,
  closePreview,
  loadSources,
  choose,
  previewBlock,
  readChapters
} = usePlotFusionSourceShelf(props);
const filters = ["all", "unused", "used"] as const;
function toggleBooks() {
  open.value = !open.value;
  if (open.value && !sources.value.length) void loadSources();
}
defineExpose({
  showSources: () => {
    if (!open.value) toggleBooks();
  }
});
</script>
<template>
  <aside
    class="fusion-shelf"
    :class="{ 'is-collapsed': collapsed }"
    :aria-label="t('blocks')"
  >
    <button
      v-if="collapsed"
      class="fusion-ear"
      type="button"
      :aria-label="t('expandShelf')"
      @click="emit('expand')"
    >
      <span>{{ t("blocks") }}</span
      ><small>{{ directBlocks.length }}</small>
    </button>
    <div v-show="!collapsed" class="fusion-shelf-panel">
      <header class="fusion-shelf-tools">
        <button
          type="button"
          class="fusion-book-pill"
          :aria-expanded="open"
          aria-haspopup="dialog"
          @click="toggleBooks"
        >
          <strong>{{ selectedSource?.title || t("chooseSource") }}</strong
          ><small v-if="directBlocks.length"
            >· {{ t("blockCount", { count: directBlocks.length }) }}</small
          >
          ▾
        </button>
        <button
          type="button"
          :aria-label="t('pastedTitle')"
          :title="t('pastedTitle')"
          :aria-expanded="pasteOpen"
          @click="pasteOpen = !pasteOpen"
        >
          ＋
        </button>
      </header>
      <section
        v-if="open"
        class="fusion-books"
        role="dialog"
        :aria-label="t('chooseSource')"
      >
        <div class="fusion-shelf-tools">
          <PopupSelect
            v-model="kind"
            :options="kinds"
            :accessible-label="t('allSources')"
            :menu-min-width="140"
            size="small"
          /><button
            ref="closeButton"
            type="button"
            :aria-label="t('close')"
            @click="open = false"
          >
            ×
          </button>
        </div>
        <input
          v-model="search"
          type="search"
          :placeholder="t('searchSource')"
        />
        <nav>
          <button
            v-for="source in filteredSources"
            :key="`${source.kind}:${source.id}:${source.editionId}`"
            type="button"
            :aria-pressed="source === selectedSource"
            @click="choose(source)"
          >
            <strong>{{ source.title }}</strong
            ><small>{{ sourceKindLabel(source.kind) }}</small>
          </button>
          <p v-if="!filteredSources.length">
            {{ busy ? t("loadingSources") : t("noSources") }}
          </p>
        </nav>
      </section>
      <PlotFusionPasteForm
        v-show="pasteOpen"
        :add-blocks="addBlocks"
        @done="pasteOpen = false"
      />
      <div v-if="directBlocks.length" class="fusion-filters">
        <input
          type="search"
          v-model="query"
          :placeholder="t('searchBlocks')"
          :aria-label="t('searchBlocks')"
        />
        <button
          v-for="key in filters"
          :key="key"
          type="button"
          :aria-pressed="filter === key"
          @click="filter = key"
        >
          {{ t(key) }}
        </button>
      </div>
      <div :key="selectedSource?.id" class="fusion-source-list">
        <p v-if="busy">{{ t("loadingSources") }}</p>
        <template v-else-if="directBlocks.length">
          <article
            v-for="block in visibleBlocks"
            :key="block.blockId"
            class="fusion-source-card"
            :class="{
              'is-used': existingIds.has(block.blockId),
              'is-picked': selected.includes(block.blockId)
            }"
            draggable="true"
            @dragstart="
              startFusionDrag($event, { kind: 'source_block', block })
            "
            @dragend="clearFusionDrag"
          >
            <header>
              <span aria-hidden="true">⠿</span
              ><strong :title="block.title">{{ block.title }}</strong
              ><small>{{
                t("charCount", {
                  count:
                    block.charCount >= 1000
                      ? `${(block.charCount / 1000).toFixed(1)}k`
                      : block.charCount
                })
              }}</small>
            </header>
            <p>{{ block.summary || t("noSummary") }}</p>
            <footer>
              <input
                v-if="!existingIds.has(block.blockId)"
                v-model="selected"
                type="checkbox"
                :value="block.blockId"
                :aria-label="block.title"
              /><small :title="block.sourceRef.chapterLabel"
                ><i
                  v-if="block.sourceRef.kind === 'reference'"
                  :title="t('referenceRangeNotice')"
                  >● </i
                >{{ block.sourceRef.chapterLabel }}</small
              >
              <button type="button" @click="previewBlock(block)">
                {{ t("preview") }}
              </button>
              <button
                v-if="existingIds.has(block.blockId)"
                type="button"
                @click="emit('locate', block.blockId)"
              >
                {{ t("locate") }}
              </button>
              <button v-else type="button" @click="addBlocks([block])">
                {{ t("addToTree") }}
              </button>
            </footer>
          </article>
          <p v-if="!visibleBlocks.length">{{ t("noMatches") }}</p>
        </template>
        <template v-else-if="catalog?.chapters.length && rangeSupported">
          <p v-if="selectedSource?.kind === 'reference'">
            {{ t("referenceRangeNotice") }}
          </p>
          <template v-if="selectedSource?.kind === 'script'">
            <p>{{ t("scriptRangeNotice") }}</p>
            <button
              type="button"
              @click="
                chapterIds =
                  chapterIds.length === catalog.chapters.length
                    ? []
                    : catalog.chapters.map((c) => c.id)
              "
            >
              {{
                t(
                  chapterIds.length === catalog.chapters.length
                    ? "clearEpisodes"
                    : "selectEpisodes"
                )
              }}
            </button>
          </template>
          <label v-for="chapter in catalog.chapters" :key="chapter.id"
            ><input
              v-model="chapterIds"
              type="checkbox"
              :value="chapter.id"
            />{{ chapter.title }}</label
          >
        </template>
        <p v-else>{{ t("noSources") }}</p>
      </div>
      <div v-if="batch.length" class="fusion-shelf-tools">
        <small>{{ t("selectedBlocks", { count: batch.length }) }}</small
        ><button
          type="button"
          class="fusion-primary-button"
          @click="addBlocks(batch)"
        >
          {{ t("batchAdd") }}
        </button>
      </div>
      <div v-else-if="chapterIds.length" class="fusion-shelf-tools">
        <small v-if="selectedSource?.kind === 'script'">{{
          t("selectedEpisodes", { count: chapterIds.length })
        }}</small>
        <button type="button" :disabled="reading" @click="readChapters()">
          {{ t("previewSource") }}</button
        ><button
          type="button"
          v-if="selectedSource?.kind !== 'script'"
          :disabled="reading"
          class="fusion-primary-button"
          @click="readChapters(true)"
        >
          {{ t("generateBlock") }}
        </button>
      </div>
      <PlotFusionSourcePreview
        v-if="preview"
        :block="preview.block"
        :text="preview.text"
        :loading="reading"
        :can-append="!!preview.block && !existingIds.has(preview.block.blockId)"
        @append="addBlocks([$event])"
        @close="closePreview"
      />
    </div>
  </aside>
</template>
