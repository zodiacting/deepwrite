<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { FusionStory } from "@maomaoxiezuo/contracts/renderer";
import type { IncubatorSeed } from "../composables/fusionIncubatorContext";
import { factoryT as t } from "../i18n/fusionFactory";
import { storyT as s } from "../i18n/fusionStories";
const props = defineProps<{
  stories: FusionStory[];
  local: boolean;
  locked?: boolean;
}>();
const emit = defineEmits<{
  use: [seed: IncubatorSeed];
  proof: [card: string];
  change: [];
  selectStory: [title: string];
}>();
const genre = ref(""),
  index = ref(0);
const genres = computed(() => [
  "",
  ...new Set(props.stories.map((story) => story.genre))
]);
const options = computed(() =>
  props.stories.filter((story) => !genre.value || story.genre === genre.value)
);
const current = computed(() => options.value[index.value]);
watch(
  () => props.stories,
  () => {
    if (!genres.value.includes(genre.value)) genre.value = "";
    if (index.value >= options.value.length) index.value = 0;
  }
);
watch(current, () => emit("change"));
watch(
  current,
  (story) => {
    if (story) emit("selectStory", story.title);
  },
  { immediate: true }
);
function turn(step: number) {
  index.value =
    (index.value + step + options.value.length) % options.value.length;
}
const routeRows = computed(() => {
  const route = current.value?.route;
  return route
    ? [
        ...route.volumes.map((text, i) => ({
          label: s("volume", { n: i + 1 }),
          text
        })),
        ...(["growth", "plant", "payoff", "ending"] as const).map((key) => ({
          label: s(key),
          text: route[key]
        }))
      ]
    : [];
});
const proofKeys = ["middle", "late", "prior", "tail"] as const;
function useStory() {
  const story = current.value;
  if (!story || props.locked) return;
  const { title, genre, hook, synopsis, emotion, chapters, strands } = story;
  emit("use", {
    title,
    genre,
    hook,
    synopsis,
    opening: hook,
    conflict: emotion,
    arc: [
      ...chapters.map((c, i) => `${s("chapter", { n: i + 1 })} · ${c}`),
      ...routeRows.value.map((r) => `${r.label} · ${r.text}`)
    ].join("\n"),
    elements: strands
      .map(
        (r, i) =>
          `${s("source", { n: i + 1 })} · ${r.motive}${r.pivot}\n${s("adapt")}：${r.adapt}` +
          (story.route ? `\n${s("move")}：${story.route.moves[i]}` : "")
      )
      .join("\n\n")
  });
}
</script>
<template>
  <div class="fr-row fr-filters">
    <button
      v-for="item in genres"
      :key="item"
      :aria-pressed="genre === item"
      :disabled="locked"
      @click="
        genre = item;
        index = 0;
      "
    >
      {{ item || t("all") }}
    </button>
  </div>
  <template v-if="current">
    <div class="fr-scene fr-story">
      <div class="fr-row">
        <b>{{
          s(current.route ? "longGenre" : "genre", { genre: current.genre })
        }}</b
        ><span>{{ index + 1 }} / {{ options.length }}</span>
      </div>
      <h3 aria-live="polite">{{ current.title }}</h3>
      <p>{{ current.hook }}</p>
      <div class="fr-row">
        <button class="fr-primary primary" :disabled="locked" @click="useStory">
          {{ s(local ? "try" : "use") }}
        </button>
        <button :disabled="locked || options.length < 2" @click="turn(1)">
          {{ t("next") }}
        </button>
        <button :disabled="locked || options.length < 2" @click="turn(-1)">
          {{ t("previous") }}
        </button>
      </div>
    </div>
    <div class="fr-summary">
      <strong>{{ s("synopsis") }}</strong>
      <p>{{ current.synopsis }}</p>
      <strong>{{ s("emotion") }}</strong>
      <p>{{ current.emotion }}</p>
    </div>
    <details class="fr-chapters">
      <summary>{{ s("chapters") }}</summary>
      <div class="fr-summary">
        <template v-for="(chapter, i) in current.chapters" :key="i"
          ><strong>{{ s("chapter", { n: i + 1 }) }}</strong>
          <p>{{ chapter }}</p></template
        >
      </div>
    </details>
    <details v-if="current.route" class="fr-route" :key="current.title">
      <summary>{{ s("route") }}</summary>
      <div class="fr-summary">
        <template v-for="row in routeRows" :key="row.label"
          ><strong>{{ row.label }}</strong>
          <p>{{ row.text }}</p></template
        >
      </div>
    </details>
    <div class="fr-row">
      <h3>{{ s("sources") }}</h3>
      <small>{{ s(current.route ? "longIntro" : "intro") }}</small>
    </div>
    <div class="fr-split fr-strands">
      <div v-for="(strand, i) in current.strands" :key="i">
        <small>{{ s("source", { n: i + 1 }) }} · {{ s("take") }}</small>
        <p>{{ strand.motive }}{{ strand.pivot }}</p>
        <b>{{ s("adapt") }}</b>
        <p>{{ strand.adapt }}</p>
        <template v-if="current.route"
          ><b>{{ s("move") }}</b>
          <p>{{ current.route.moves[i] }}</p></template
        >
        <button
          v-if="local"
          @click="emit('proof', `story-${stories.indexOf(current)}-${i}`)"
        >
          {{ t("proof") }}
        </button>
        <div class="fr-row" v-if="local && current.route">
          <button
            v-for="key in proofKeys"
            :key="key"
            @click="
              emit('proof', `story-${stories.indexOf(current)}-${i}-${key}`)
            "
          >
            {{ s(key) }}
          </button>
        </div>
      </div>
    </div>
  </template>
</template>
<style src="./FusionStories.css"></style>
