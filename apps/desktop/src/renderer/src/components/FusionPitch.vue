<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { createScopedTranslator } from "../i18n";
import { sourceT } from "../i18n/fusionSources";
import type { ChainActions } from "../utils/fusionChain";
import { steps, stepLabels, keptTerms } from "../utils/fusionSerial";
import type { Highlight, readPitch } from "../utils/smartFusion";
const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{
  pitch: Exclude<ReturnType<typeof readPitch>, string | undefined>;
  selected: Highlight[];
  drift: string;
  extra: ChainActions;
  locked: boolean;
}>();
const emit = defineEmits<{
  transfer: [];
  respond: [note: string];
  follow: [kind: "review" | "repair"];
}>();
const feedback = ref("");
watch(
  () => props.pitch,
  () => {
    feedback.value = "";
  }
);
const report = ref<HTMLElement>();
watch(
  () => props.extra.cuts,
  (cuts) => {
    if (cuts.length) report.value?.scrollIntoView?.({ block: "start" });
  },
  { flush: "post" }
);
const weak = computed(
  () => props.extra.cuts.filter((c) => c.verdict !== "breaks").length
);
const names = computed(() =>
  props.selected.map(
    (r, i) => keptTerms(r).join("、") || sourceT("material", { n: i + 1 })
  )
);
const labels = {
  first: "stepFirst",
  next: "stepNext",
  later: "stepLater"
} as const;
// Source labels come only from this local basket, never from model output.
const comparisons = computed(() =>
  props.selected.map((r, i) => ({
    title: r.clip.page.book.title,
    terms: keptTerms(r).join("、"),
    focus: r.focus,
    check: props.pitch.checks[i],
    link: props.pitch.chain.links.find((l) => l.item === i + 1),
    use: props.pitch.uses.find((u) => u.item === i + 1)
  }))
);
</script>
<template>
  <article class="sf-result">
    <strong v-if="drift" class="sf-failed">{{ drift }}</strong>
    <h3>{{ pitch.title }} · {{ pitch.genre }}</h3>
    <div>{{ pitch.synopsis }}</div>
    <strong>{{ t("incField_hook") }}</strong>
    <div>{{ pitch.hook }}</div>

    <strong>{{ t("sfWhy") }}</strong>
    <div>{{ pitch.blend }}</div>
    <strong>{{ sourceT("promise") }}</strong>
    <div>{{ pitch.promise }}</div>
    <small>{{ sourceT("anchor") }} · {{ pitch.anchor }}</small>
    <div class="sf-steps">
      <div v-for="step in steps" :key="step">
        <strong>{{ sourceT(stepLabels[step]) }}</strong>
        <div>{{ pitch[step] }}</div>
        <small v-if="step !== 'later'"
          >{{ step === "first" ? sourceT("gain") : sourceT("change") }} ·
          {{ step === "first" ? pitch.gain : pitch.change }}</small
        >
      </div>
    </div>
    <details>
      <summary>{{ sourceT("bond") }} · {{ sourceT("tension") }}</summary>
      <p>{{ pitch.relationships }}</p>
      <p>{{ pitch.conflict }}</p>
    </details>

    <div v-if="!drift" class="choices">
      <button :disabled="locked" @click="emit('transfer')">
        {{ t("sfHandoff") }}
      </button>
    </div>
    <label
      >{{ sourceT("adjust")
      }}<textarea
        v-model="feedback"
        name="fusion-feedback"
        maxlength="500"
        rows="2"
        :disabled="locked"
        :placeholder="sourceT('adjustHint')"
      />
    </label>
    <div class="choices">
      <button
        class="new"
        :disabled="locked || extra.disabled || !feedback.trim()"
        @click="emit('respond', feedback)"
      >
        {{ sourceT("adjustRun") }}
      </button>
    </div>
    <details :open="!!drift || !!extra.cuts.length">
      <summary>{{ sourceT("match") }}</summary>
      <section class="sf-steps">
        <small>{{ sourceT("chainHint") }}</small>
        <div
          v-for="({ title, terms, focus, check, use, link }, i) of comparisons"
          :key="i"
          class="sf-compare"
        >
          <b
            >{{ sourceT("material", { n: i + 1 }) }} · {{ title }} ·
            {{ terms || sourceT("technique") }}</b
          >
          <small v-if="!terms">{{ focus }}</small>
          <div v-if="check?.located && use">
            <b>{{ sourceT(labels[use.stage]) }}</b> · {{ use.scene }}
          </div>
          <strong v-else class="sf-failed">{{ sourceT("absent") }}</strong>
          <strong
            v-if="check?.located && check.missing.length"
            class="sf-failed"
            >{{
              sourceT("missingTerms", { terms: check.missing.join("、") })
            }}</strong
          >
          <strong
            v-else-if="check?.located && !check.visible"
            class="sf-failed"
            >{{ sourceT("missingFront") }}</strong
          >
          <template
            v-if="
              use && check?.located && check.visible && !check.missing.length
            "
          >
            <template
              v-if="
                link?.valid &&
                pitch.checks[link.affects - 1]?.located &&
                !pitch.checks[link.affects - 1]?.missing.length
              "
            >
              <div class="sf-turn">
                <b
                  >→ {{ sourceT("material", { n: link.affects }) }} ·
                  {{ sourceT(labels[link.at]) }}</b
                >
                · {{ use.turn }}
              </div>
              <small
                >{{ sourceT("cutNote", { n: i + 1 }) }} ·
                {{ use.effect }}</small
              >
            </template>
            <strong v-else class="sf-failed">{{ sourceT("broken") }}</strong>
            <strong
              v-if="
                pitch.chain.issue === 'splitChain' &&
                pitch.chain.detached.includes(i + 1)
              "
              class="sf-failed"
              >{{ sourceT("splitItem") }}</strong
            >
          </template>
          <details v-if="terms">
            <summary>{{ sourceT("reviewFocus") }}</summary>
            <small>{{ focus }}</small>
          </details>
        </div>
      </section>
      <section
        v-if="extra.review || extra.repair"
        class="sf-steps sf-test"
        ref="report"
      >
        <template v-if="extra.cuts.length">
          <strong>{{ sourceT("report") }}</strong>
          <small>{{ sourceT("advice") }}</small>
          <strong v-if="weak" class="sf-failed">{{
            sourceT("weakCount", { n: weak })
          }}</strong>
          <div
            v-for="cut in extra.cuts"
            :key="cut.item"
            class="sf-compare sf-cut"
          >
            <b
              >{{ sourceT("without", { n: cut.item }) }} ·
              {{ names[cut.item - 1] }} ·
              <span :class="{ 'sf-failed': cut.verdict !== 'breaks' }">{{
                sourceT(cut.verdict)
              }}</span></b
            >
            <small>{{ cut.quote }}</small>
            <div>{{ cut.instead }}</div>
          </div>
        </template>
        <div v-if="extra.review" class="choices">
          <button
            :disabled="locked || extra.disabled"
            @click="emit('follow', 'review')"
          >
            {{ sourceT(extra.cuts.length ? "reviewAgain" : "reviewAction") }}
          </button>
          <small>{{ sourceT("reviewCost", { n: extra.review }) }}</small>
        </div>
        <div v-if="extra.repair" class="choices">
          <button
            :disabled="locked || extra.disabled"
            @click="emit('follow', 'repair')"
          >
            {{ sourceT("repairAction") }}
          </button>
          <small>{{ sourceT("repairCost", { n: extra.repair }) }}</small>
        </div>
      </section>
    </details>
  </article>
</template>
