<script setup lang="ts">
import { computed, ref } from "vue";
import { sourceT } from "../i18n/fusionSources";
import { lineT as t } from "../i18n/fusionLineup";
import {
  currentLandings,
  landingContext,
  landingTargets
} from "../utils/fusionLandings";
import {
  entryTitle,
  openingPair,
  unitTitle,
  type outline
} from "../utils/fusionLineup";
import { bridgeLabel, pairSource, routeFor } from "../utils/fusionRuns";
import { episodeFor } from "../utils/fusionEpisodes";
import { trackFor, type ChapterBook } from "../utils/fusionChapters";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  v: ChapterBook;
  steps: ReturnType<typeof outline>;
  locked: boolean;
  canRewrite: boolean;
  hasRewrite: boolean;
}>();
const emit = defineEmits<{
  beats: [arc: number];
  locate: [arc: number, edit?: boolean];
  rewrite: [arc: number, kind: "play" | "bridge"];
}>();
const selected = ref<string>();
const picks = computed(() => {
  const v = props.v;
  const excerpts = currentLandings(v.story);
  const batches = trackFor(v)?.batches ?? [];
  return landingTargets(props.steps).map(({ n, kind }) => {
    const step = props.steps[n - 1]!,
      unit = v.plan.units[n - 1]!;
    const move = kind === "bridge" ? unit.bridge : undefined;
    const source = move
      ? bridgeLabel(move)
      : `《${unit.entry.title}》${unit.entry.chapter.split(" ")[0]}`;
    const entry = move ? pairSource(move) : unit.entry;
    const episode = episodeFor(move);
    const excerpt = excerpts.find((x) => x.n === n && x.kind === kind);
    const { chapters, range, endings } = landingContext(batches, { n, kind });
    const route =
      move && !episode && !entry
        ? routeFor(move.book).find((r) => r.to === move.to)
        : undefined;
    // A keyword hint has no reviewed passage. Do not substitute a nearby quote.
    const sources = entry
      ? [entry]
      : episode
        ? episode.steps.filter((_, i) => !move?.weave || i + 1 === move.weave)
        : route && route.move === move?.move
          ? route.steps
          : route?.scenes.filter((s) => s.move === move?.move);
    const label = move
      ? (episode?.label ?? (entry ? entryTitle(entry) : move.move))
      : unitTitle(v.plan, unit) || step.play;
    return {
      n,
      kind,
      source,
      sources,
      scenes: move && !move.weave ? episode?.steps.length : undefined,
      excerpt,
      chapters,
      tactic: step[kind],
      value: `${n}:${kind}`,
      passage: v.story.units[n - 1]!,
      range,
      endings,
      span: range
        ? t("landingRange", { a: range.first, b: range.last })
        : undefined,
      title: `${t("arcNumber", { n })} · ${label}`
    };
  });
});
const current = computed(
  () =>
    picks.value.find((p) => p.value === selected.value) ?? picks.value.at(-1)
);
// Compare decisions in the selected NEW version. A receipt locates text;
// it cannot prove that the second choice actually depended on the first.
const chain = computed(() => {
  const duo = openingPair(props.v.plan);
  return duo?.active
    ? picks.value.filter(
        (p) => p.kind === "play" && duo.slots.some((s) => s.n === p.n)
      )
    : [];
});
const options = computed(() =>
  picks.value.map((p) => ({
    value: p.value,
    label: p.title,
    description: [
      p.span,
      t(p.excerpt ? "landingLocated" : "landingNotLocated"),
      p.source
    ]
      .filter(Boolean)
      .join(" · ")
  }))
);
const outlined = computed(
  () => new Set(picks.value.filter((p) => p.range).map((p) => p.n)).size
);
</script>
<template>
  <details
    v-if="current"
    class="lu-turn-test lu-landings"
    :open="picks.length <= 3"
  >
    <summary>
      <strong>{{ t("landingTitle") }}</strong> ·
      {{ t("landingCount", { m: picks.length }) }}
      <template v-if="outlined">
        · {{ t("landingOutlined", { n: outlined }) }}</template
      >
    </summary>
    <div v-if="chain.length > 1" class="lu-landing-body fo-compare">
      <b>{{ sourceT("duoCheck") }}</b>
      <div v-for="p in chain" :key="p.value">
        <small
          >{{ t("arcNumber", { n: p.n }) }} · {{ p.source }} ·
          {{ p.tactic }}</small
        >
        <div>
          {{ p.excerpt?.action ?? p.passage.scene }} →
          {{ p.excerpt?.result ?? p.passage.payoff }}
        </div>
      </div>
      <small>{{ sourceT("duoJudge") }}</small>
    </div>
    <div v-if="picks.length > 1" class="choices lu-shortcuts">
      <PopupSelect
        v-if="picks.length > 4"
        :model-value="current.value"
        :options="options"
        :accessible-label="t('landingSelect')"
        @update:model-value="selected = String($event)"
      />
      <template v-else>
        <button
          v-for="(item, i) of picks"
          :key="item.value"
          :aria-pressed="item === current"
          :title="item.title"
          @click="selected = item.value"
        >
          {{ t("landingIndex", { i: i + 1, n: item.n }) }}
        </button>
      </template>
    </div>
    <div
      :key="`${v.start}:${current.value}`"
      class="lu-landing-body"
      aria-live="polite"
    >
      <b v-if="picks.length <= 4">{{ current.title }}</b>
      <b v-if="current.span"
        >{{ current.span
        }}<template v-if="!current.range?.closed">
          · {{ t("weavePartial") }}</template
        ></b
      >
      <small v-else-if="current.n < v.start">{{ t("weaveOmitted") }}</small>
      <details class="lu-landing-source">
        <summary>
          {{ t(current.sources?.length ? "landingSource" : "pairDraft") }} ·
          {{ current.source }}
        </summary>
        <div>{{ t("beatExample") }} · {{ current.tactic }}</div>
        <template v-for="(source, index) of current.sources" :key="index">
          <small>{{ source.chapter }}</small>
          <blockquote>{{ source.quote }}</blockquote>
        </template>
      </details>
      <template v-if="current.excerpt">
        <div>
          <b>{{ t("landingAction") }}</b> {{ current.excerpt.action }}
        </div>
        <div>
          <b>{{ t("landingResult") }}</b> {{ current.excerpt.result }}
        </div>
      </template>
      <template v-else>
        <small>{{ t("landingMissing") }}</small>
        <div>{{ current.passage.scene }} {{ current.passage.payoff }}</div>
      </template>
      <details v-if="current.chapters.length" class="lu-landing-chapters">
        <summary>
          {{ t("landingChapters", { n: current.chapters.length }) }}
        </summary>
        <div v-for="c in current.chapters" :key="c.n">
          <b>{{ t("ch", { n: c.n }) }}</b> · {{ c.action }} →
          {{ c.result }}
        </div>
      </details>
      <details v-else-if="current.endings.length" class="lu-landing-rounds">
        <summary>{{ t("landingNoChapter") }}</summary>
        <div v-for="c in current.endings" :key="c.n">
          <b>{{ t("traceAt", { n: c.n }) }}</b> {{ c.action }} → {{ c.result }}
        </div>
      </details>
      <small>{{ t("landingCheck") }}</small>
    </div>
    <div class="choices lu-shortcuts">
      <button v-if="current.scenes" @click="emit('beats', current.n)">
        {{ t("beatCompare", { n: current.scenes }) }}
      </button>
      <button v-else @click="emit('locate', current.n)">
        {{ t("rewriteGo", { n: current.n }) }}
      </button>
      <button
        :disabled="locked || hasRewrite"
        @click="emit('locate', current.n, true)"
      >
        {{ t("editArc") }}
      </button>
      <button
        v-if="canRewrite"
        :disabled="locked || hasRewrite"
        @click="emit('rewrite', current.n, current.kind)"
      >
        {{ t("landingRewrite") }}
      </button>
    </div>
    <small v-if="hasRewrite">{{ t("landingInProgress") }}</small>
  </details>
</template>
<style scoped>
.lu-landings {
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.55;
  & summary {
    cursor: pointer;
  }
  & .choices {
    justify-content: flex-start;
    margin-block: 6px;
  }
  & .popup-select {
    min-width: 0;
    width: 100%;
    max-width: 100%;
  }
  & .lu-landing-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 5px;
  }
  & .lu-landing-body b {
    color: var(--text-primary);
    margin-inline-end: 4px;
  }
  & blockquote {
    margin: 6px 0;
    padding-inline-start: 10px;
    border-inline-start: 2px solid var(--theme-line);
  }
}
</style>
