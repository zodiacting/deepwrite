<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import {
  appendBridge,
  appendedAt,
  routeFor,
  targetFor,
  runMoves,
  bridgeLabel
} from "../utils/fusionRuns";
import {
  editions,
  maxUnits,
  unitTitle,
  type Lineup
} from "../utils/fusionLineup";
import FusionEpisodeGuide from "./FusionEpisodeGuide.vue";
import { episodesForBook } from "../utils/fusionEpisodes";
import FusionPairGuide from "./FusionPairGuide.vue";
import { playbooks } from "../utils/fusionPlaybooks";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{ plan: Lineup; locked: boolean }>();
const emit = defineEmits<{ added: [id: number] }>();
const view = ref<"single" | "pair" | "episode" | "thread">("single");
const reference = ref(props.plan.book);
const sources = editions.map((b) => ({ value: b.workId, label: b.title }));
const episodes = computed(() => episodesForBook(reference.value));
const threads = computed(() => episodes.value.filter((e) => e.thread));
const sequences = computed(() => episodes.value.filter((e) => !e.thread));
const routes = computed(() => routeFor(reference.value));
const reviewed = computed(() =>
  routes.value.flatMap((r, i) =>
    r.technique
      ? [
          {
            i,
            label: r.technique,
            tag: t(
              r.extra === "tail"
                ? "tailMove"
                : r.extra === "interval"
                  ? "middleMove"
                  : "growMove"
            )
          }
        ]
      : []
  )
);
const start = computed(() => {
  const first = routes.value.findIndex(
    (r) =>
      r.move &&
      !r.extra &&
      (reference.value !== props.plan.book ||
        targetFor(props.plan, r.slot) >= 0)
  );
  if (first >= 0) return first;
  const linked = routes.value.findIndex((r) => r.steps?.length);
  if (linked >= 0) return linked;
  return Math.max(
    0,
    routes.value.findIndex((r) => r.to - r.from >= 3 && r.scenes.length)
  );
});
const active = ref(start.value);
const destination = ref<number>();
watch(reference, () => {
  active.value = start.value;
});
const row = computed(() => routes.value[active.value]);
function select(i: number) {
  active.value = i;
}
// Keep the chosen destination when another arc moves; never assign a
// postscript to the last milestone merely because they share a source slot.
watch(
  row,
  (r) => {
    if (reference.value !== props.plan.book) return;
    const index = r && !r.coda && !r.extra ? targetFor(props.plan, r.slot) : -1;
    destination.value = props.plan.units[index]?.id;
  },
  { immediate: true }
);
const selected = computed(() => {
  const index = props.plan.units.findIndex(
    (u) =>
      !u.onlyMove &&
      !u.bridge?.pair &&
      !u.bridge?.episode &&
      u.id === destination.value
  );
  return index >= 0
    ? index
    : props.plan.units.findIndex(
        (u) => !u.onlyMove && !u.bridge?.pair && !u.bridge?.episode
      );
});
const unit = computed(() => props.plan.units[selected.value]);
const added = computed(() =>
  row.value ? appendedAt(props.plan, reference.value, row.value.to) : -1
);
function append() {
  if (props.locked || !row.value) return;
  const id =
    props.plan.units[added.value]?.id ??
    appendBridge(props.plan, reference.value, row.value.to);
  if (id !== undefined) emit("added", id);
}
const options = computed(() =>
  routes.value.map((r, value) => ({
    value,
    label:
      (r.steps?.length
        ? `${r.steps[0]!.chapter.split(" ")[0]} → ${r.steps.at(-1)!.chapter.split(" ")[0]}`
        : r.range) +
      " · " +
      (r.steps
        ? t("traced")
        : r.scenes.length
          ? t("only")
          : r.hints.map((x) => x.term).join(" / ") || t("auto")),
    description:
      r.technique ?? r.scenes.at(-1)?.event ?? r.hints[0]?.chapter ?? r.range
  }))
);
const targets = computed(() =>
  props.plan.units
    .map((u, value) => ({
      value,
      label:
        t("arcNumber", { n: value + 1 }) +
        " · " +
        (unitTitle(props.plan, u) || t("newPlot"))
    }))
    .filter(
      (o) =>
        !props.plan.units[o.value]!.onlyMove &&
        !props.plan.units[o.value]!.bridge?.pair &&
        !props.plan.units[o.value]!.bridge?.episode
    )
);
const moves = computed(() => (row.value ? runMoves(row.value) : []));
function used(move: string) {
  const b = unit.value?.bridge;
  return (
    b?.book === reference.value && b.to === row.value?.to && b.move === move
  );
}
function apply(move: string) {
  const u = unit.value;
  if (!u || u.bridge?.pair || u.bridge?.episode || props.locked || !row.value)
    return;
  if (used(move)) delete u.bridge;
  else u.bridge = { book: reference.value, to: row.value.to, move };
}
</script>
<template>
  <details class="lu-runs" v-if="row">
    <summary>{{ t("seeRuns") }}</summary>
    <div class="sf-stack">
      <div class="choices">
        <b>{{ t("fromBook") }}</b
        ><PopupSelect
          :model-value="reference"
          :options="sources"
          :accessible-label="t('fromBook')"
          :disabled="locked"
          @update:model-value="reference = String($event)"
        />
      </div>
      <div class="choices lu-shortcuts">
        <button
          :aria-pressed="view === 'single'"
          :disabled="locked"
          @click="view = 'single'"
        >
          {{ t("oneTab") }}
        </button>
        <button
          :aria-pressed="view === 'pair'"
          :disabled="locked"
          @click="view = 'pair'"
        >
          {{ t("pairTab", { n: playbooks[reference]!.pairs.length }) }}
        </button>
        <button
          :aria-pressed="view === 'episode'"
          :disabled="locked"
          @click="view = 'episode'"
        >
          {{ t("episodeTab", { n: sequences.length }) }}
        </button>
        <button
          v-if="threads.length"
          :aria-pressed="view === 'thread'"
          :disabled="locked"
          @click="view = 'thread'"
        >
          {{ t("threadTab", { n: threads.length }) }}
        </button>
      </div>
      <FusionPairGuide
        v-if="view === 'pair'"
        :key="reference"
        :plan="plan"
        :book="reference"
        :locked="locked"
        @added="emit('added', $event)"
      />
      <FusionEpisodeGuide
        v-else-if="view === 'episode' || view === 'thread'"
        :key="reference + view"
        :rows="view === 'thread' ? threads : sequences"
        :plan="plan"
        :book="reference"
        :locked="locked"
        @added="emit('added', $event)"
      />
      <template v-else>
        <small>{{ t("runNote") }}</small>
        <template v-if="reviewed.length">
          <b>{{ t("readMoves", { n: reviewed.length }) }}</b>
          <div class="choices lu-shortcuts">
            <button
              v-for="r in reviewed"
              :key="r.i"
              :aria-pressed="r.i === active"
              :disabled="locked"
              @click="select(r.i)"
            >
              {{ r.tag }} · {{ r.label }}
            </button>
          </div>
        </template>
        <small>{{ t("allRuns", { n: routes.length }) }}</small>
        <div class="choices">
          <button :disabled="!active || locked" @click="select(active - 1)">
            {{ t("prevRun") }}
          </button>
          <PopupSelect
            :disabled="locked"
            :accessible-label="t('runSection')"
            :options="options"
            :model-value="active"
            @update:model-value="select(Number($event))"
          />
          <button
            :disabled="active >= routes.length - 1 || locked"
            @click="select(active + 1)"
          >
            {{ t("nextRun") }}
          </button>
        </div>
        <b v-if="row.technique">{{ row.technique }}</b>
        <b v-else>{{
          t(row.coda ? "runTail" : "runTo", { name: row.label })
        }}</b>
        <template v-if="row.steps?.length || row.scenes.length">
          <small>{{ t(row.steps ? "traceNote" : "evidence") }}</small>
          <details v-for="s in row.steps ?? row.scenes" :key="s.chapter">
            <summary>{{ s.chapter.split(" ")[0] }} · {{ s.event }}</summary>
            <small>{{ s.chapter }}</small>
            <blockquote>{{ s.quote }}</blockquote>
          </details>
        </template>
        <details v-if="row.move && row.links?.length">
          <summary>{{ t("linkSource") }}</summary>
          <div v-for="s of row.links" :key="s.chapter">
            {{ s.chapter }} · {{ s.event }}<q>{{ s.quote }}</q>
          </div>
        </details>
        <template v-if="row.move">
          <div>
            <b>{{ t("tryMove") }} · </b>{{ row.move }}
          </div>
          <button
            v-if="added >= 0 || plan.units.length < maxUnits"
            class="lu-append"
            :disabled="locked"
            @click="append"
          >
            {{
              added >= 0
                ? t("seeAdded", { n: added + 1 })
                : t("newArc", { n: plan.units.length + 1 })
            }}
          </button>
          <small v-if="plan.units.length >= maxUnits && added < 0">{{
            t("noSpace", { n: maxUnits })
          }}</small>
          <small v-else>{{ t("moveNote") }}</small>
        </template>
        <details v-if="row.hints.length">
          <summary>{{ t("otherMoves") }}</summary>
          <small>{{ t("autoNote") }}</small>
          <div v-for="h of row.hints" :key="h.move">
            {{ t("termHits", { name: h.chapter, word: h.term, n: h.hits }) }}
          </div>
        </details>
        <template v-if="moves.length && unit">
          <b>{{ t("chooseBridge") }}</b>
          <PopupSelect
            :accessible-label="t('toArc')"
            :options="targets"
            :model-value="selected"
            :disabled="locked"
            @update:model-value="destination = plan.units[Number($event)]?.id"
          />
          <small>{{ t("bridgeRule") }}</small>
          <div v-if="unit.bridge" class="choices">
            <small
              >{{ t("activeBridge") }} · {{ bridgeLabel(unit.bridge) }} ·
              {{ unit.bridge.move }}</small
            ><button :disabled="locked" @click="delete unit.bridge">
              {{ t("unbridge") }}
            </button>
          </div>
          <button
            class="lu-way"
            v-for="move in moves"
            :key="move"
            :disabled="locked"
            :aria-pressed="used(move)"
            @click="apply(move)"
          >
            {{
              t(
                used(move)
                  ? "usedBridge"
                  : unit.bridge
                    ? "switchBridge"
                    : "useBridge",
                { n: selected + 1 }
              )
            }}
            ·
            <template
              v-if="
                move !== row.move && !row.scenes.some((s) => s.move === move)
              "
              >{{ t("signalMove") }} · </template
            >{{ move }}
          </button>
        </template>
        <small v-else-if="!moves.length">{{ t("emptyRun") }}</small>
      </template>
    </div>
  </details>
</template>
