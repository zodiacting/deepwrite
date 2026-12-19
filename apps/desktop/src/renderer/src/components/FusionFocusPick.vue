<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import type { Lineup } from "../utils/fusionLineup";
import {
  episodesForBook,
  episodeAt,
  placeWeave,
  clearWeave,
  weaveAt,
  spreadArcs
} from "../utils/fusionEpisodes";
import FusionRelationshipPick from "./FusionRelationshipPick.vue";
import FusionCompanionPick from "./FusionCompanionPick.vue";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
const props = defineProps<{ plan: Lineup; locked: boolean }>();
const emit = defineEmits<{ locate: [id: number] }>();
const open = ref(false);
const clue = computed(() =>
  episodesForBook(props.plan.book).find((e) => e.focus)
);
const index = computed(() =>
  clue.value ? episodeAt(props.plan, props.plan.book, clue.value.to) : -1
);
const slot = computed(() => props.plan.units[index.value]);
const woven = computed(() => weaveAt(props.plan.units, index.value));
const arcs = computed(
  () =>
    woven.value?.arcs ??
    (clue.value && !slot.value
      ? spreadArcs(props.plan, clue.value.steps.length)
      : [])
);
// A preview is never an edit. A concentrated or appended arc is managed
// by its own editor; the shortcut cannot remove user notes or a whole arc.
function apply() {
  if (props.locked || slot.value || !clue.value) return;
  placeWeave(props.plan, props.plan.book, clue.value.to);
}
function remove() {
  const b = slot.value?.bridge;
  if (!props.locked && b?.weave) clearWeave(props.plan, b);
}
</script>
<template>
  <div v-if="clue?.focus" class="lu-focus-pick">
    <div class="choices lu-shortcuts">
      <small>{{ t("clueOption") }}</small
      ><strong>{{ clue.label }}</strong>
      <button class="new" :aria-expanded="open" @click="open = !open">
        {{
          open
            ? t("clueHide")
            : t("clueRead", { term: clue.focus, n: clue.steps.length })
        }}
      </button>
      <template v-if="slot">
        <button :disabled="locked" @click="emit('locate', slot.id)">
          {{
            woven
              ? t("weaveGo", { arcs: arcs.join(" → ") })
              : t("episodeGo", { n: index + 1 })
          }}
        </button>
        <button v-if="woven" :disabled="locked" @click="remove">
          {{ t("clueRemove") }}
        </button>
      </template>
      <button
        v-else-if="arcs.length"
        class="lu-focus-add"
        :disabled="locked"
        @click="apply"
      >
        {{ t("clueSpread", { arcs: arcs.join(" → ") }) }}
      </button>
      <small v-else>{{ t("clueFull") }}</small>
    </div>
    <FusionEpisodeSteps
      v-if="open"
      :episode="clue"
      :preview="!slot"
      :arcs="arcs"
      show-quotes
    />
    <FusionCompanionPick
      :plan="plan"
      :locked="locked"
      @locate="emit('locate', $event)"
    />
    <FusionRelationshipPick
      :plan="plan"
      :locked="locked"
      @locate="emit('locate', $event)"
    />
  </div>
</template>
