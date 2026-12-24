<script setup lang="ts">
import type { PlotFusionDraftRevision } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

const t = createScopedTranslator("components.bookPlotFusion");
defineProps<{
  drafts: readonly PlotFusionDraftRevision[];
  activeDraftId: string | null;
}>();
</script>

<template>
  <details v-if="drafts.length" class="fusion-legacy-draft-archive">
    <summary>{{ t("legacyDrafts", { count: drafts.length }) }}</summary>
    <div class="fusion-legacy-draft-list">
      <article
        v-for="draft in drafts"
        :key="draft.draftId"
        class="fusion-legacy-draft"
      >
        <header>
          <strong>{{ draft.title }}</strong>
          <span>{{ t("legacyDraftVersion", { version: draft.version }) }}</span>
          <span v-if="draft.draftId === activeDraftId" class="is-active">
            {{ t("legacyDraftActive") }}
          </span>
        </header>
        <pre>{{ draft.content }}</pre>
      </article>
    </div>
  </details>
</template>

<style scoped>
.fusion-legacy-draft-archive {
  flex: 0 0 auto;
  border-bottom: 1px solid var(--theme-line-soft);
  color: var(--text-secondary);
  background: var(--surface-main);
}
.fusion-legacy-draft-archive > summary {
  padding: 7px 12px;
  color: var(--text-primary);
  cursor: pointer;
}
.fusion-legacy-draft-list {
  display: grid;
  max-height: 25vh;
  gap: 8px;
  overflow: auto;
  padding: 0 12px 10px;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-tertiary) 34%, transparent)
    transparent;
}
.fusion-legacy-draft {
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 7px;
  background: var(--surface-raised);
}
.fusion-legacy-draft header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 5px 10px;
  color: var(--text-secondary);
  font-size: 11px;
}
.fusion-legacy-draft header strong {
  color: var(--text-primary);
}
.fusion-legacy-draft .is-active {
  color: var(--accent);
}
.fusion-legacy-draft pre {
  max-height: 160px;
  overflow: auto;
  margin: 7px 0 0;
  color: var(--text-primary);
  font: inherit;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-tertiary) 34%, transparent)
    transparent;
}
</style>
