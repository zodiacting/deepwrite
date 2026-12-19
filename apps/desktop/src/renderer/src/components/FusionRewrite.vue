<script setup lang="ts">
import { computed, ref } from "vue";
import PopupSelect from "./PopupSelect.vue";
import type { LineupController } from "../composables/useFusionLineup";
import { rewriteScopes } from "../utils/fusionRewrite";
import { lineT as t } from "../i18n/fusionLineup";
const props = defineProps<{
  state: LineupController;
  locked: boolean;
  canExpand: boolean;
  compare?: boolean;
}>();
const emit = defineEmits<{ locate: [n: number, edit?: boolean] }>();
const choice = computed(() => props.state.rewrite);
const job = computed(() => props.state.revision);
const delta = computed(() => props.state.version?.delta);
const scopeKeys = ["one", "join", "growth", "line"] as const;
const labels = {
  one: "rewriteOne",
  join: "rewriteJoin",
  growth: "rewriteGrowth",
  line: "rewriteLine"
} as const;
const options = computed(() => {
  const s = props.state.review?.steps[(choice.value?.n ?? 0) - 1];
  if (!s) return [];
  const arcs = rewriteScopes(s);
  return scopeKeys.flatMap((key) => {
    const ns = arcs[key];
    return ns
      ? [{ key, label: t(labels[key], { arcs: ns.join(t("rewriteSep")) }) }]
      : [];
  });
});
const chosen = ref(0);
const before = computed(() => delta.value?.before[chosen.value]);
const after = computed(
  () => before.value && props.state.version?.story.units[before.value.n - 1]
);
const evidence = computed(() => {
  const s = props.state.review?.steps[(choice.value?.n ?? 0) - 1];
  if (choice.value?.tactic) return s?.[choice.value.tactic];
  return s?.connection || s?.bridge || s?.note || s?.gain || s?.play;
});
</script>
<template>
  <div
    v-if="compare && delta && before && after"
    class="lu-rewrite-diff sf-stack"
  >
    <div class="choices">
      <b>{{
        t(delta.through === undefined ? "rewriteImported" : "rewriteFrom", {
          v: delta.from + 1,
          count: delta.before.length,
          arcs: delta.before.map((a) => a.n).join(t("rewriteSep"))
        })
      }}</b>
      <button :disabled="locked" @click="state.selectVersion(delta.from)">
        {{ t("rewriteReturn", { v: delta.from + 1 }) }}
      </button>
    </div>
    <small v-if="delta.through">{{
      t("rewriteCarried", { n: delta.through })
    }}</small>
    <small v-if="delta.through === undefined">{{ t("rewriteFiles") }}</small>
    <details open>
      <summary>{{ t("rewriteCompare") }}</summary>
      <div v-if="delta.before.length > 6" class="choices lu-shortcuts">
        <PopupSelect
          :options="
            delta.before.map((a, value) => ({
              label: t('arcNumber', { n: a.n }),
              value
            }))
          "
          :model-value="chosen"
          :accessible-label="t('rewriteSee')"
          @update:model-value="chosen = Number($event)"
        />
      </div>
      <div class="choices lu-shortcuts" v-else-if="delta.before.length > 1">
        <button
          v-for="(row, i) in delta.before"
          :key="row.n"
          :aria-pressed="chosen === i"
          @click="chosen = i"
        >
          {{ t("arcNumber", { n: row.n }) }}
        </button>
      </div>
      <div class="lu-pair-cards">
        <article v-for="(row, i) in [before, after]" :key="i">
          <b>{{
            t(
              i
                ? "rewriteNew"
                : delta.through === undefined
                  ? "rewriteOther"
                  : "rewriteWas",
              { n: row.n, v: delta.from + 1 }
            )
          }}</b>
          <small>{{ row.setup }}</small>
          <div>{{ row.scene }}</div>
          <strong>{{ row.payoff }}</strong>
        </article>
      </div>
      <div class="choices">
        <small>{{ t("rewriteTest") }}</small
        ><button @click="emit('locate', before.n)">
          {{ t("rewriteGo", { n: before.n }) }}
        </button>
      </div>
    </details>
  </div>
  <div v-else-if="!compare && choice && job" class="lu-rewrite sf-stack">
    <b>{{
      t(job.opening ? "rewriteOpening" : "rewriteTitle", { v: state.index + 1 })
    }}</b>
    <small v-if="job.opening">{{ t("rewriteScope") }}</small>
    <small
      v-else-if="state.version?.story.sample && job.arcs.some((n) => n <= 2)"
      >{{ t("rewriteLose") }}</small
    >
    <small v-if="!job.opening && evidence"
      >{{ t("rewriteBorrow") }} · {{ evidence }}</small
    >
    <div v-if="!job.opening && options.length > 1" class="choices lu-shortcuts">
      <button
        v-for="opt in options"
        :key="opt.key"
        :data-rewrite="opt.key"
        :disabled="locked"
        :aria-pressed="choice.scope === opt.key"
        @click="choice.scope = opt.key"
      >
        {{ opt.label }}
      </button>
    </div>
    <small v-for="pin in job.pin" :key="pin.n + ':' + pin.value">{{
      t("rewriteMust", pin)
    }}</small>
    <label
      >{{ t(job.opening ? "rewriteWish" : "rewriteNote") }}
      <textarea
        v-model="choice.note"
        name="rewrite-note"
        :rows="2"
        maxlength="180"
        :disabled="locked"
        :placeholder="t(job.opening ? 'rewriteIdea' : 'rewriteExample')"
      />
    </label>
    <small v-if="job.oldEnd" role="status">{{
      t(
        job.through === job.oldEnd
          ? "rewriteAll"
          : job.through
            ? "rewriteKeep"
            : "rewriteZero",
        { n: job.through, old: job.oldEnd }
      )
    }}</small>
    <small v-if="state.version && job.arcs[0]! < state.version.start">{{
      t("rewriteEarlier", { n: job.arcs[0]! })
    }}</small>
    <small v-if="job.copied">{{ t("copied") }}</small>
    <button
      v-else-if="job.blocked"
      :disabled="locked"
      @click="emit('locate', job.blocked, true)"
    >
      {{ t("rewriteBlocked", { n: job.blocked }) }}
    </button>
    <div v-else class="choices">
      <small>{{ t("rewriteCost", { n: state.revisionCost }) }}</small>
      <button
        class="primary lu-rewrite-send"
        :disabled="locked || !canExpand || !state.revisionCost"
        @click="void state.rewriteNow()"
      >
        {{
          job.opening
            ? t("rewriteTry")
            : t("rewriteRun", { arcs: job.arcs.join(t("rewriteSep")) })
        }}
      </button>
    </div>
  </div>
</template>
