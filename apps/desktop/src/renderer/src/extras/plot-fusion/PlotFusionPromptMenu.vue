<script setup lang="ts">
import type { PlotFusionSession } from "@maomaoxiezuo/contracts/renderer";
import { plotFusionPrompts, type FusionPromptId } from "./plotFusionPrompts";
import { t } from "./messages";
const props = defineProps<{ session: PlotFusionSession; disabled?: boolean }>();
const emit = defineEmits<{ choose: [text: string, id: FusionPromptId] }>();
function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  const details = event.currentTarget as HTMLDetailsElement;
  if (!details.open) return;
  event.preventDefault();
  event.stopPropagation();
  details.open = false;
  details.querySelector?.("summary")?.focus();
}
function choose(id: FusionPromptId) {
  const prompt = plotFusionPrompts.find((item) => item.id === id)!;
  emit("choose", prompt.build(props.session), id);
}
</script>
<template>
  <details class="pf-prompt-menu" @keydown="onKeydown">
    <summary class="pf-pill">{{ t("promptMenu") }} ▾</summary>
    <div class="pf-prompt-options" role="group" :aria-label="t('promptMenu')">
      <button
        v-for="prompt in plotFusionPrompts"
        :key="prompt.id"
        type="button"
        :class="{ 'pf-prompt-recommended': prompt.id === 'deep' }"
        :disabled="disabled"
        @click="choose(prompt.id)"
      >
        <strong :aria-label="t(prompt.titleKey)">
          {{ t(prompt.titleKey) }}
        </strong>
        <small>
          {{ prompt.id === "deep" ? `${t("recommended")} · ` : ""
          }}{{ t(prompt.whenKey) }}
        </small>
      </button>
    </div>
  </details>
</template>
