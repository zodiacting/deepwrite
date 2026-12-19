<script setup lang="ts">
import { computed } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import type { LineupController } from "../composables/useFusionLineup";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{ state: LineupController; locked: boolean }>();
const part = computed(() => props.state.range!);
const options = computed(() =>
  props.state.ranges
    .map(({ volume, from, to, chapters, seed }, value) => ({
      value,
      label: chapters
        ? t("partOutline", { a: chapters.first, b: chapters.last })
        : t("partNoOutline", {
            span: from === to ? String(from) : `${from}–${to}`
          }),
      description: [
        (chapters ||
          from !== 1 ||
          to !== props.state.version?.plan.units.length) &&
          t("partArc", {
            span: from === to ? String(from) : `${from}–${to}`,
            vol: volume
          }),
        chapters && !chapters.closes && t("partNotDone"),
        props.state.version?.story.units[from - 1]?.scene.slice(0, 36) ||
          seed.hook
      ]
        .filter(Boolean)
        .join(" · ")
    }))
    .reverse()
);
</script>
<template>
  <div class="lu-turn-test lu-transfer">
    <label
      >{{ t("rangeSelect") }}
      <PopupSelect
        :model-value="state.ranges.indexOf(part)"
        :options="options"
        :disabled="locked"
        :accessible-label="t('rangeSelect')"
        @update:model-value="state.rangeIndex = Number($event)"
      />
    </label>
    <small>{{
      state.track
        ? state.version!.start > 1
          ? t("partTrial", { n: state.version!.start })
          : t("partHelp")
        : t("partPlan")
    }}</small>
    <details :key="state.index + ':' + state.ranges.indexOf(part)">
      <summary>{{ t("partPreview") }}</summary>
      <div class="output">
        {{
          [
            part.seed.title,
            part.seed.genre,
            part.seed.synopsis,
            part.seed.hook,
            part.seed.elements,
            part.seed.arc,
            part.seed.opening
          ]
            .filter(Boolean)
            .join("\n\n")
        }}
      </div>
    </details>
  </div>
</template>
<style scoped>
.lu-transfer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  overflow-wrap: anywhere;
  & label {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  & .popup-select {
    min-width: 0;
    max-width: 100%;
    flex: 1 1 220px;
  }
  & .output {
    max-height: 35vh;
    overflow: auto;
    white-space: pre-wrap;
  }
}
</style>
