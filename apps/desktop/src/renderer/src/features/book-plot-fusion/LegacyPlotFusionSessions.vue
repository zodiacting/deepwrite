<script setup lang="ts">
import { ref, watch } from "vue";
import type {
  BookPlotFusionBookRef,
  PlotFusionSessionSummary
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  open: boolean;
  projectType: BookPlotFusionBookRef["projectType"];
  genre: string;
}>();
const emit = defineEmits<{
  migrated: [book: BookPlotFusionBookRef];
}>();
const sessions = ref<readonly PlotFusionSessionSummary[]>([]);
const expanded = ref(false);
const loading = ref(false);
const failed = ref(false);
const migratingSessionId = ref<string | null>(null);
let generation = 0;

async function load(): Promise<void> {
  const currentGeneration = ++generation;
  const api = window.maomaoxiezuo?.bookPlotFusion;
  if (!api) {
    failed.value = true;
    return;
  }
  loading.value = true;
  failed.value = false;
  try {
    const result = await api.listLegacySessions();
    if (currentGeneration !== generation) return;
    sessions.value = result.sessions;
  } catch {
    if (currentGeneration === generation) failed.value = true;
  } finally {
    if (currentGeneration === generation) loading.value = false;
  }
}

async function migrate(session: PlotFusionSessionSummary): Promise<void> {
  const api = window.maomaoxiezuo?.bookPlotFusion;
  if (!api || migratingSessionId.value) return;
  migratingSessionId.value = session.sessionId;
  try {
    const result = await api.migrateLegacySession({
      sessionId: session.sessionId,
      projectType: props.projectType,
      title: session.title,
      genre: props.genre
    });
    sessions.value = sessions.value.filter(
      ({ sessionId }) => sessionId !== session.sessionId
    );
    uiMessage.success(t("legacyMigrated"));
    emit("migrated", result.book);
  } catch {
    uiMessage.error(t("legacyMigrationFailed"));
  } finally {
    migratingSessionId.value = null;
  }
}

watch(
  () => props.open,
  (open) => {
    if (open) void load();
    else generation++;
  },
  { immediate: true }
);
</script>

<template>
  <section class="fusion-legacy-picker" :aria-label="t('legacySessionsTitle')">
    <button
      v-if="sessions.length || loading || failed"
      class="fusion-legacy-picker-toggle"
      type="button"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{
        loading
          ? t("legacySessionsLoading")
          : t("importLegacySessions", { count: sessions.length })
      }}
    </button>
    <p v-if="failed" class="fusion-legacy-picker-error" role="status">
      {{ t("legacyLoadFailed") }}
      <button type="button" @click="load">{{ t("retry") }}</button>
    </p>
    <div v-if="expanded && sessions.length" class="fusion-legacy-picker-list">
      <button
        v-for="session in sessions"
        :key="session.sessionId"
        class="fusion-legacy-picker-item"
        type="button"
        :disabled="migratingSessionId !== null"
        @click="migrate(session)"
      >
        <strong>{{ session.title }}</strong>
        <small>
          {{ session.blockCount }} {{ t("blocks") }} · {{ session.turnCount }}
          {{ t("legacyTurns") }}
        </small>
      </button>
    </div>
  </section>
</template>

<style scoped>
.fusion-legacy-picker {
  display: grid;
  gap: 7px;
  margin: 0 0 12px;
}
.fusion-legacy-picker-toggle,
.fusion-legacy-picker-item,
.fusion-legacy-picker-error button {
  min-height: 30px;
  padding: 6px 10px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 7px;
  color: var(--text-secondary);
  background: var(--surface-main);
  cursor: pointer;
}
.fusion-legacy-picker-toggle {
  justify-self: start;
}
.fusion-legacy-picker-toggle:hover,
.fusion-legacy-picker-toggle:focus-visible,
.fusion-legacy-picker-item:hover,
.fusion-legacy-picker-item:focus-visible {
  border-color: var(--accent);
  outline: none;
}
.fusion-legacy-picker-list {
  display: grid;
  max-height: 150px;
  gap: 5px;
  overflow: auto;
  padding: 2px;
}
.fusion-legacy-picker-item {
  display: grid;
  gap: 3px;
  text-align: left;
}
.fusion-legacy-picker-item strong {
  color: var(--text-primary);
}
.fusion-legacy-picker-item small,
.fusion-legacy-picker-error {
  color: var(--text-tertiary);
  font-size: 11px;
}
.fusion-legacy-picker-error {
  margin: 0;
}
.fusion-legacy-picker-item:disabled {
  opacity: 0.58;
  cursor: wait;
}
</style>
