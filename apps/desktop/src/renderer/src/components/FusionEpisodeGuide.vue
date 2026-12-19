<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { unitTitle, maxUnits, type Lineup } from "../utils/fusionLineup";
import { matchesEpisode, type Episode } from "../utils/fusionCases";
import {
  episodeAt,
  placeWeave,
  spreadArcs,
  weaveAt
} from "../utils/fusionEpisodes";
import { placeEpisode } from "../utils/fusionRuns";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  book: string;
  plan: Lineup;
  locked: boolean;
  rows: Episode[];
}>();
const emit = defineEmits<{ added: [id: number] }>();
const selected = ref<number>(),
  destination = ref<number>();
// The last source chapter, not a position in the filtered list, identifies a choice.
const query = ref("");
const matches = computed(() => {
  const term = query.value.trim().toLowerCase();
  if (!term) return props.rows;
  return props.rows.filter((e) => matchesEpisode(e, term));
});
const row = computed(
  () =>
    (matches.value.find((e) => e.to === selected.value) ?? matches.value[0])!
);
const units = computed(() => props.plan.units);
const index = computed(() => episodeAt(props.plan, props.book, row.value.to));
const woven = computed(() => weaveAt(units.value, index.value));
const suggested = computed(() =>
  row.value.thread && index.value < 0
    ? spreadArcs(props.plan, row.value.steps.length)
    : []
);
function spread() {
  if (props.locked) return;
  const id = placeWeave(props.plan, props.book, row.value.to);
  if (id !== undefined) emit("added", id);
}
const available = computed(() =>
  units.value.flatMap((u, i) =>
    u.onlyMove || u.bridge
      ? []
      : [
          {
            index: i,
            value: u.id,
            label: `${t("arcNumber", { n: i + 1 })} · ${unitTitle(props.plan, u) || t("newPlot")}`
          }
        ]
  )
);
const target = computed(
  () =>
    available.value.find((r) => r.value === destination.value) ??
    available.value[0]
);
function place(at?: number) {
  if (props.locked) return;
  const id =
    units.value[index.value]?.id ??
    placeEpisode(props.plan, props.book, row.value.to, at);
  if (id !== undefined) emit("added", id);
}
</script>
<template>
  <div class="sf-stack lu-episode">
    <label v-if="rows.length > 6">
      <small>{{ t("episodeSearch") }}</small>
      <input
        type="search"
        v-model="query"
        name="episode-search"
        maxlength="64"
        :disabled="locked"
        :placeholder="
          t('episodeSearchHint', {
            example: rows[0]!.steps[0]!.chapter.split(' ')[0]!
          })
        "
      />
    </label>
    <small v-if="!row" role="status">{{ t("episodeNone") }}</small>
    <template v-else>
      <div class="choices lu-shortcuts">
        <button
          v-for="e of matches"
          :key="e.to"
          :aria-pressed="row.to === e.to"
          :disabled="locked"
          @click="selected = e.to"
        >
          {{ e.label }}
        </button>
      </div>
      <small>{{
        t(row.thread ? "threadIntro" : "episodeIntro", { n: row.steps.length })
      }}</small>
      <button
        v-if="index >= 0"
        class="lu-append"
        :disabled="locked"
        @click="place()"
      >
        {{
          woven
            ? t("weaveGo", { arcs: woven.arcs.join(" → ") })
            : t("episodeGo", { n: index + 1 })
        }}
      </button>
      <template v-else>
        <template v-if="row.thread">
          <template v-if="suggested.length">
            <small>{{ t("weavePreview") }}</small>
            <button
              type="button"
              class="lu-append lu-spread"
              :disabled="locked"
              @click="spread"
            >
              {{ t("weaveApply", { arcs: suggested.join(" → ") }) }}
            </button>
            <small>{{ t("weaveSoon") }}</small>
          </template>
          <small v-else>{{
            t("weaveBusy", { n: row.steps.length, free: available.length })
          }}</small>
          <b v-if="target && units.length < maxUnits">{{ t("weaveSingle") }}</b>
        </template>
        <small class="sf-tone" v-else>{{ t("episodePreview") }}</small>
        <button
          v-if="units.length < maxUnits"
          class="lu-append"
          :disabled="locked"
          @click="place()"
        >
          {{ t("episodeAppend", { n: units.length + 1 }) }}
        </button>
        <small v-else>{{ t("noSpace", { n: maxUnits }) }}</small>
        <details class="lu-pair-assign" :open="units.length >= maxUnits">
          <summary>{{ t("episodeExisting") }}</summary>
          <template v-if="target">
            <small>{{ t("episodeWhy") }}</small>
            <div class="choices">
              <PopupSelect
                :model-value="target.value"
                :accessible-label="t('toArc')"
                :options="available"
                :disabled="locked"
                @update:model-value="destination = Number($event)"
              />
              <button
                class="lu-append"
                :disabled="locked"
                @click="place(target.index)"
              >
                {{ t("episodeApply", { n: target.index + 1 }) }}
              </button>
            </div>
          </template>
          <small v-else>{{ t("episodeBusy") }}</small>
        </details>
      </template>
      <FusionEpisodeSteps
        :key="row.to"
        :episode="row"
        :arcs="woven?.arcs ?? suggested"
        :preview="suggested.length > 0"
      />
    </template>
  </div>
</template>
