<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import {
  earlierScenes,
  sceneRecord,
  type ChapterBatch
} from "../utils/fusionChapters";
import type { LineupStory } from "../utils/fusionLineupReview";
import type { outline } from "../utils/fusionLineup";
import { rewriteScopes } from "../utils/fusionRewrite";
const props = defineProps<{
  step: ReturnType<typeof outline>[number];
  story: LineupStory;
  batches: ChapterBatch[];
  start: number;
  round?: boolean;
  canJoin?: boolean;
}>();
defineEmits<{ join: [scope: "growth" | "join"] }>();
const open = ref(false);
// A paired tactic already has its own panel in the story, but not in the round.
const earlier = computed(() =>
  earlierScenes(props.step, props.story, props.batches).filter(
    (r) => props.round || r.arc !== props.step.priorArc
  )
);
const numbers = computed(() =>
  earlier.value.map((r) => r.arc).sort((a, b) => a - b)
);
const rows = computed(() => [
  ...earlier.value,
  sceneRecord(
    props.story,
    props.step.n,
    props.batches.filter((b) => b.arc === props.step.n).at(-1)
  )
]);
const join = computed(() => {
  if (!props.canJoin) return undefined;
  const scopes = rewriteScopes(props.step);
  const arcs = scopes.growth ?? scopes.join;
  // A weave's relay can be a different arc than the growth link shown here.
  if (
    arcs &&
    arcs.length === numbers.value.length + 1 &&
    numbers.value.every((n) => arcs.includes(n))
  )
    return {
      scope: scopes.growth ? ("growth" as const) : ("join" as const),
      label: arcs.join(t("rewriteSep"))
    };
  return undefined;
});
const chapters = computed(() =>
  props.batches
    .filter((b) => rows.value.some((r) => r.arc === b.arc))
    .flatMap((b) => b.chapters.map((c) => ({ arc: b.arc, chapter: c })))
);
</script>
<template>
  <details
    v-if="earlier.length"
    class="lu-trace"
    @toggle="open = ($event.target as HTMLDetailsElement).open"
  >
    <summary>
      {{ t("trace", { from: numbers.join(t("rewriteSep")), to: step.n }) }}
    </summary>
    <template v-if="open">
      <div class="lu-pair-cards">
        <article v-for="r in rows" :key="r.arc" :data-growth-arc="r.arc">
          <b
            >{{ t("arcNumber", { n: r.arc }) }} ·
            {{
              r.n
                ? t(r.closed ? "traceAt" : "traceOpen", { n: r.n })
                : r.arc < start
                  ? t("weaveOmitted")
                  : t("tracePending")
            }}</b
          >
          <small
            v-if="r.arc === step.callback?.from && !step.uses.includes(r.arc)"
            >{{ t("traceEcho") }}</small
          >
          <small v-if="r.arc === step.handoff?.from">{{
            t("insetTrace")
          }}</small>
          <template v-if="r.n">
            <span>{{ r.action }}</span>
            <strong>{{ r.actual }}</strong>
            <small>{{ t("traceAssets") }} · {{ r.assets }}</small>
            <details class="lu-trace-more">
              <summary>{{ t("traceMore") }}</summary>
              <p>{{ t("ties") }} · {{ r.ties }}</p>
              <p>{{ t("owed") }} · {{ r.owed }}</p>
              <b>{{ t("weavePlan") }}</b>
              <p>{{ r.choice }} → {{ r.earned }}</p>
              <template v-for="{ arc, chapter: c } in chapters" :key="c.n">
                <p v-if="arc === r.arc && c.n !== r.n">
                  {{ t("traceChapter", { n: c.n }) }} · {{ c.action }} →
                  {{ c.result }}
                </p>
              </template>
            </details>
          </template>
          <template v-else>
            <span>{{ r.choice }}</span>
            <small>{{ t("traceAim") }} · {{ r.earned }}</small>
          </template>
        </article>
      </div>
      <div class="choices">
        <small>{{ t("pairQuestion") }}</small>
        <button
          v-if="join"
          type="button"
          class="new"
          @click="$emit('join', join.scope)"
        >
          {{ t("traceJoin", { arcs: join.label }) }}
        </button>
      </div>
    </template>
  </details>
</template>
