<script setup lang="ts">
import { computed } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { transformationT as t } from "./labels";
import {
  sourceKey,
  useLongBookTransformationStore
} from "./useLongBookTransformation";

const store = useLongBookTransformationStore();
const sourceOptions = computed(() =>
  store.sources.map((item) => ({
    value: sourceKey(item.source),
    label: item.title,
    description: `${t(item.source.kind === "decomposition" ? "sourceDecomposition" : item.source.kind === "long" ? "sourceLong" : "sourceImported")} · ${t("sourceDetail", { chapters: item.chapterCount, characters: item.characterCount })}`
  }))
);
const kindOptions = computed(() => [
  { value: "screenplay_adaptation", label: t("screenplay") },
  { value: "condensation", label: t("condensation") }
]);
const screenplayOptions = computed(() => [
  { value: "short_drama", label: t("shortDrama") },
  { value: "television", label: t("television") },
  { value: "film", label: t("film") }
]);
const fidelityOptions = computed(() => [
  { value: "faithful", label: t("faithful") },
  { value: "balanced", label: t("balanced") },
  { value: "free", label: t("free") }
]);
function setKind(value: string | number) {
  if (value === "screenplay_adaptation" || value === "condensation")
    store.kind = value;
}
</script>
<template>
  <section class="analysis-card transformation-card" :aria-label="t('source')">
    <h2>{{ t("source") }}</h2>
    <p v-if="!store.sources.length" class="transformation-muted">
      {{ t("noSources") }}
    </p>
    <PopupSelect
      v-else
      :model-value="store.sourceId"
      :options="sourceOptions"
      :accessible-label="t('chooseSource')"
      :placeholder="t('chooseSource')"
      :disabled="store.busy"
      @update:model-value="store.selectSource(String($event))"
    />
    <p class="transformation-note">{{ t("sourceProtection") }}</p>
  </section>
  <section class="analysis-card transformation-card" :aria-label="t('task')">
    <h2>{{ t("task") }}</h2>
    <div class="transformation-grid">
      <label class="transformation-field">
        <span>{{ t("task") }}</span>
        <PopupSelect
          :model-value="store.kind"
          :options="kindOptions"
          :accessible-label="t('task')"
          @update:model-value="setKind"
        />
      </label>
      <label class="transformation-field">
        <span>{{ t("outputTitle") }}</span>
        <input v-model="store.targetTitle" maxlength="256" />
      </label>
      <label class="transformation-field">
        <span>{{ t("targetCount") }}</span>
        <input
          v-model.number="store.targetUnits"
          type="number"
          min="1"
          max="10000"
          step="1"
        />
      </label>
      <label class="transformation-field">
        <span>{{ t("targetLength") }}</span>
        <input
          v-model.number="store.targetCharacters"
          type="number"
          min="1"
          max="50000000"
          step="1000"
        />
      </label>
      <label
        v-if="store.kind === 'screenplay_adaptation'"
        class="transformation-field"
      >
        <span>{{ t("episodeMinutes") }}</span>
        <input
          v-model.number="store.episodeMinutes"
          type="number"
          min="0.1"
          max="180"
          step="0.5"
        />
      </label>
      <label
        v-if="store.kind === 'screenplay_adaptation'"
        class="transformation-field"
      >
        <span>{{ t("format") }}</span>
        <PopupSelect
          :model-value="store.screenplayFormat"
          :options="screenplayOptions"
          :accessible-label="t('format')"
          @update:model-value="
            store.screenplayFormat = $event as typeof store.screenplayFormat
          "
        />
      </label>
      <label class="transformation-field">
        <span>{{ t("fidelity") }}</span>
        <PopupSelect
          :model-value="store.fidelity"
          :options="fidelityOptions"
          :accessible-label="t('fidelity')"
          @update:model-value="store.fidelity = $event as typeof store.fidelity"
        />
      </label>
    </div>
    <label class="transformation-field">
      <span>{{ t("brief") }}</span>
      <textarea
        v-model="store.brief"
        rows="4"
        maxlength="8000"
        :placeholder="t('briefPlaceholder')"
      />
    </label>
    <div class="transformation-grid">
      <label class="transformation-field">
        <span>{{ t("preserveCharacters") }}</span>
        <textarea
          v-model="store.preserveCharacters"
          rows="3"
          :placeholder="t('preserveCharactersPlaceholder')"
        />
      </label>
      <label class="transformation-field">
        <span>{{ t("preservePlotLines") }}</span>
        <textarea
          v-model="store.preservePlotLines"
          rows="3"
          :placeholder="t('preservePlotLinesPlaceholder')"
        />
      </label>
    </div>
    <p class="transformation-muted">{{ t("scopeHint") }}</p>
    <p class="transformation-muted">
      {{ t("estimate", { count: store.targetUnits }) }}
    </p>
    <div class="transformation-actions">
      <button
        type="button"
        class="analysis-primary-button"
        :disabled="
          store.busy ||
          !store.source ||
          !store.modelId ||
          !store.targetTitle.trim()
        "
        @click="store.protect(() => store.create())"
      >
        {{ store.saving ? t("running") : t("start") }}
      </button>
    </div>
  </section>
</template>
