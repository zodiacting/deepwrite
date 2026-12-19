<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { createScopedTranslator } from "../../i18n";
import AnalysisPageShell from "../analysis-ui/AnalysisPageShell.vue";
import AnalysisSourceControls from "../long-book-analysis/AnalysisSourceControls.vue";
import type { LongBookDecompositionController } from "./useLongBookDecomposition";

const t = createScopedTranslator("extras.longBookDecomposition");
const props = defineProps<{
  controller: LongBookDecompositionController;
  disabled: boolean;
}>();
const emit = defineEmits<{ imported: [] }>();
let closed = false;
const picker = props.controller.createAdaptationPicker(() => closed);
onBeforeUnmount(() => {
  closed = true;
});
function accept() {
  if (!props.disabled && picker.accept()) emit("imported");
}
const steps = ["Range", "Read", "Script"] as const;
</script>

<template>
  <AnalysisPageShell
    :title="t('importTitle')"
    :description="t('importSummary')"
    class="long-book-analysis-page adaptation-import"
  >
    <template #header-actions>
      <button
        type="button"
        @click="controller.adaptationImportOpen.value = false"
      >
        {{
          t(
            controller.job.value || controller.source.value
              ? "importReturn"
              : "importHistory"
          )
        }}
      </button>
    </template>
    <section class="analysis-card">
      <header class="analysis-card-heading">
        <h2>{{ t("importPick") }}</h2>
      </header>
      <AnalysisSourceControls
        :controller="picker"
        :disabled="disabled"
        picker-only
        @selected="accept"
      />
      <p class="import-note">
        {{
          t(
            controller.sourceDirty.value
              ? "importDirty"
              : controller.importLocked.value
                ? "importLocked"
                : "importFormats"
          )
        }}
      </p>
    </section>
    <ol class="analysis-card import-steps">
      <li v-for="(step, index) in steps" :key="step">
        <span aria-hidden="true">{{ index + 1 }}</span>
        <div>
          <strong>{{ t(`import${step}`) }}</strong>
          <p>{{ t(`import${step}Help`) }}</p>
        </div>
      </li>
    </ol>
    <p class="import-note">{{ t("importExisting") }}</p>
  </AnalysisPageShell>
</template>

<style scoped>
.adaptation-import :deep(.analysis-page-controls) {
  justify-content: flex-start;
  flex-wrap: wrap;
}
.adaptation-import :deep(.analysis-page-actions) {
  order: -1;
  border: 0;
  padding: 0;
}
.adaptation-import :deep(.analysis-page-actions button) {
  border-color: var(--theme-line);
  white-space: normal;
}
.adaptation-import :deep(.analysis-page-actions .analysis-primary-button) {
  color: var(--surface-main);
  background: var(--text-primary);
}
.import-steps {
  display: grid;
  gap: 20px;
  margin: 0;
  list-style: none;
}
.import-steps li {
  display: flex;
  gap: 12px;
}
.import-steps li > span {
  display: grid;
  place-items: center;
  width: 1.85rem;
  height: 1.85rem;
  flex: none;
  border-radius: 50%;
  color: var(--text-primary);
  background: var(--accent-soft);
}
.import-steps p,
.import-note {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 0.928571rem;
  line-height: 1.65;
}
.analysis-card .import-note {
  margin-top: 12px;
}
</style>
