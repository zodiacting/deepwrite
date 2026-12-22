<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type {
  MaomaoxiezuoApi,
  PlotFusionRequest
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { uiMessage } from "../../ui-feedback";
import { t } from "./messages";
import PlotFusionPickerRange from "./PlotFusionPickerRange.vue";
import PlotFusionPickerBlocks from "./PlotFusionPickerBlocks.vue";
import {
  kinds,
  usePlotFusionPicker,
  type StoryBlockPackLaunch
} from "./usePlotFusionPicker";
import type { FusionController } from "./usePlotFusionSession";
import { report } from "./usePlotFusionRun";
import { clearPlotFusionDrag } from "./plotFusionDrag";
const props = defineProps<{
  api: MaomaoxiezuoApi;
  state: FusionController;
  initialPackLaunch?: StoryBlockPackLaunch | undefined;
}>();
const { api, state } = props;
let active = true;
onBeforeUnmount(() => {
  active = false;
  clearPlotFusionDrag();
});
const emit = defineEmits<{
  packLaunchHandled: [token: number];
  inspect: [input: PlotFusionRequest<"previewBlock">, add?: boolean];
}>();
const picker = usePlotFusionPicker(api, state, () => props.initialPackLaunch);
const {
  kind,
  query,
  filtered,
  source,
  blocks,
  chapters,
  loading,
  checking,
  importing,
  referenceStatus,
  refresh,
  refreshReferenceCatalog,
  select,
  selectPack,
  importBook
} = picker;
function forwardInspect(
  input: PlotFusionRequest<"previewBlock">,
  add?: boolean
) {
  emit("inspect", input, add);
}
const { locked } = state;
let launching: { token: number; sessionId: string } | undefined;
watch(
  [
    () => props.initialPackLaunch,
    locked,
    state.adding,
    () => state.session.value?.sessionId
  ],
  async ([launch, busy, adding, sessionId]) => {
    if (!launch || !sessionId || busy || adding) return;
    if (launching?.token === launch.token && launching.sessionId === sessionId)
      return;
    launching = { token: launch.token, sessionId };
    const current = () =>
      active &&
      props.initialPackLaunch?.token === launch.token &&
      state.session.value?.sessionId === sessionId;
    try {
      const rows = await selectPack(launch.packId);
      if (!rows || !current()) return;
      if (locked.value || state.adding.value) {
        launching = undefined;
        return;
      }
      if (!launch.blockIds?.length) {
        emit("packLaunchHandled", launch.token);
        return;
      }
      if (
        launch.packRevision !== undefined &&
        rows.revision !== launch.packRevision
      ) {
        uiMessage.warning(t("packLaunchRevisionChanged"));
        emit("packLaunchHandled", launch.token);
        return;
      }
      const ids = new Set(launch.blockIds);
      const selected = rows.blocks.filter(
        ({ sourceRef }) =>
          sourceRef.kind === "story_block_pack" && ids.has(sourceRef.blockId)
      );
      if (selected.length !== ids.size)
        throw new Error(t("packBlocksUnavailable"));
      state.addResolvedBlocks(selected);
      if (current()) emit("packLaunchHandled", launch.token);
    } catch (error) {
      if (current()) report(error);
    }
  },
  { immediate: true }
);
const addingDisabled = computed(
  () => !state.session.value || locked.value || !!state.adding.value
);
const choices = computed(() =>
  kinds.map((value) => ({ value, label: t(value) }))
);
const featuredKinds = ["shelf", "reference", "story_block_pack"] as const;
const eventSource = computed(
  () => kind.value === "reference" || kind.value === "story_block_pack"
);
const eventQuery = ref("");
watch(source, () => {
  eventQuery.value = "";
});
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
            {{ t(eventSource ? "orderedByEvent" : "orderedByChapter") }}
          </small>
          <small v-if="eventSource && blocks.length">
            {{ t("eventCount", { n: blocks.length }) }}
          </small>
        </div>
        <input
          v-if="eventSource && source"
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
      <PlotFusionPickerRange
        :picker="picker"
        :locked="locked"
        :adding-disabled="addingDisabled"
        @inspect="forwardInspect"
      >
        <PlotFusionPickerBlocks
          :picker="picker"
          :event-source="eventSource"
          :event-query="eventQuery"
          :locked="locked"
          :adding-disabled="addingDisabled"
          @inspect="forwardInspect"
        />
      </PlotFusionPickerRange>
    </div>
  </section>
</template>
