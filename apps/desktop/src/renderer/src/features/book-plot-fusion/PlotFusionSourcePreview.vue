<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from "vue";
import type { PlotFusionBlock } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  block: PlotFusionBlock | null;
  text: string;
  loading?: boolean;
  canAppend?: boolean;
}>();
const emit = defineEmits<{ close: []; append: [block: PlotFusionBlock] }>();
const dialog = ref<HTMLDialogElement>();
const titleId = useId();
const fontSize = ref(17);
onMounted(() => dialog.value?.showModal?.());
onBeforeUnmount(() => dialog.value?.close?.());
function append() {
  if (!props.block || props.loading || !props.canAppend) return;
  emit("append", props.block);
  emit("close");
}
</script>

<template>
  <dialog
    ref="dialog"
    class="fusion-source-preview"
    :aria-labelledby="titleId"
    @keydown.stop
    @cancel.prevent="emit('close')"
    @click.self="emit('close')"
  >
    <header>
      <div class="reader-heading">
        <h2 :id="titleId" :title="block?.title">
          {{ block?.title || t("previewSource") }}
        </h2>
        <p v-if="block" :title="block.sourceRef.chapterLabel">
          {{ block.sourceRef.chapterLabel }} ·
          {{ t("charCount", { count: block.charCount }) }}
        </p>
      </div>
      <button
        type="button"
        :disabled="fontSize <= 15"
        :aria-label="t('smallerText')"
        :title="t('smallerText')"
        @click="fontSize -= 2"
      >
        A−
      </button>
      <button
        type="button"
        :disabled="fontSize >= 25"
        :aria-label="t('largerText')"
        :title="t('largerText')"
        @click="fontSize += 2"
      >
        A+
      </button>
      <button
        v-if="canAppend && block && !loading"
        class="reader-append"
        type="button"
        @click="append"
      >
        {{ t("addToEnd") }}
      </button>
      <button
        class="reader-close"
        type="button"
        :aria-label="t('close')"
        :title="t('close')"
        @click="emit('close')"
      >
        ×
      </button>
    </header>
    <div
      class="reader-scroll"
      tabindex="0"
      autofocus
      role="region"
      :aria-label="t('sourceText')"
      :aria-busy="loading"
    >
      <div class="reader-text" :style="{ fontSize: `${fontSize}px` }">
        {{ loading ? t("loadingSources") : text || t("noText") }}
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.fusion-source-preview {
  width: min(920px, calc(100vw - 48px));
  height: min(900px, 86vh);
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--theme-line);
  border-radius: 16px;
  color: var(--text-primary);
  background: var(--surface-main);
  box-shadow: 0 18px 72px
    color-mix(in srgb, var(--text-primary) 16%, transparent);
  -webkit-app-region: no-drag;
}
.fusion-source-preview[open] {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
}
.fusion-source-preview::backdrop {
  background: color-mix(in srgb, var(--sidebar-surface) 42%, transparent);
  backdrop-filter: blur(3px);
}
header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 16px clamp(12px, 3vw, 30px);
  border-bottom: 1px solid var(--theme-line-soft);
}
.reader-heading {
  flex: 1;
  min-width: 0;
}
h2,
p {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
h2 {
  font-size: 16px;
}
p {
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
header button {
  min-width: 32px;
  min-height: 32px;
  padding: 5px 8px;
  font-size: 13px;
  white-space: nowrap;
}
header button:disabled {
  opacity: 0.4;
  cursor: default;
}
.reader-append {
  background: var(--accent-soft);
  color: var(--accent);
  margin-inline: 6px;
  padding-inline: 12px;
}
.reader-close {
  font-size: 20px;
  line-height: 1;
}
.reader-scroll {
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable both-edges;
  padding: 24px clamp(16px, 6vw, 72px) 56px;
}
.reader-scroll:focus-visible {
  outline: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: -2px;
}
.reader-text {
  max-width: 42em;
  margin: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: var(--editor-font);
  line-height: 1.95;
  user-select: text;
}
</style>
