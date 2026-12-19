<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { entriesFor } from "../utils/fusionLineup";
import { episodeFor, playedAt } from "../utils/fusionEpisodes";
import { bridgeLabel, chapterPace } from "../utils/fusionRuns";
import { trackFor, type ChapterBook } from "../utils/fusionChapters";
import type { reviewLineup } from "../utils/fusionLineupReview";
const props = defineProps<{
  v: ChapterBook;
  steps: ReturnType<typeof reviewLineup>["steps"];
}>();
const emit = defineEmits<{ open: [arc: number] }>();
const batches = computed(() => trackFor(props.v)?.batches ?? []);
function rounds(n: number) {
  return batches.value.filter((b) => b.arc === n);
}
// A position is a suggestion for a connection, not evidence that it worked.
const threads = computed(() =>
  props.steps.flatMap(({ n, weave, relationship }) => {
    if (weave ? weave.beat !== 1 : !relationship) return [];
    const bridge = props.v.plan.units[n - 1]!.bridge!;
    const { label, focus, people } = episodeFor(bridge)!;
    return [
      {
        n,
        arcs: weave?.arcs ?? [n],
        book: entriesFor(bridge.book)[0]!.title,
        label,
        people,
        focus
      }
    ];
  })
);
const joins = computed(() =>
  props.steps.flatMap(({ n, weave }) =>
    weave?.relay ? [{ from: weave.relay, to: n }] : []
  )
);
const selectedJoin = ref<number>();
const join = computed(
  () =>
    joins.value.find((j) => j.to === selectedJoin.value) ??
    [...joins.value]
      .reverse()
      .find((j) => rounds(j.to).length || rounds(j.from).length) ??
    joins.value[0]
);
function stop(n: number) {
  const end = rounds(n).at(-1);
  if (end?.closes)
    return t("weaveReceipt", { a: n, n: end.chapters.at(-1)!.n });
  if (end) return t("weavePendingEnd", { a: n, n: end.chapters.at(-1)!.n });
  return t("arcNumber", { n });
}
// Compare the new cast, not an inferred sentiment score. A closed round may
// follow the actual turn by several chapters. Never pass off the last chapter
// of an unfinished arc as a witnessed change.
function changes(arcs: number[]) {
  return arcs.flatMap((arc, index) => {
    const draft = props.v.story.units[arc - 1]!;
    const rows = rounds(arc);
    const played =
      arcs.length > 1 &&
      playedAt(
        { arcs, beat: index + 1 },
        chapterPace(props.v.plan, arc).rounds,
        rows
      );
    const recorded = arcs.length === 1 ? rows : played ? [played] : [];
    if (recorded.length)
      return recorded.map((b) => {
        const chapter = b.chapters.at(-1)!;
        return {
          arc,
          tag: t("bondChapter", { n: chapter.n }),
          scene: chapter.action,
          result: chapter.result,
          ties: b.ledger.ties === chapter.result ? "" : b.ledger.ties
        };
      });
    return [
      {
        arc,
        tag: arc < props.v.start ? t("weaveOmitted") : t("weavePlan"),
        scene: draft.scene,
        result: draft.payoff,
        ties: ""
      }
    ];
  });
}
const comparison = computed(() => {
  if (!join.value) return [];
  return [join.value.from, join.value.to].map((n) => {
    const draft = props.v.story.units[n - 1]!;
    const end = rounds(n).at(-1);
    const chapter = end?.chapters.at(-1);
    return {
      n,
      source: bridgeLabel(props.v.plan.units[n - 1]!.bridge!),
      status: chapter
        ? t(end?.closes ? "weaveEnd" : "weavePartial")
        : n < props.v.start
          ? t("weaveOmitted")
          : t("weavePlan"),
      action: chapter?.action ?? draft.scene,
      result: chapter?.result ?? draft.payoff,
      ties: end?.ledger.ties
    };
  });
});
</script>
<template>
  <div v-if="threads.length" class="lu-turn-test lu-weave-map">
    <b>{{ t("weaveMap") }}</b>
    <small>{{ t("weaveMapHelp") }}</small>
    <div v-for="line in threads" :key="line.n" class="lu-weave-row">
      <div>
        <b v-if="line.focus">{{
          t("mixTitle", { book: line.book, term: line.focus })
        }}</b>
        <b v-else-if="line.people"
          >《{{ line.book }}》 ·
          {{ t("bondNames", { a: line.people[0], b: line.people[1] }) }}</b
        >
        <b v-else>《{{ line.book }}》</b> · {{ line.label }}
      </div>
      <div class="choices lu-shortcuts">
        <button v-for="n in line.arcs" :key="n" @click="emit('open', n)">
          {{ stop(n) }}
        </button>
      </div>
      <details class="lu-bond-check" v-if="line.people">
        <summary>{{ t("bondCheck") }}</summary>
        <small>{{ t("bondCheckHint") }}</small>
        <div
          v-for="(row, j) in changes(line.arcs)"
          :key="j"
          class="lu-suggestion"
        >
          <b>{{ t("arcNumber", { n: row.arc }) }} · {{ row.tag }}</b>
          <div>{{ row.scene }} {{ row.result }}</div>
          <small v-if="row.ties">{{ t("bondAtTime") }} · {{ row.ties }}</small>
        </div>
      </details>
    </div>
    <details v-if="join" class="lu-linked">
      <summary>{{ t("weaveJoins", { n: joins.length }) }}</summary>
      <small>{{ t("weaveJoinHelp") }}</small>
      <div class="choices lu-shortcuts">
        <button
          v-for="j in joins"
          :key="j.to"
          :aria-pressed="j.to === join.to"
          @click="selectedJoin = j.to"
        >
          {{ t("weaveRoute", { arcs: `${j.from} → ${j.to}` }) }}
        </button>
      </div>
      <div v-if="steps[join.to - 1]?.connection" class="lu-suggestion">
        <b>{{ t("mixExample") }}</b> {{ steps[join.to - 1]?.connection }}
      </div>
      <div class="lu-pair-cards" aria-live="polite">
        <article v-for="row in comparison" :key="row.n">
          <small>{{ row.source }}</small>
          <div class="choices lu-shortcuts">
            <button @click="emit('open', row.n)">{{ stop(row.n) }}</button>
            <b>{{ row.status }}</b>
          </div>
          <div>{{ row.action }}</div>
          <strong>{{ row.result }}</strong>
          <small v-if="row.ties">{{ t("ties") }} · {{ row.ties }}</small>
        </article>
      </div>
    </details>
  </div>
</template>
