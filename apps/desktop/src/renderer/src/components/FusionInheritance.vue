<script setup lang="ts">
import { computed, ref } from "vue";
import { locale } from "../i18n";
import { lineT as t } from "../i18n/fusionLineup";
import FusionInsetPick from "./FusionInsetPick.vue";
import FusionFocusPick from "./FusionFocusPick.vue";
import FusionRunGuide from "./FusionRunGuide.vue";
import { playbooks } from "../utils/fusionPlaybooks";
import {
  parts,
  suggestedLoop,
  lineupScope,
  type BookPart,
  type Lineup,
  type outline
} from "../utils/fusionLineup";
import { locksFor, settingLabel } from "../utils/fusionInheritance";
import { batchPace } from "../utils/fusionRuns";
import { keepLimit } from "../utils/fusionSerial";
const props = defineProps<{
  plan: Lineup;
  locked: boolean;
  steps: ReturnType<typeof outline>;
  sample: string | undefined;
}>();
const emit = defineEmits<{
  added: [id: number];
  browse: [stage: BookPart | "unused"];
}>();
const plan = computed(() => props.plan);
const en = computed(() => locale.value === "en-US");
const growth = computed(() =>
  plan.value.units.flatMap((u) =>
    u.mode !== "A" && u.gain.trim() ? [u.gain.trim()] : []
  )
);
const scope = computed(() => lineupScope(plan.value));
const suggestedSize = computed(() =>
  props.steps.reduce((sum, step) => {
    const { rounds, count } = batchPace(props.plan, step.n, step.uses.length);
    return sum + rounds * count;
  }, 0)
);
const echo = computed(() => props.steps.find((s) => s.callback));
const active = computed(() => locksFor(plan.value));
const root = ref<HTMLElement>();
const originalLoop = computed(() => suggestedLoop(plan.value.book));
function focusMissing() {
  const field = root.value?.querySelector?.<HTMLInputElement>(
    !plan.value.loop.trim()
      ? '[name="lead-loop"]'
      : '.lu-setting input[aria-invalid="true"]'
  );
  if (!field) return;
  const panel = field.closest("details");
  if (panel) panel.open = true;
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center" });
}
defineExpose({ focusMissing });
</script>
<template>
  <section ref="root" class="sf-target lu-inherit">
    <div class="choices">
      <strong>{{ t("inherit") }}</strong
      ><small>{{
        scope.highlights
          ? t("deepHint", { n: scope.highlights, chapters: scope.chapters })
          : t("automatic")
      }}</small>
      <button
        v-if="scope.remaining"
        class="sf-jump"
        :disabled="locked"
        @click="emit('browse', 'unused')"
      >
        {{ t("unused", { n: scope.remaining }) }}
      </button>
    </div>
    <div class="lu-pattern">
      <b>{{ t("cycle") }}</b
      ><strong>{{ plan.loop.trim() || t("missing") }}</strong>
      <b v-if="plan.reward.trim()">{{ t("reward") }}</b
      ><span v-if="plan.reward.trim()">{{ plan.reward }}</span>
      <b>{{ t("growth") }}</b>
      <div v-if="growth.length > 5">
        <span>{{ growth.slice(0, 3).join(" → ") }} …</span>
        <details>
          <summary>{{ t("allGrowth", { n: growth.length }) }}</summary>
          <ol>
            <li v-for="(g, index) in growth" :key="index">{{ g }}</li>
          </ol>
        </details>
      </div>
      <span v-else>{{
        growth.length ? growth.join(" → ") : t("newGrowth")
      }}</span>
      <template v-if="sample"
        ><b>{{ t("sample") }}</b
        ><span>{{ sample }}</span></template
      >
    </div>
    <small v-if="steps.length">{{
      t("pacePreview", { n: steps.length, size: suggestedSize })
    }}</small>
    <FusionInsetPick
      :key="`inset-${plan.book}`"
      :plan="plan"
      :locked="locked"
      @locate="emit('added', $event)"
    />
    <FusionFocusPick
      :key="plan.book"
      :plan="plan"
      :locked="locked"
      @locate="emit('added', $event)"
    />
    <FusionRunGuide
      :plan="plan"
      :locked="locked"
      @added="emit('added', $event)"
    />
    <details v-if="echo?.callback" class="lu-echo">
      <summary>
        {{ t("echoIdea", { a: echo.callback.from, b: echo.n }) }}
      </summary>
      <div>{{ steps[echo.callback.from - 1]?.gain }} → {{ echo.gain }}</div>
      <small>{{ echo.callback.move }}</small>
    </details>
    <details v-if="playbooks[plan.book]?.overview" class="lu-overview">
      <summary>{{ t("overview") }}</summary>
      <small>{{ t("guideHelp") }}</small>
      <div class="lu-pattern">
        <template v-for="(part, i) in parts" :key="part">
          <button :disabled="locked" @click="emit('browse', part)">
            {{ t("browse", { part: t(part) }) }}
          </button>
          <span>{{ playbooks[plan.book]?.overview[i] }}</span>
        </template>
      </div>
    </details>
    <details class="lu-settings">
      <summary>
        {{ t("lockTitle") }} ·
        {{
          active.length ? t("lockCount", { n: active.length }) : t("optional")
        }}
      </summary>
      <fieldset :disabled="locked">
        <legend>{{ t("lockHelp") }}</legend>
        <div
          v-for="s in plan.settings"
          :key="s.kind"
          class="lu-setting"
          :class="{ chosen: s.locked }"
        >
          <label
            ><input
              v-model="s.locked"
              :name="`lock-${s.kind}`"
              type="checkbox"
              :disabled="locked"
            />{{ settingLabel(s.kind, en)
            }}<small v-if="s.locked">{{ t("required") }}</small></label
          >
          <input
            v-model="s.value"
            :name="`setting-${s.kind}`"
            :aria-label="t('settingValue', { name: settingLabel(s.kind, en) })"
            :placeholder="t(`${s.kind}Example`)"
            :required="s.locked"
            :aria-invalid="s.locked && !s.value.trim()"
            maxlength="72"
            :disabled="locked"
            @input="s.locked = true"
          />
        </div>
      </fieldset>
    </details>
    <small v-if="active.length" class="lu-lock-list">{{
      active
        .map(
          (s) =>
            `${settingLabel(s.kind, en)} · ${s.value || t("customSetting")}`
        )
        .join(" ｜ ")
    }}</small>
    <details class="lu-advanced">
      <summary>
        {{ t("advanced")
        }}<template v-if="plan.keep.trim()">
          · {{ t("coverage") }}：{{ plan.keep }}</template
        >
      </summary>
      <div class="sf-stack">
        <label>
          <span
            >{{ t("goal") }} <small>{{ t("optionalField") }}</small></span
          >
          <textarea
            v-model="plan.direction"
            name="lead-direction"
            maxlength="320"
            rows="2"
            :placeholder="t('direction')"
            :disabled="locked"
          />
        </label>
        <label>
          <span
            >{{ t("core") }} <small>{{ t("optionalField") }}</small></span
          >
          <input
            v-model="plan.keep"
            name="lead-keep"
            :placeholder="t('keepExample')"
            :maxlength="keepLimit"
            :disabled="locked"
          />
          <small>{{ t("termsHint") }}</small>
        </label>
        <label>
          <span
            >{{ t("cycle") }}
            <small>{{
              t(plan.loop.trim() ? "loopReady" : "required")
            }}</small></span
          >
          <input
            required
            :aria-invalid="!plan.loop.trim()"
            v-model="plan.loop"
            name="lead-loop"
            maxlength="180"
            :placeholder="t('loopExample')"
            :disabled="locked"
          />
        </label>
        <div v-if="!plan.loop.trim() && originalLoop">
          <button
            class="new"
            :disabled="locked"
            @click="plan.loop = originalLoop"
          >
            {{ t("resetLoop") }}
          </button>
        </div>
        <label>
          <span
            >{{ t("reward") }} <small>{{ t("optionalField") }}</small></span
          >
          <input
            v-model="plan.reward"
            name="lead-reward"
            maxlength="160"
            :placeholder="t('rewardExample')"
            :disabled="locked"
          />
        </label>
      </div>
    </details>
  </section>
</template>
