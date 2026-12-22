<script setup lang="ts">
import { computed, ref } from "vue";
import StoryBlockModal from "./StoryBlockModal.vue";
import type {
  ScriptBook,
  StoryBlockPackSummary
} from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../../i18n";
const t = createScopedTranslator("extras.storyBlockLibrary");
const props = defineProps<{
  pack: StoryBlockPackSummary;
  scripts: readonly ScriptBook[];
  busy: boolean;
}>();
const emit = defineEmits<{
  close: [];
  create: [title: string];
  open: [book: ScriptBook];
}>();
const title = ref(`${props.pack.title}·商业剧本`.slice(0, 240));
const bound = computed(() =>
  props.scripts.filter(
    (book) => book.adaptationSource?.storyBlockPackId === props.pack.packId
  )
);
</script>
<template>
  <StoryBlockModal
    :title="t('adaptDialogTitle')"
    :busy="busy"
    @close="emit('close')"
  >
    <p>
      {{ pack.title }} ·
      {{ t("adaptDialogBlockCount", { count: pack.blockCount }) }}
    </p>
    <label
      >{{ t("adaptDialogName") }}
      <input v-model="title" maxlength="240" :disabled="busy" />
    </label>
    <div class="sb-actions">
      <button type="button" :disabled="busy" @click="emit('close')">
        {{ t("cancel") }}
      </button>
      <button
        class="sb-primary"
        type="button"
        :disabled="busy || !title.trim()"
        @click="emit('create', title.trim())"
      >
        {{ t("adaptDialogCreate") }}
      </button>
    </div>
    <h3 v-if="bound.length">{{ t("adaptDialogBound") }}</h3>
    <div v-for="book in bound" :key="book.id" class="sb-actions">
      <span>{{ book.title }}</span>
      <button type="button" :disabled="busy" @click="emit('open', book)">
        {{ t("adaptDialogOpen") }}
      </button>
    </div>
  </StoryBlockModal>
</template>
