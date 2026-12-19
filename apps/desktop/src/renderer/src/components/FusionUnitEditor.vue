<script setup lang="ts">
import { computed, ref, nextTick } from "vue";
import type { FusionCase } from "@maomaoxiezuo/contracts/renderer";
import { lineT as t } from "../i18n/fusionLineup";
import {
  modes,
  joinNeeds,
  entriesFor,
  optionsFor,
  entryTitle,
  relatedScenes,
  pathFor,
  sourceRange,
  type Mode,
  type BookPart,
  type Unit,
  type outline
} from "../utils/fusionLineup";
import { episodeFor } from "../utils/fusionEpisodes";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import { bridgeLabel, pairSource, routeFor } from "../utils/fusionRuns";
import { keepLimit } from "../utils/fusionSerial";
import PopupSelect from "./PopupSelect.vue";
import FusionUnitPicker from "./FusionUnitPicker.vue";
const props = defineProps<{
  unit: Unit;
  targets: number[];
  step: ReturnType<typeof outline>[number];
  book: string;
  locked: boolean;
  full: boolean;
  entries: string[];
  prior: string;
  later: number[];
  gains: string[];
}>();
const emit = defineEmits<{
  mode: [mode: Mode];
  jump: [index: number];
  shift: [n: number];
  insert: [entry: FusionCase, replace: boolean, repeat?: boolean];
}>();
const picker = ref(false),
  current = computed(() => props.unit);
