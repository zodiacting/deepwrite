<script setup lang="ts">
import { computed, ref } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { playbooks } from "../utils/fusionPlaybooks";
import { unitTitle, maxUnits, type Lineup } from "../utils/fusionLineup";
import { pairMove, pairPositions } from "../utils/fusionPairs";
import { pairSource, placePair } from "../utils/fusionRuns";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{ book: string; plan: Lineup; locked: boolean }>();
const emit = defineEmits<{ added: [id: number] }>();
const rows = computed(() => playbooks[props.book]?.pairs ?? []);
const selected = ref(0);
const first = ref<number>(),
  second = ref<number>();
const row = computed(() => rows.value[selected.value]!);
const slots = computed(() => props.plan.units);
const locations = computed(() =>
  pairPositions(slots.value, pairMove(props.book, row.value, 1))
);
const evidence = computed(() =>
  ([1, 2] as const).map((part) => ({
    part,
    entry: pairSource(pairMove(props.book, row.value, part))!,
    move: part === 1 ? row.value[3] : row.value[4]
  }))
);
const available = computed(() =>
  slots.value.flatMap((u, i) =>
    u.bridge || u.onlyMove
      ? []
      : [
          {
            value: u.id,
            index: i,
            label: `${t("arcNumber", { n: i + 1 })} · ${unitTitle(props.plan, u) || t("newPlot")}`
          }
        ]
  )
);
const starts = computed(() => available.value.slice(0, -1));
const original = computed(() => {
  if (props.book !== props.plan.book) return undefined;
  const a = starts.value.find(
    (r) => slots.value[r.index]!.slot === row.value[0]
  );
  const z = available.value.find(
    (r) => slots.value[r.index]!.slot === row.value[1]
  );
  return a && z && a.index < z.index ? { a, z } : undefined;
});
const a = computed(
  () =>
    starts.value.find((r) => r.value === first.value) ??
    original.value?.a ??
    starts.value[0]
);
const ends = computed(() =>
  available.value.filter((r) => r.index > (a.value?.index ?? -1))
);
const z = computed(() =>
  second.value !== undefined
    ? ends.value.find((r) => r.value === second.value)
    : (ends.value.find((r) => r.value === original.value?.z.value) ??
      ends.value[0])
);
function selectFirst(id: number) {
  // Do not silently move an already selected payoff when its setup moves past it.
  second.value ??= z.value?.value;
  first.value = id;
}
function place(at?: [number, number]) {
  if (props.locked) return;
  const id =
    slots.value[locations.value[0]]?.id ??
    placePair(props.plan, props.book, row.value, at);
  if (id !== undefined) emit("added", id);
}
function pick(n: number) {
  selected.value = n;
  first.value = undefined;
  second.value = undefined;
}
</script>
<template>
  <div v-if="rows.length" class="sf-stack lu-pair">
    <small>{{ t("pairIntro") }}</small>
    <div class="choices lu-shortcuts">
      <button
        v-for="(p, i) in rows"
        :key="p[2]"
        :aria-pressed="selected === i"
        :disabled="locked"
        @click="pick(i)"
      >
        {{ p[2] }}
      </button>
    </div>
    <b>{{ row[2] }}</b>
    <div class="lu-pair-cards" :key="selected">
      <article v-for="s in evidence" :key="s.part">
        <strong>{{ t(s.part === 1 ? "pairFirst" : "pairSecond") }}</strong>
        <small>{{ s.entry.chapter.split(" ")[0] }} · {{ s.entry.event }}</small>
        <details>
          <summary>{{ t("pairQuote") }}</summary>
          <small>{{ s.entry.chapter }}</small>
          <blockquote>{{ s.entry.quote }}</blockquote>
        </details>
        <div>
          <b>{{ t("pairDraft") }} · </b>{{ s.move }}
        </div>
      </article>
    </div>
    <button
      v-if="locations[0] >= 0"
      class="lu-append"
      :disabled="locked"
      @click="place()"
    >
      {{ t("pairGo", { a: locations[0] + 1, b: locations[1] + 1 }) }}
    </button>
    <template v-else>
      <button
        v-if="slots.length + 2 <= maxUnits"
        class="lu-append"
        :disabled="locked"
        @click="place()"
      >
        {{ t("pairAppend", { a: slots.length + 1, b: slots.length + 2 }) }}
      </button>
      <small v-else>{{ t("pairFull", { n: maxUnits }) }}</small>
      <details class="lu-pair-assign" :open="slots.length + 2 > maxUnits">
        <summary>{{ t("pairAssign") }}</summary>
        <template v-if="a">
          <small>{{ t("pairExisting") }}</small>
          <div class="choices">
            <strong>{{ t("pairFirst") }}</strong>
            <PopupSelect
              :accessible-label="t('pairFirst')"
              :model-value="a.value"
              :options="starts"
              :disabled="locked"
              @update:model-value="selectFirst(Number($event))"
            />
          </div>
          <div class="choices">
            <strong>{{ t("pairSecond") }}</strong>
            <PopupSelect
              :accessible-label="t('pairSecond')"
              :model-value="z?.value ?? -1"
              :placeholder="t('pairChoose')"
              :options="ends"
              :disabled="locked"
              @update:model-value="second = Number($event)"
            />
          </div>
          <button
            class="lu-append"
            :disabled="locked"
            v-if="z"
            @click="place([a.index, z.index])"
          >
            {{ t("pairApply", { a: a.index + 1, b: z.index + 1 }) }}
          </button>
          <small v-else>{{ t("pairChoose") }}</small>
        </template>
        <small v-else>{{ t("pairBusy") }}</small>
      </details>
    </template>
  </div>
</template>
