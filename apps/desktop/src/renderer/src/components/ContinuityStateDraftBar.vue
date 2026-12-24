<script setup lang="ts">
import { ref, watch } from "vue";
import type { ContinuityStateDraft } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
const t = createScopedTranslator(
  "components.writingWorkspaceModule.continuityDraft"
);
const props = defineProps<{
  drafts: readonly ContinuityStateDraft[];
  pending: boolean;
}>();
const emit = defineEmits<{
  confirm: [drafts: ContinuityStateDraft[]];
  dismiss: [draft: ContinuityStateDraft];
}>();
const expanded = ref(false);
const edits = ref<ContinuityStateDraft[]>([]);
watch(
  () => props.drafts,
  (drafts) => {
    const previous = edits.value;
    edits.value = drafts.map(
      (d) =>
        previous.find(
          (p) =>
            p.workspaceId === d.workspaceId &&
            p.sectionId === d.sectionId &&
            p.sourceRevision === d.sourceRevision
        ) ?? { ...d, foreshadowing: d.foreshadowing.map((b) => ({ ...b })) }
    );
    if (previous[0] !== edits.value[0]) expanded.value = false;
  },
  { immediate: true }
);
</script>
<template>
  <section
    v-if="edits[0]"
    class="continuity-draft-bar"
    :aria-label="t('label')"
  >
    <div class="summary">
      <strong aria-live="polite" :title="edits[0].sectionTitle">{{
        t("ready", { title: edits[0].sectionTitle })
      }}</strong>
      <button
        type="button"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ t(expanded ? "closePreview" : "previewEdit") }}
      </button>
      <button
        type="button"
        :disabled="pending"
        :class="{ primary: edits.length === 1 }"
        @click="emit('confirm', [edits[0]])"
      >
        {{ t("confirm") }}
      </button>
      <button
        v-if="edits.length > 1"
        type="button"
        class="primary"
        :disabled="pending"
        @click="emit('confirm', edits)"
      >
        {{ t("batch", { count: edits.length }) }}
      </button>
      <button
        type="button"
        class="dismiss"
        :aria-label="t('dismiss')"
        :title="t('dismiss')"
        :disabled="pending"
        @click="emit('dismiss', edits[0])"
      >
        ×
      </button>
    </div>
    <div v-if="expanded" class="details">
      <fieldset v-for="d in edits" :key="d.sectionId" :disabled="pending">
        <legend>{{ d.sectionTitle }}</legend>
        <template v-if="d.workspaceType === 'long'">
          <label>
            {{ t("chapterEndState") }}
            <textarea v-model="d.chapterEndState" rows="3" />
          </label>
          <label>
            {{ t("handoff") }}
            <textarea v-model="d.handoff" rows="3" />
          </label>
          <label v-for="b in d.foreshadowing" :key="b.beatId">
            {{ b.beatId }} · {{ t(b.status) }}
            <q v-if="b.quote">{{ b.quote }}</q>
            <textarea v-model="b.note" rows="2" />
          </label>
        </template>
        <label v-else>
          {{ t("characterState") }}
          <textarea v-model="d.characterState" rows="3" />
        </label>
      </fieldset>
    </div>
  </section>
</template>
<style scoped>
.continuity-draft-bar {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--theme-line);
  border-radius: 12px;
  background: var(--surface-raised);
  color: var(--text-primary);
}

.summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  font-size: 0.9rem;
  flex-shrink: 0;
}

.summary strong {
  flex: 1 1 14em;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@container composer (max-width: 35rem) {
  .summary strong {
    flex-basis: calc(100% - 3em);
    order: -2;
  }
  .dismiss {
    order: -1;
  }
}

button {
  border: 1px solid var(--theme-line);
  border-radius: 7px;
  font: inherit;
  background: var(--surface-main);
  color: inherit;
  padding: 5px 8px;
  cursor: pointer;
}
button:hover {
  background: var(--surface-hover);
}
button.primary {
  background: var(--text-primary);
  color: var(--surface-main);
}
button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.details {
  max-height: min(30vh, 20rem);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 10px;
  border-top: 1px solid var(--theme-line-soft);
  overflow-wrap: anywhere;
}
fieldset {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
legend {
  max-width: 100%;
}
label {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  margin-block: 8px;
  color: var(--text-secondary);
}
textarea {
  width: 100%;
  min-width: 0;
  resize: vertical;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-main);
  color: var(--text-primary);
  padding: 8px;
  font: inherit;
}
</style>
