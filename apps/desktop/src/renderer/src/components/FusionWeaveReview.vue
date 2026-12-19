<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { episodeFor, weaveAt, playedAt } from "../utils/fusionEpisodes";
import { trackFor, type ChapterBook } from "../utils/fusionChapters";
import { bridgeLabel, chapterPace } from "../utils/fusionRuns";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
const props = defineProps<{ v: ChapterBook; arc: number }>();
const bridge = computed(() => props.v.plan.units[props.arc - 1]!.bridge!);
const weave = computed(() => weaveAt(props.v.plan.units, props.arc - 1));
const episode = computed(() => episodeFor(bridge.value));
const batches = computed(
  () =>
    trackFor(props.v)?.batches.filter((b) =>
      weave.value?.arcs.includes(b.arc)
    ) ?? []
);
const relay = computed(() => {
  const arc = weave.value?.relay;
  if (!arc) return;
  const actual = trackFor(props.v)
    ?.batches.find((b) => b.arc === arc && b.closes)
    ?.chapters.at(-1);
  return {
    label: actual
      ? t("weaveReceipt", { a: arc, n: actual.n })
      : arc < props.v.start
        ? t("weaveOmitted")
        : t("weavePlan"),
    result: actual?.result ?? props.v.story.units[arc - 1]!.payoff
  };
});
const played = computed(() =>
  weave.value?.arcs.map((arc, i) =>
    playedAt(
      { arcs: weave.value!.arcs, beat: i + 1 },
      chapterPace(props.v.plan, arc).rounds,
      batches.value.filter((b) => b.arc === arc)
    )
  )
);
const open = ref(false);
</script>
<template>
  <details
    class="lu-episode-review lu-weave-review"
    v-if="episode && weave"
    @toggle="open = ($event.target as HTMLDetailsElement).open"
  >
    <summary>
      {{
        t("weaveProgress", {
          p: batches.filter((b) => b.closes).length,
          m: weave.arcs.length
        })
      }}
      · {{ episode.label }} ·
      {{ t("weaveRoute", { arcs: weave.arcs.join(" → ") }) }}
    </summary>
    <template v-if="open">
      <small
        >{{ bridgeLabel(bridge) }} ·
        {{
          t("weaveHere", { a: arc, p: weave.beat, m: weave.arcs.length })
        }}</small
      >
      <div v-if="weave.relay && relay">
        {{ t("weaveLink", { a: weave.relay }) }}
        <div>
          <small>{{ relay.label }} · {{ relay.result }}</small>
        </div>
      </div>
      <FusionEpisodeSteps
        :episode="episode"
        :batches="batches"
        :arcs="weave.arcs"
        :start="v.start"
        :story="v.story"
        :played="played"
      />
    </template>
  </details>
</template>
