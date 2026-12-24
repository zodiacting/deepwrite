<script setup lang="ts">
import { computed, ref } from "vue";
import type { BookPlotFusionBookRef } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import PopupSelect from "../../components/PopupSelect.vue";
import StoryBlockModal from "./StoryBlockModal.vue";

const t = createScopedTranslator("extras.storyBlockLibrary");
const props = defineProps<{
  pack: {
    packId: string;
    packRevision: number;
    title: string;
    blockCount: number;
  };
  books: readonly (BookPlotFusionBookRef & { title: string })[];
  busy: boolean;
}>();
const emit = defineEmits<{
  close: [];
  createNew: [];
  addExisting: [book: BookPlotFusionBookRef];
}>();
const selectedKey = ref("");
function typeLabel(type: BookPlotFusionBookRef["projectType"]): string {
  switch (type) {
    case "short":
      return t("fusionBookTypeShort");
    case "script":
      return t("fusionBookTypeScript");
    case "long":
      return t("fusionBookTypeLong");
  }
}
const options = computed(() =>
  props.books.map((book) => ({
    value: `${book.projectType}:${book.projectId}`,
    label: `${book.title} · ${typeLabel(book.projectType)}`
  }))
);
const selected = computed(() =>
  props.books.find(
    (book) => `${book.projectType}:${book.projectId}` === selectedKey.value
  )
);
</script>

<template>
  <StoryBlockModal
    :title="t('fusionChoiceTitle')"
    :busy="busy"
    @close="emit('close')"
  >
    <p>
      {{ t("fusionChoiceHint", { title: pack.title, count: pack.blockCount }) }}
    </p>
    <div class="sb-fusion-choice-actions">
      <button
        class="sb-primary"
        type="button"
        :disabled="busy"
        @click="emit('createNew')"
      >
        {{ t("fusionCreateNew") }}
      </button>
      <label>
        {{ t("fusionChooseExisting") }}
        <PopupSelect
          v-model="selectedKey"
          :options="options"
          :accessible-label="t('fusionChooseExisting')"
          :placeholder="t('fusionChoosePlaceholder')"
          :disabled="busy || books.length === 0"
        />
      </label>
      <p v-if="books.length === 0">{{ t("fusionNoExistingBooks") }}</p>
      <button
        type="button"
        :disabled="busy || !selected"
        @click="selected && emit('addExisting', selected)"
      >
        {{ t("fusionAddExisting") }}
      </button>
      <button type="button" :disabled="busy" @click="emit('close')">
        {{ t("cancel") }}
      </button>
    </div>
  </StoryBlockModal>
</template>

<style scoped>
.sb-fusion-choice-actions {
  display: grid;
  gap: 10px;
}
.sb-fusion-choice-actions label {
  display: grid;
  gap: 6px;
  color: var(--text-secondary);
}
.sb-fusion-choice-actions :deep(.popup-select) {
  width: 100%;
}
.sb-fusion-choice-actions > button {
  min-height: 32px;
}
</style>