const initial = ref<BookPart | "whole">("whole");
const shelf = ref<InstanceType<typeof FusionUnitPicker>>();
function browse(target: BookPart | "whole" | "unused" = "whole") {
  if (props.locked) return;
  const stage = target === "unused" ? "whole" : target;
  initial.value = stage;
  picker.value = true;
  void nextTick(() => shelf.value?.show(stage, target === "unused"));
}
defineExpose({ browse });
const levels = computed(() =>
  modes.map((value) => ({ value, label: t(value) }))
);
const related = computed(() =>
  !current.value.onlyMove && current.value.mode === "C"
    ? relatedScenes(current.value.entry)
    : []
);
const episode = computed(() => episodeFor(current.value.bridge));
const evidence = computed(() => {
  const b = current.value.bridge;
  if (b?.episode) return;
  if (b?.pair) {
    const entry = pairSource(b);
    return entry ? [entry] : undefined;
  }
  return current.value.onlyMove && b
    ? routeFor(b.book).find((r) => r.to === b.to)?.steps
    : undefined;
});
const original = computed(() => pathFor(current.value.entry));
const supporting = computed(() =>
  props.step.borrowed
    ? entriesFor(current.value.entry.workId).find((c) => c.origin?.premise)
        ?.origin?.premise
    : undefined
);
</script>
<template>
  <details v-if="current.onlyMove && current.bridge" class="lu-proof">
    <summary>{{ t("source") }} · {{ bridgeLabel(current.bridge) }}</summary>
    <FusionEpisodeSteps v-if="episode" :episode="episode" />
    <div v-for="s of evidence" :key="s.chapter">
      {{ s.chapter }} · {{ s.event }}
      <blockquote>{{ s.quote }}</blockquote>
    </div>
  </details>
  <details v-else class="lu-proof">
    <summary>
      {{ t("source") }} · 《{{ current.entry.title }}》{{
        current.entry.chapter
      }}
    </summary>
    <small v-if="original?.span">{{
      t("originSpan", { range: sourceRange(current.entry) })
    }}</small>
    <small>{{ entryTitle(current.entry) }}</small>
    <small v-if="current.entry.origin?.automatic">{{ t("auto") }}</small>
    <div v-else>
      <b>{{ t("evidence") }} · </b>{{ current.entry.event }}
    </div>
    <blockquote>{{ current.entry.quote }}</blockquote>
  </details>
  <div v-if="step.weave" class="lu-next-beat lu-weave-editor">
    <b
      >{{ t("weaveBeat", { p: step.weave.beat, m: step.weave.arcs.length }) }} ·
      {{ episode?.label }}</b
    >
    <div>{{ step.bridge }}</div>
    <small v-if="step.weave.relay">{{
      t("weaveLink", { a: step.weave.relay })
    }}</small>
    <div class="choices lu-shortcuts">
      <small>{{ t("weaveJump") }}</small>
      <button
        v-for="n in step.weave.arcs"
        :key="n"
        :aria-pressed="n === step.n"
        :disabled="locked"
        @click="emit('jump', n - 1)"
      >
        {{ t("arcNumber", { n }) }}
      </button>
    </div>
    <details>
      <summary>{{ t("weaveMove") }}</summary>
      <div class="choices lu-shortcuts">
        <button
          v-for="n in targets"
          :key="n"
          :disabled="locked"
          @click="emit('shift', n)"
        >
          {{ t("weaveTo", { n }) }}
        </button>
        <small v-if="!targets.length">{{ t("weaveNoRoom") }}</small>
      </div>
    </details>
  </div>
  <div v-if="current.bridge?.pair" class="choices">
    <b>{{
      step.nextArc
        ? t("pairSeed", { n: step.nextArc })
        : t("pairPay", { n: step.priorArc! })
    }}</b>
    <button
      :disabled="locked"
      @click="emit('jump', (step.nextArc ?? step.priorArc!) - 1)"
    >
      {{ t("pairJump") }}
    </button>
  </div>
  <div class="choices">
    <b>{{ t("thisArc") }}</b>
    <PopupSelect
      :model-value="current.mode"
      :options="levels"
      :accessible-label="t('context', { n: step.n })"
      :disabled="locked"
      @update:model-value="emit('mode', $event as Mode)"
    /><b v-if="step.borrowed">{{ t("local") }}</b
    ><button
      v-if="!current.onlyMove && !current.bridge?.pair && !episode"
      class="new"
      :disabled="locked || full"
      @click="emit('insert', current.entry, false, true)"
    >
      {{ t("repeat") }}</button
    ><button
      class="new"
      :disabled="locked"
      @click="picker ? (picker = false) : browse()"
    >
      {{ t("add") }}
    </button>
  </div>
  <FusionUnitPicker
    v-if="picker"
    ref="shelf"
    :book="book"
    :initial="initial"
    :position="step.n"
    :entries="entries"
    @jump="
      picker = false;
      emit('jump', $event);
    "
    :locked="locked"
    :full="full"
    @close="picker = false"
    @pick="(entry, replace) => emit('insert', entry, replace)"
  />
  <template v-else>
    <div>
      <b class="sf-tone">{{ t("draft") }} · </b
      >{{
        current.onlyMove
          ? t(current.bridge?.pair ? "pairHelp" : "arcOnly")
          : step.play || t(current.mode === "A" ? "free" : "recast")
      }}
    </div>
    <div v-if="step.uses.length || later.length" class="choices lu-links">
      <small v-if="step.uses.length"
        >{{ t("chain", { n: step.uses.join("、") }) }} ·
        {{ gains.join(" ＋ ") }}</small
      >
      <small v-if="later.length">{{
        t("nextUse", { n: later.join("、") })
      }}</small>
    </div>
    <small v-if="step.twist && !step.play.includes(step.twist)"
      ><b>{{ t("difference") }} · </b>{{ step.twist }}</small
    >
    <details v-if="related.length" class="lu-compare">
      <summary>{{ t("similar", { n: related.length }) }}</summary>
      <article v-for="other in related" :key="other.id" class="sf-stack">
        <b>{{ sourceRange(other) }} · {{ entryTitle(other) }}</b>
        <div>{{ other.event }}</div>
        <small>{{ other.appeal }}</small>
        <button
          class="new"
          :disabled="locked"
          @click="emit('insert', other, true)"
        >
          {{ t("swapScene") }}
        </button>
      </article>
    </details>
    <small v-if="step.missing" class="lu-missing"
      >{{ t("bridge", { need: step.unmet.join(" ＋ ") }) }} ·
      {{ t("bridgeHelp") }}
      <button
        class="new"
        :disabled="locked"
        @click="current.need = joinNeeds([...gains, prior])"
      >
        {{
          t(
            gains.length && (!prior || gains.includes(prior))
              ? "retain"
              : prior
                ? "connect"
                : "start"
          )
        }}
      </button></small
    >
    <details>
      <summary>
        {{ t("stage") }} ·
        {{
          current.variation
            ? t("alternative", { n: current.variation })
            : t("original")
        }}
      </summary>
      <button
        :disabled="locked"
        :aria-pressed="!current.variation"
        @click="current.variation = 0"
      >
        {{ t("original") }}
      </button>
      <button
        class="lu-way"
        v-for="(s, i) in optionsFor(current, book)"
        :key="i"
        :aria-pressed="current.variation === i + 1"
        :disabled="locked"
        @click="current.variation = i + 1"
      >
        {{ i + 1 }} · {{ s }}
      </button>
    </details>
    <div class="choices" v-if="current.bridge">
      <small
        >{{ t("activeBridge") }} · {{ bridgeLabel(current.bridge) }} ·
        {{
          episode && !step.weave
            ? t("episodeCount", { n: episode.steps.length })
            : current.bridge.move
        }}</small
      >
      <button
        v-if="
          !current.onlyMove && !current.bridge.pair && !current.bridge.weave
        "
        :disabled="locked"
        @click="delete current.bridge"
      >
        {{ t("unbridge") }}
      </button>
    </div>
    <details v-if="episode && !current.onlyMove">
      <summary>{{ t("pairQuote") }} · {{ episode.label }}</summary>
      <FusionEpisodeSteps :episode="episode" :arcs="step.weave?.arcs" />
    </details>
    <details v-if="current.bridge?.pair && !current.onlyMove">
      <summary>
        {{ t("pairQuote") }} · {{ bridgeLabel(current.bridge) }}
      </summary>
      <div v-for="s in evidence" :key="s.chapter">
        {{ s.event }}
        <blockquote>{{ s.quote }}</blockquote>
      </div>
    </details>
    <div v-if="step.staging" class="sf-tone">{{ step.staging }}</div>
    <strong>{{ t("arcOptions") }}</strong>
    <div v-if="current.mode !== 'A'" class="lu-fields">
      <label
        >{{ t("need")
        }}<input
          :value="step.need"
          @input="current.need = ($event.target as HTMLInputElement).value"
          name="arc-need"
          :placeholder="t('needExample')"
          :disabled="locked"
          maxlength="124" /></label
      ><label
        >{{ t("gain")
        }}<input
          v-model="current.gain"
          name="arc-gain"
          :placeholder="t('gainExample')"
          :disabled="locked"
          maxlength="60"
      /></label>
    </div>
    <label>
      <span
        >{{ t("term") }} <small>{{ t("arcTermsHelp") }}</small></span
      >
      <input
        v-model="current.keep"
        name="arc-keep"
        :placeholder="t('separate')"
        :maxlength="keepLimit"
        :disabled="locked"
      />
    </label>
    <div
      v-if="
        !current.onlyMove && (step.borrowed || current.entry.origin?.automatic)
      "
      class="choices"
    >
      <button
        v-if="
          current.entry.origin?.keep &&
          current.keep !== current.entry.origin.keep
        "
        :disabled="locked"
        @click="current.keep = current.entry.origin.keep"
      >
        {{ t("adopt") }} · {{ current.entry.origin.keep }}
      </button>
      <button
        v-if="
          supporting &&
          supporting !== current.entry.origin?.keep &&
          current.keep !== supporting
        "
        :disabled="locked"
        @click="current.keep = supporting"
      >
        {{ t("adoptBook") }} · {{ supporting }}
      </button>
    </div>
    <label
      >{{ t("note")
      }}<input
        name="arc-note"
        v-model="current.note"
        :placeholder="t('custom')"
        :disabled="locked"
        maxlength="160"
    /></label>
  </template>
</template>
