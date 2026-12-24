<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import type { ShelfProps } from "./usePlotFusionSourceShelf";
const props = defineProps<{ addBlocks: ShelfProps["addBlocks"] }>();
const emit = defineEmits<{ done: [] }>();
const t = createScopedTranslator("components.bookPlotFusion");
const title = ref("");
const summary = ref("");
const text = ref("");
const saving = ref(false);
let active = true;
onBeforeUnmount(() => (active = false));
async function submit() {
  if (!title.value.trim() || !text.value.trim() || saving.value) return;
  const api = window.maomaoxiezuo?.bookPlotFusion;
  if (!api) {
    uiMessage.error(t("addFailed"));
    return;
  }
  saving.value = true;
  try {
    const result = await api.previewBlock({
      title: title.value.trim(),
      summary: summary.value.trim(),
      sourceRef: {
        kind: "paste",
        pasteId: crypto.randomUUID(),
        title: title.value.trim(),
        chapterLabel: t("pastedTitle"),
        text: text.value
      }
    });
    if (active && (await props.addBlocks([result.block])) && active) {
      title.value = summary.value = text.value = "";
      emit("done");
    }
  } catch {
    if (active) uiMessage.error(t("addFailed"));
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <form class="fusion-paste-box" @submit.prevent="submit">
    <input v-model="title" :placeholder="t('pasteTitle')" :disabled="saving" />
    <input
      v-model="summary"
      :placeholder="t('pasteSummary')"
      :disabled="saving"
    />
    <textarea
      v-model="text"
      rows="3"
      :placeholder="t('pasteText')"
      :disabled="saving"
    />
    <button
      class="fusion-primary-button"
      type="submit"
      :disabled="saving || !title.trim() || !text.trim()"
    >
      {{ t("pasteAdd") }}
    </button>
  </form>
</template>
