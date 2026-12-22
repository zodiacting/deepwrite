<script setup lang="ts">
import { computed, ref } from "vue";
import type {
  LongBookSummary,
  StoryBlockPackSummary
} from "@maomaoxiezuo/contracts/renderer";
import StoryBlockModal from "./StoryBlockModal.vue";
import PopupSelect from "../../components/PopupSelect.vue";
import type { PopupSelectOption } from "../../types/popupSelect";
import { createScopedTranslator } from "../../i18n";
const t = createScopedTranslator("extras.storyBlockLibrary");
const props = defineProps<{
  pack: StoryBlockPackSummary;
  books: readonly LongBookSummary[];
  busy?: boolean;
}>();
const emit = defineEmits<{
  close: [];
  submit: [
    input: { mode: "new" | "existing"; title?: string; bookId?: string }
  ];
}>();
const mode = ref<"new" | "existing">("new");
const title = ref("");
const bookId = ref("");
const options = computed<PopupSelectOption[]>(() =>
  props.books.map((book) => ({ value: book.id, label: book.title }))
);
const canSubmit = computed(() =>
  mode.value === "new" ? title.value.trim().length > 0 : bookId.value.length > 0
);
</script>
<template>
  <StoryBlockModal
    :title="t('rewriteDialogTitle')"
    :busy="!!busy"
    @close="emit('close')"
  >
    <div class="rewrite-story-block-dialog">
      <p>{{ t("rewriteDialogHint", { title: pack.title }) }}</p>
      <div class="rewrite-tabs">
        <button
          type="button"
          :class="{ active: mode === 'new' }"
          @click="mode = 'new'"
        >
          {{ t("rewriteDialogNew") }}</button
        ><button
          type="button"
          :class="{ active: mode === 'existing' }"
          @click="mode = 'existing'"
        >
          {{ t("rewriteDialogExisting") }}
        </button>
      </div>
      <label v-if="mode === 'new'"
        >{{ t("rewriteDialogBookTitle")
        }}<input v-model="title" maxlength="256"
      /></label>
      <label v-else
        >{{ t("rewriteDialogChooseBook")
        }}<PopupSelect
          v-model="bookId"
          :options="options"
          :accessible-label="t('rewriteDialogChooseBook')"
          :placeholder="t('rewriteDialogChoosePlaceholder')"
      /></label>
      <footer>
        <button type="button" @click="emit('close')">{{ t("cancel") }}</button
        ><button
          type="button"
          :disabled="!canSubmit || busy"
          @click="
            emit(
              'submit',
              mode === 'new' ? { mode, title: title.trim() } : { mode, bookId }
            )
          "
        >
          {{ t("rewriteDialogConfirm") }}
        </button>
      </footer>
    </div>
  </StoryBlockModal>
</template>
<style scoped>
.rewrite-story-block-dialog {
  display: grid;
  gap: 14px;
  min-width: 360px;
  padding: 16px;
  color: var(--text-primary);
}
.rewrite-story-block-dialog label {
  display: grid;
  gap: 6px;
  color: var(--text-secondary);
}
.rewrite-story-block-dialog input {
  border: 1px solid var(--theme-line);
  background: var(--surface-main);
  color: var(--text-primary);
  padding: 8px;
  border-radius: 6px;
}
.rewrite-tabs,
footer {
  display: flex;
  gap: 8px;
}
.rewrite-tabs .active {
  font-weight: 700;
}
footer {
  justify-content: flex-end;
}
</style>
