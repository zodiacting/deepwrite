<script setup lang="ts">
import { computed } from "vue";
import { createScopedTranslator } from "../../i18n";
import type { FusionLocalScanResult } from "./local-scan";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  result: FusionLocalScanResult;
  loading: boolean;
  sourceCount: number;
}>();
const emit = defineEmits<{
  locate: [range: { start: number; end: number }];
}>();
function sourceSummary(match: FusionLocalScanResult["overlapMatches"][number]) {
  const labels = match.sources.map(
    ({ bookTitle, chapterLabel }) => `${bookTitle} · ${chapterLabel}`
  );
  return labels.length > 2
    ? `${labels.slice(0, 2).join("、")} ${t("localScanMoreSources", { count: labels.length - 2 })}`
    : labels.join("、");
}
const summary = computed(() => {
  if (props.loading) return t("localScanLoading");
  if (!props.sourceCount) return "";
  if (!props.result.nameMatches.length && !props.result.overlapMatches.length)
    return props.result.truncated
      ? t("localScanTruncated")
      : t("localScanClear");
  const result = t("localScanSummary", {
    names: props.result.nameMatches.length,
    overlaps: props.result.overlapMatches.length
  });
  return props.result.truncated
    ? `${result} · ${t("localScanTruncated")}`
    : result;
});
</script>

<template>
  <details
    v-if="loading || sourceCount"
    class="fusion-local-scan"
    :class="{
      'has-findings':
        result.nameMatches.length > 0 || result.overlapMatches.length > 0
    }"
  >
    <summary>{{ t("localScanLabel") }} · {{ summary }}</summary>
    <ul v-if="result.nameMatches.length || result.overlapMatches.length">
      <li v-for="(match, index) in result.nameMatches" :key="`name:${index}`">
        <button
          type="button"
          @click="emit('locate', { start: match.start, end: match.end })"
        >
          {{ t("localScanNameHit", { name: match.text }) }}
        </button>
        <small>{{ match.sourceNames.join("、") }}</small>
      </li>
      <li
        v-for="(match, index) in result.overlapMatches"
        :key="`overlap:${match.sourceId}:${match.start}:${index}`"
      >
        <button
          type="button"
          @click="emit('locate', { start: match.start, end: match.end })"
        >
          “{{ match.text }}”
        </button>
        <small>{{ sourceSummary(match) }}</small>
      </li>
    </ul>
  </details>
</template>

<style scoped>
.fusion-local-scan {
  min-width: 0;
  max-width: 100%;
  color: var(--text-secondary);
  font-size: 11px;
}
.fusion-local-scan summary {
  overflow: hidden;
  color: var(--text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.fusion-local-scan.has-findings summary {
  color: var(--accent);
}
.fusion-local-scan ul {
  display: grid;
  max-height: 200px;
  gap: 5px;
  overflow-y: auto;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}
.fusion-local-scan li {
  display: grid;
  gap: 2px;
}
.fusion-local-scan li button {
  padding: 0;
  border: 0;
  color: var(--text-primary);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.fusion-local-scan li small {
  color: var(--text-secondary);
}
</style>
