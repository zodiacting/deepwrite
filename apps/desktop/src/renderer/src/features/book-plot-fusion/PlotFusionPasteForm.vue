<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import type { ShelfProps } from "./usePlotFusionSourceShelf";
import { authorEventPrefix } from "./plotFusionTree";
const props = defineProps<{
  addBlocks: ShelfProps["addBlocks"];
  ownEvent?: boolean;
}>();
const emit = defineEmits<{ done: [] }>();
const t = createScopedTranslator("components.bookPlotFusion");
const title = ref("");
const summary = ref("");
const text = ref("");
const saving = ref(false);
const eventTitle = computed(() =>
  props.ownEvent
    ? Array.from(text.value.trim().split(/\r?\n/u, 1)[0] ?? "")
        .slice(0, 32)
        .join("")
    : title.value.trim()
);
const ready = computed(
  () => !!eventTitle.value && !!text.value.trim() && !saving.value
);
let active = true;
onBeforeUnmount(() => (active = false));
async function submit() {
  if (!ready.value) return;
  if (props.ownEvent && text.value.length > 32000) {
    uiMessage.error(t("eventTooLong"));
    return;
  }
  const api = window.maomaoxiezuo?.bookPlotFusion;
  if (!api) {
    uiMessage.error(t("addFailed"));
    return;
  }
  saving.value = true;
  try {
    const result = await api.previewBlock({
      title: eventTitle.value,
      summary: props.ownEvent ? text.value.trim() : summary.value.trim(),
      sourceRef: {
        kind: "paste",
        pasteId:
          (props.ownEvent ? authorEventPrefix : "") + crypto.randomUUID(),
        title: eventTitle.value,
        chapterLabel: props.ownEvent ? t("authorEvent") : t("pastedTitle"),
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
    <input
      v-if="!ownEvent"
      v-model="title"
      :placeholder="t('pasteTitle')"
      :disabled="saving"
    />
    <input
      v-if="!ownEvent"
      v-model="summary"
      :placeholder="t('pasteSummary')"
      :disabled="saving"
    />
    <textarea
      v-model="text"
      rows="3"
      :aria-label="ownEvent ? t('authorEvent') : t('pasteText')"
      :placeholder="ownEvent ? t('eventPlaceholder') : t('pasteText')"
      :disabled="saving"
    />
    <small v-if="ownEvent && text.trim()" role="status">{{ t("eventUnsaved") }}</small>
    <button class="fusion-primary-button" type="submit" :disabled="!ready">
      {{ ownEvent ? t("addToEnd") : t("pasteAdd") }}
    </button>
  </form>
</template>
