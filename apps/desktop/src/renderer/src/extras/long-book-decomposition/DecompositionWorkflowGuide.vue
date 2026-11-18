<script setup lang="ts">
import { computed } from "vue";
import type { LongBookDecompositionController } from "./useLongBookDecomposition";
import { createScopedTranslator } from "../../i18n";
const t = createScopedTranslator("extras.longBookDecomposition");
const props = defineProps<{ controller: LongBookDecompositionController }>();
const stage = computed(() => {
  const job = props.controller.job.value;
  if (!job)
    return !props.controller.source.value
      ? "Import"
      : !props.controller.confirmation.value
        ? "Range"
        : "Setup";
  if (job.status === "completed") return "Done";
  if (job.phase === "registry_review") return "Registry";
  if (
    job.status === "failed" ||
    job.status === "stopped" ||
    Object.values(job.units).some(({ status }) => status === "conflict")
  )
    return "Resume";
  return props.controller.isBusy.value ? "Running" : "Start";
});
const destination = computed(() => {
  const job = props.controller.job.value;
  return job?.writingIntent === "screenplay_adaptation"
    ? "destinationAdaptation"
    : "destinationContinuation";
});
</script>
<template>
  <section
    class="analysis-card decomposition-workflow-guide"
    :aria-label="t('workflowTitle')"
    :data-stage="stage"
  >
    <strong>{{ t(`workflow${stage}`) }}</strong>
    <p>{{ t(`workflow${stage}Help`) }}</p>
    <p v-if="stage === 'Done'">{{ t(destination) }}</p>
    <details>
      <summary>{{ t("workflowTitle") }}</summary>
      <ol>
        <li>{{ t("workflowImportHelp") }} {{ t("workflowRangeHelp") }}</li>
        <li>{{ t("workflowSetupHelp") }}</li>
        <li>{{ t("workflowRegistryHelp") }}</li>
        <li>{{ t("workflowDoneHelp") }}</li>
      </ol>
    </details>
  </section>
</template>
<style scoped>
.decomposition-workflow-guide {
  color: var(--text-primary);
  line-height: 1.6;
}
.decomposition-workflow-guide p {
  margin: 5px 0;
  color: var(--text-secondary);
}
.decomposition-workflow-guide summary {
  cursor: pointer;
}
.decomposition-workflow-guide ol {
  margin: 8px 0 0;
  padding-left: 22px;
}
.decomposition-workflow-guide li + li {
  margin-top: 6px;
}
</style>
