<script setup lang="ts">
import { plannedBeats } from "../utils/fusionBeatPlan";
import { computed } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { sourceT } from "../i18n/fusionSources";
import type { Episode } from "../utils/fusionCases";
import type { ChapterBatch } from "../utils/fusionChapters";
import type { LineupStory } from "../utils/fusionLineupReview";
const props = defineProps<{
  episode: Episode;
  scene?: string | undefined;
  batches?: ChapterBatch[];
  arcs?: number[] | undefined;
  preview?: boolean;
  showQuotes?: boolean;
  story?: LineupStory;
  start?: number;
  played?: (ChapterBatch | undefined)[] | undefined;
}>();
// Each name was verified against a short exact passage in the source build.
// Render text nodes, not highlighted HTML; preserve repeated mentions and spaces.
function pieces(quote: string) {
  const terms: string[] =
    props.episode.people ?? (props.episode.focus ? [props.episode.focus] : []);
  return terms
    .reduce(
      (parts, term) =>
        parts.flatMap((s) =>
          s.split(term).flatMap((part, j) => (j ? [term, part] : [part]))
        ),
      [quote]
    )
    .filter(Boolean)
    .map((text) => ({ text, hit: terms.includes(text) }));
}
const beats = computed(() =>
  props.scene && !props.arcs
    ? plannedBeats(
        props.scene,
        props.episode.steps.length,
        props.episode.steps.map((s) => s.act).join("→")
      )
    : undefined
);
const rows = computed(() =>
  props.episode.steps.map((s, i) => {
    const arc = props.arcs?.[i];
    const b = props.batches?.find((batch) =>
      props.arcs?.length
        ? batch.arc === arc && batch.closes
        : batch.part === i + 1
    );
    const hit = !arc
      ? b?.landings?.find((x) => x.kind === "bridge")
      : undefined;
    const act = props.played?.[i]?.chapters.at(-1);
    return {
      s,
      bits: pieces(s.quote),
      arc,
      b,
      hit,
      act,
      plan: arc ? props.story?.units[arc - 1] : undefined,
      // A choice may happen before the round's last chapter. The ledger
      // below remains the actual ending, not the projected outcome.
      choice: hit ?? act ?? b?.chapters.at(-1)
    };
  })
);
const opening = computed(() => rows.value[0]?.choice);
const middle = computed(
  () => rows.value[Math.floor(rows.value.length / 2)]?.choice
);
const ending = computed(() => rows.value.at(-1)?.choice);
</script>
<template>
  <div class="lu-episode-steps">
    <div v-if="!beats || batches?.length" class="lu-turn-test">
      <template v-if="episode.thread && !beats">
        <div v-if="episode.people">
          <strong>{{
            t("bondNames", { a: episode.people[0], b: episode.people[1] })
          }}</strong>
          <small> · {{ t("bondSource") }}</small>
        </div>
        <div v-else-if="episode.focus">
          <strong>{{ t("clueTitle", { term: episode.focus }) }}</strong>
          <small> · {{ t("clueHelp") }}</small>
        </div>
        <div>
          <b>{{ t("threadAim") }}</b> {{ episode.thread }}
        </div>
        <small v-if="!episode.focus && !episode.people">{{
          t("threadDisclaimer")
        }}</small>
      </template>
      <div
        v-if="!beats && (!episode.thread || episode.people || batches?.length)"
      >
        <b>{{ t("turnTest") }}</b> {{ episode.check }}
      </div>
      <template v-if="opening && ending && rows.every((r) => r.b)">
        <div>
          <b>{{ t("turnStart", { n: opening.n }) }}</b> {{ opening.action }}
          {{ opening.result }}
        </div>
        <div v-if="episode.thread && middle">
          <b>{{ t("threadMid", { n: middle.n }) }}</b> {{ middle.action }}
          {{ middle.result }}
        </div>
        <div>
          <b>{{ t("turnEnd", { n: ending.n }) }}</b> {{ ending.action }}
          {{ ending.result }}
        </div>
        <small>{{ t("turnCompare") }}</small>
      </template>
      <div v-else-if="batches?.length">
        <small>{{ t("episodeCheck") }}</small>
      </div>
    </div>
    <small v-if="scene !== undefined && !arcs && !beats">{{
      t("beatMissing", { n: episode.steps.length })
    }}</small>
    <article
      v-for="({ s, b, arc, plan, act, bits, hit }, i) in rows"
      :key="s.n"
    >
      <div v-if="s.skipped" class="lu-gap">
        <small>{{ t("threadGap", { n: s.skipped }) }}</small>
      </div>
      <b class="sf-tone"
        >{{ t("episodeScene", { n: i + 1 })
        }}<template v-if="arc">
          ·
          {{
            preview
              ? t("weaveProposed", { a: arc })
              : t("arcNumber", { n: arc })
          }}</template
        ></b
      >
      <details :open="showQuotes">
        <summary>
          {{ s.chapter.split(" ")[0] }} · {{ s.event }} · {{ t("pairQuote") }}
        </summary>
        <small
          >{{ s.chapter }} ·
          {{
            sourceT("range", {
              start: s.start + 1,
              end: s.start + [...s.quote].length
            })
          }}</small
        >
        <blockquote>
          <template v-for="({ text, hit }, part) in bits" :key="part"
            ><strong v-if="hit" class="sf-tone">{{ text }}</strong
            ><template v-else>{{ text }}</template></template
          >
        </blockquote>
      </details>
      <small v-if="!beats">{{ t("beatExample") }} · {{ s.act }}</small>
      <details v-else>
        <summary>{{ t("beatExample") }}</summary>
        <small>{{ s.act }}</small>
      </details>
      <div v-if="beats" class="lu-weave-plan">
        <b>{{ t("beatPlan") }}</b> · {{ beats[i] }}
      </div>
      <div
        v-if="hit && hit.n !== b?.chapters.at(-1)?.n"
        class="lu-actual lu-weave-cue"
      >
        <b>{{ t("beatHit", { n: hit.n }) }}</b> · {{ hit.action }} →
        {{ hit.result }}
      </div>
      <div v-if="plan" class="lu-weave-plan">
        <small>{{ t("weavePlan") }}</small> · {{ plan.scene }} {{ plan.payoff }}
      </div>
      <div
        v-if="act && act.n !== b?.chapters.at(-1)?.n"
        class="lu-actual lu-weave-cue"
      >
        <b>{{ t("weavePlayed", { n: act.n }) }}</b> · {{ act.action }}
        {{ act.result }}
      </div>
      <div v-if="b" class="lu-actual">
        <b>{{
          t("episodeActual", { a: b.chapters[0]!.n, b: b.chapters.at(-1)!.n })
        }}</b>
        <template v-if="hit && hit.n === b.chapters.at(-1)?.n">
          · {{ t("beatHit", { n: hit.n }) }}</template
        >
        · {{ b.chapters.at(-1)!.action }} {{ b.chapters.at(-1)!.result }}
        <div>{{ t("ties") }} · {{ b.ledger.ties }}</div>
        <template v-if="episode.thread">
          <div>{{ t("assets") }} · {{ b.ledger.assets }}</div>
          <div>{{ t("owed") }} · {{ b.ledger.owed }}</div>
        </template>
        <small>{{ t("hookNext") }} · {{ b.chapters.at(-1)!.hook }}</small>
      </div>
      <small v-else-if="act">{{ t("weaveWaiting") }}</small>
      <small v-else-if="batches">{{
        arc && start && arc < start
          ? t("weaveSkipped", { arcs: arc })
          : t(arc ? "weaveMissing" : "episodePending")
      }}</small>
    </article>
  </div>
</template>
