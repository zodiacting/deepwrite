<script setup lang="ts">
import { ref } from "vue";
import { sourceT as t } from "../i18n/fusionSources";
import type { LineupStory } from "../utils/fusionLineupReview";

defineProps<{ story: LineupStory; disabled: boolean; revised: boolean }>();
const emit = defineEmits<{ edit: [n: number] }>();
// A reading copy of the current plan only. Do not cache it, reconstruct
// events from the sources, or show outline and proposal as one history.
const expanded = ref(false);
</script>
<template>
  <details
    class="fo-read"
    @toggle="expanded = ($event.target as HTMLDetailsElement).open"
  >
    <summary>{{ t("openLinkRead") }}</summary>
    <template v-if="expanded">
      <small>{{ t("openReadHint") }}</small>
      <div v-for="u in story.units" :key="u.n" :data-read-arc="u.n">
        <b v-if="revised && u.n === 3">{{ t("openThirdRead") }}</b>
        <p>
          {{ u.setup }} {{ u.scene }} {{ u.payoff }}
          <button type="button" :disabled="disabled" @click="emit('edit', u.n)">
            {{ t("openHere", { n: u.n }) }}
          </button>
        </p>
      </div>
      <b>{{ t("openFuture") }}</b>
      <p>{{ story.next }}</p>
    </template>
  </details>
</template>
<style scoped>
.fo-read {
  margin: 0 0 8px;
  & summary {
    cursor: pointer;
    color: var(--accent);
  }
  & [data-read-arc] {
    max-width: 46em;
    margin-block: 14px;
    & button {
      color: var(--accent);
      font-size: 0.92em;
      min-height: 0;
      padding: 2px 4px;
      margin: 0;
    }
  }
  & p {
    margin: 4px 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.9;
  }
}
</style>
