<script setup lang="ts">
import { computed, ref } from "vue";
import { sourceT as t } from "../i18n/fusionSources";
import {
  editions,
  openingDevice,
  openingDevices,
  setOpeningDevice,
  type Lineup
} from "../utils/fusionLineup";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{ plan: Lineup; locked: boolean }>();
const picks = computed(() =>
  props.plan.units.flatMap((unit, i) => {
    const choice = openingDevice(props.plan.book, unit.device);
    return choice ? [{ unit, choice, n: i + 1 }] : [];
  })
);
const choices = computed(() =>
  editions.flatMap(({ workId }) =>
    picks.value.some((p) => p.choice.entry.workId === workId)
      ? []
      : openingDevices(props.plan.book, workId)
  )
);
const steps = computed(() =>
  props.plan.units.flatMap((u, i) =>
    u.device || u.onlyMove
      ? []
      : [{ value: u.id, label: `${t("openStep", { n: i + 1 })} · ${u.gain}` }]
  )
);
const preview = ref(""),
  step = ref<number>();
const item = computed(
  () => choices.value.find((c) => c.key === preview.value) ?? choices.value[0]
);
const target = computed(
  () =>
    props.plan.units.find(
      (u) => u.id === step.value && !u.device && !u.onlyMove
    ) ?? props.plan.units.find((u) => u.id === steps.value[0]?.value)
);
const picker = ref<HTMLDetailsElement>();
function add() {
  if (props.locked || !target.value || !item.value) return;
  if (setOpeningDevice(props.plan, target.value, item.value.key)) {
    step.value = undefined;
    preview.value = "";
    if (picker.value) picker.value.open = false;
  }
}
</script>
<template>
  <div class="fo-devices">
    <article
      v-for="{ unit, choice, n } in picks"
      :key="unit.id"
      class="fo-borrow"
    >
      <div class="choices">
        <b>{{ t("deviceUsed", { n, words: choice.label }) }}</b>
        <button
          type="button"
          :disabled="locked"
          @click="!locked && setOpeningDevice(plan, unit)"
        >
          {{ t("deviceRemove") }}
        </button>
      </div>
      <details>
        <summary>
          《{{ choice.entry.title }}》 · {{ choice.entry.chapter }}
        </summary>
        <blockquote>{{ t("openClip") }} · {{ choice.entry.quote }}</blockquote>
        <p>{{ t("deviceIdea") }}{{ choice.idea }}</p>
      </details>
    </article>
    <details v-if="item && target" class="fo-example" ref="picker">
      <summary>{{ t(picks.length ? "deviceMore" : "devicePick") }}</summary>
      <small>{{ t("deviceHelp") }}</small>
      <div class="choices">
        <button
          type="button"
          v-for="d in choices"
          :key="d.key"
          :disabled="locked"
          :aria-pressed="item.key === d.key"
          @click="preview = d.key"
        >
          {{ d.label }}
        </button>
      </div>
      <div :key="item.key" aria-live="polite">
        <p>{{ t("deviceIdea") }}{{ item.idea }}</p>
        <small>{{ t("deviceWords", { words: item.terms.join("、") }) }}</small>
        <details>
          <summary>
            {{ t("openClip") }} · 《{{ item.entry.title }}》
            {{ item.entry.chapter }}
          </summary>
          <blockquote>{{ item.entry.quote }}</blockquote>
        </details>
      </div>
      <div class="choices">
        <b>{{ t("deviceWhere") }}</b>
        <PopupSelect
          :options="steps"
          :model-value="target.id"
          :accessible-label="t('deviceWhere')"
          :disabled="locked"
          @update:model-value="step = Number($event)"
        />
        <button type="button" class="new" :disabled="locked" @click="add">
          {{ t("deviceAdd") }}
        </button>
      </div>
    </details>
  </div>
</template>
<style scoped>
.fo-devices details {
  line-height: 1.65;
}
.fo-devices summary {
  cursor: pointer;
  color: var(--accent);
}
.fo-devices .fo-example,
.fo-devices .fo-borrow {
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--accent-soft);
}
.fo-devices .popup-select {
  flex: 1 1 170px;
  min-width: 0;
}
.fo-devices .choices {
  margin: 6px 0;
}
.fo-devices button[aria-pressed="true"] {
  color: var(--accent);
  border-color: var(--accent);
  background: var(--surface-muted);
}
.fo-devices .fo-borrow {
  margin-bottom: 6px;
}
</style>
