<script setup lang="ts">
import PopupSelect, {
  type PopupSelectValue
} from "../../components/PopupSelect.vue";
import { STUDIO_SCENE_EXAMPLES } from "@maomaoxiezuo/contracts/renderer";
import { computed, ref, watch } from "vue";
import type { AdaptationProduction } from "@maomaoxiezuo/contracts/renderer";
import { adaptationGuideT as t } from "./labels";
const props = defineProps<{
  current: AdaptationProduction;
  disabled: boolean;
  original: boolean;
}>();
const emit = defineEmits<{ save: [settings: AdaptationProduction] }>();
const options = {
  mode: ["auto", "motion", "narrated", "live"],
  format: ["studio", "classic"]
} as const;
const draft = ref({ ...props.current });
function choose<K extends keyof typeof options>(
  key: K,
  value: PopupSelectValue
) {
  if (options[key].some((option) => option === value))
    draft.value[key] = value as AdaptationProduction[K];
}
watch(
  () => props.current,
  (current) => {
    draft.value = { ...current };
  }
);
const changed = computed(() =>
  (Object.keys(options) as (keyof AdaptationProduction)[]).some(
    (key) => draft.value[key] !== props.current[key]
  )
);
</script>
<template>
  <details class="adaptation-production">
    <summary>
      {{ t("production") }} ·
      {{
        t(original && current.mode === "auto" ? "originalAuto" : current.mode)
      }}
      · {{ t(current.format) }}
    </summary>
    <label v-for="(choices, key) in options" :key="key"
      >{{ t(key) }}
      <PopupSelect
        :model-value="draft[key]"
        :accessible-label="t(key)"
        :options="
          choices.map((value) => ({
            value,
            label: t(original && value === 'auto' ? 'originalAuto' : value)
          }))
        "
        :disabled="disabled"
        size="small"
        @change="choose(key, $event)"
      />
    </label>
    <p v-if="!original">{{ t("commercialHelp") }}</p>
    <template v-if="draft.format === 'studio'">
      <p>{{ t("studioExamplesHelp") }}</p>
      <details v-for="example in STUDIO_SCENE_EXAMPLES" :key="example.key">
        <summary>{{ t(example.key) }}</summary>
        <pre>{{ example.body }}</pre>
      </details>
    </template>
    <pre v-else>{{ t("classicExample") }}</pre>
    <p v-if="changed">{{ t("settingsHelp") }}</p>
    <button
      type="button"
      :disabled="disabled || !changed"
      @click="emit('save', { ...draft, strategy: 'commercial' })"
    >
      {{ t("saveSettings") }}
    </button>
  </details>
</template>
