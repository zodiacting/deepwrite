<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import type { Lineup } from "../utils/fusionLineup";
import {
  relationshipsFor,
  relationshipLayout,
  addRelationship,
  removeRelationship
} from "../utils/fusionRelationships";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{ plan: Lineup; locked: boolean }>();
const emit = defineEmits<{ locate: [id: number] }>();
const open = ref(false);
const picked = ref("");
const options = computed(() => relationshipsFor(props.plan));
const choice = computed(
  () =>
    options.value.find((p) => p.book === picked.value) ??
    options.value.find((p) => p.used) ??
    options.value[0]
);
const layout = computed(
  () => choice.value && relationshipLayout(props.plan, choice.value.book)
);
const labels = computed(() =>
  options.value.map(({ book, title, e, used }) => ({
    value: book,
    label: `${book === props.plan.book ? t("bondHere") + " · " : ""}《${title}》`,
    description: `${used ? t("bondUsed") + " · " : ""}${e.label}`
  }))
);
const used = computed(() => options.value.filter((p) => p.used).length);
function remove() {
  if (props.locked || !choice.value) return;
  picked.value = choice.value.book;
  removeRelationship(props.plan, picked.value);
}
function apply() {
  if (!props.locked && choice.value && layout.value)
    addRelationship(props.plan, choice.value.book, layout.value.arcs);
}
</script>
<template>
  <details
    v-if="choice && layout"
    class="lu-companion lu-bond"
    @toggle="open = ($event.target as HTMLDetailsElement).open"
  >
    <summary>
      <b>{{ t(layout.occupied ? "bondUsed" : "bondOffer") }}</b>
      {{ choice.e.label }}
    </summary>
    <div v-if="open" class="lu-mix-card">
      <template v-if="labels.length > 1">
        <small>{{ t("bondPick") }}</small>
        <PopupSelect
          :model-value="choice.book"
          :options="labels"
          :accessible-label="t('bondPick')"
          wrap-descriptions
          @update:model-value="picked = String($event)"
        />
      </template>
      <small v-if="used" role="status">{{ t("bondCount", { n: used }) }}</small>
      <div class="choices lu-shortcuts">
        <template v-if="layout.occupied">
          <button
            :disabled="locked"
            @click="emit('locate', layout.occupied.id)"
          >
            {{ t("weaveGo", { arcs: layout.arcs.join(" → ") }) }}
          </button>
          <button
            v-if="!layout.occupied.onlyMove"
            class="lu-bond-remove"
            :disabled="locked"
            @click="remove"
          >
            {{ t("bondRemove") }}
          </button>
        </template>
        <template v-else-if="layout.arcs.length">
          <small v-if="layout.arcs.length === 1">{{ t("bondShort") }}</small>
          <button class="lu-bond-add" :disabled="locked" @click="apply">
            {{
              layout.arcs.length === 1
                ? t("bondTogether", { n: layout.arcs[0]! })
                : t("bondAdd", { arcs: layout.arcs.join(" → ") })
            }}
          </button>
          <small>{{ t("mixHint") }}</small>
        </template>
        <small v-else>{{ t("bondNoRoom") }}</small>
      </div>
      <FusionEpisodeSteps
        :key="choice.book"
        :episode="choice.e"
        :arcs="layout.arcs.length > 1 ? layout.arcs : undefined"
        :preview="!layout.occupied"
        show-quotes
      />
    </div>
  </details>
</template>
