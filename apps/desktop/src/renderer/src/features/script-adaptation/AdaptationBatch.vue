<script setup lang="ts">
import PopupSelect from "../../components/PopupSelect.vue";
import { ref } from "vue";
import type { AdaptationGuideBook } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "../../composables/useAgentConversation";
import { adaptationGuideT as t } from "./labels";
import { useAdaptationBatch } from "./useAdaptationBatch";
const props = defineProps<{
  book: AdaptationGuideBook;
  controller: AgentConversationController;
  eligible: boolean;
  dirty: boolean;
  sourceAvailable: boolean;
  readSaved: (book: AdaptationGuideBook, id: string) => Promise<string>;
  refresh: () => Promise<unknown>;
}>();
const count = ref(3);
const { status, episode, end, canStart, running, start, stop } =
  useAdaptationBatch({
    get book() {
      return props.book;
    },
    get controller() {
      return props.controller;
    },
    get eligible() {
      return props.eligible;
    },
    get dirty() {
      return props.dirty;
    },
    get sourceAvailable() {
      return props.sourceAvailable;
    },
    readSaved: props.readSaved,
    refresh: props.refresh,
    async source(bookId) {
      const result = await window.maomaoxiezuo!.long.getWorkspaceIndex({
        bookId
      });
      if (result.workspaceIndex.bookId !== bookId) throw new Error();
      return {
        total: result.workspaceIndex.plot.chapterCards.length,
        version: result.workspaceIndex.updatedAt
      };
    }
  });
</script>
<template>
  <div
    v-if="eligible || running || status"
    class="adaptation-check"
    aria-live="polite"
  >
    <template v-if="running">
      <strong>{{ t("batchRunning", { episode, end }) }}</strong>
      <button type="button" @click="stop()">{{ t("batchStop") }}</button>
    </template>
    <template v-else-if="eligible">
      <label
        >{{ t("batchCount") }}
        <PopupSelect
          :model-value="count"
          :accessible-label="t('batchCount')"
          :options="
            [1, 2, 3, 4, 5].map((value) => ({ value, label: String(value) }))
          "
          size="small"
          @change="count = Number($event)"
      /></label>
      <button type="button" :disabled="!canStart" @click="start(count)">
        {{ t("batchStart") }}
      </button>
    </template>
    <p v-if="status">{{ status }}</p>
    <p v-if="eligible || running">{{ t("batchHelp") }}</p>
  </div>
</template>
