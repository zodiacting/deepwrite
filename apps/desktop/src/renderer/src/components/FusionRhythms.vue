<script setup lang="ts">
import { computed, ref } from "vue";
import type { FusionStory } from "@maomaoxiezuo/contracts/renderer";
import type { IncubatorSeed } from "../composables/fusionIncubatorContext";
import { storyT as s } from "../i18n/fusionStories";
const props = defineProps<{
  stories?: FusionStory[] | undefined;
  initial?: string | undefined;
  rhythms: number[][];
  locked?: boolean;
}>();
const emit = defineEmits<{ use: [seed: IncubatorSeed] }>();
const offset = ref(0);
const title = ref(props.initial);
const story = computed(
  () =>
    props.stories?.find((row) => row.title === title.value) ??
    props.stories?.[0]
);
const roles = [
  "beat0",
  "beat1",
  "beat2",
  "beat3",
  "beat4",
  "beat5",
  "beat6",
  "beat7",
  "beat8",
  "beat9",
  "beat10",
  "beat11"
] as const;
const phases = ["act0", "act1", "act2", "act3", "act4", "act5"] as const;
// Each source has two turns. Pick a different pair of functions whenever possible.
const steps = computed(() => {
  const pool = props.rhythms.map(
    (_, i) => (i + offset.value) % props.rhythms.length
  );
  // A lead book may have a repeated beat in one pair. Try the other phase
  // assignments before accepting a repeat. Small pools still get a fallback.
  let chosen: number[] = [],
    best = -1;
  for (let lead = 0; lead < 3; lead++) {
    const candidate: number[] = [],
      seen = new Set<number>();
    for (let n = 0; n < 3; n++) {
      const i = (lead + n) % 3;
      const pair = (book: number) => [
        props.rhythms[book]![i]!,
        props.rhythms[book]![i + 3]!
      ];
      const options = n
        ? pool.filter((b) => !candidate.includes(b))
        : [pool[0]!];
      const gain = (book: number) => new Set([...seen, ...pair(book)]).size;
      const book = options.reduce((a, b) => (gain(b) > gain(a) ? b : a));
      candidate[i] = book;
      for (const role of pair(book)) seen.add(role);
    }
    if (seen.size > best) {
      chosen = candidate;
      best = seen.size;
    }
    if (best === 6) break;
  }
  return phases.map((phase, i) => {
    const book = chosen[i % 3]!;
    return {
      label: s(phase),
      source: s("source", { n: book + 1 }),
      text: s(roles[props.rhythms[book]![i]!]!)
    };
  });
});
function use() {
  if (props.locked) return;
  const lines = steps.value.map((r) => `${r.label} · ${r.text}`);
  emit("use", {
    title: story.value?.title ?? s("remix"),
    ...(story.value
      ? {
          genre: story.value.genre,
          opening: story.value.hook,
          synopsis: story.value.synopsis
        }
      : {}),
    elements: story.value
      ? [s("rewrite"), ...story.value.strands.map((r) => r.adapt)].join("\n")
      : s("guide"),
    hook: story.value?.hook ?? steps.value[0]!.text,
    conflict: steps.value[2]!.text,
    arc: lines.join("\n")
  });
}
</script>
<template>
  <div class="fr-scene">
    <div class="fr-row" v-if="story && stories">
      <label
        >{{ s("choose") }}
        <select
          :value="story.title"
          :disabled="locked"
          @change="title = ($event.target as HTMLSelectElement).value"
        >
          <option v-for="item in stories" :key="item.title" :value="item.title">
            {{ item.genre }} · {{ item.title }}
          </option>
        </select>
      </label>
    </div>
    <p v-if="story">{{ story.hook }}</p>
    <h3 v-else>{{ s("remix") }}</h3>
    <p>{{ s("guide") }}</p>
    <div class="fr-row">
      <button :disabled="locked" class="fr-primary primary" @click="use">
        {{ s("useRhythm") }}</button
      ><button
        :disabled="locked"
        @click="offset = (offset + 1) % rhythms.length"
      >
        {{ s("reroll") }}
      </button>
    </div>
  </div>
  <div class="fr-summary fr-beats" aria-live="polite">
    <template v-for="step in steps" :key="step.label"
      ><strong>{{ step.label }} · {{ step.source }}</strong>
      <p>{{ step.text }}</p></template
    >
  </div>
</template>

<style scoped>
.fr-scene {
  min-width: 0;
  contain: inline-size;
}
.fr-scene label {
  min-width: 0;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  max-width: 100%;
  color: var(--fr-ink);
  font-weight: 550;
}
.fr-scene select {
  width: min(100%, 30rem);
  box-sizing: border-box;
  max-width: 100%;
  min-width: 0;
  color: var(--text-primary);
  background: var(--surface-main);
  border: 1px solid var(--theme-line-soft);
  border-radius: 6px;
  padding: 6px;
  font: inherit;
}
</style>
