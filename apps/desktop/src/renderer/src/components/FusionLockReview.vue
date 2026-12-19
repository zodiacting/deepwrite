<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { locale } from "../i18n";
import { lineT as t } from "../i18n/fusionLineup";
import {
  settingLabel,
  confirmArc,
  type SettingKind
} from "../utils/fusionInheritance";
import type { reviewLineup } from "../utils/fusionLineupReview";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  review: ReturnType<typeof reviewLineup>;
  locked: boolean;
  canRewrite: boolean;
}>();
const emit = defineEmits<{
  rewrite: [n: number, kind: SettingKind];
  locate: [n: number, edit: boolean];
}>();
const story = computed(() => props.review.story);
const en = computed(() => locale.value === "en-US");
const choices = ref<Partial<Record<SettingKind, number>>>({});
watch(story, () => {
  choices.value = {};
});
const arcs = computed(() =>
  story.value.units.map((u) => ({
    label: t("arcNumber", { n: u.n }),
    value: u.n
  }))
);
const settings = computed(() =>
  props.review.settings.map((s) => {
    const n = choices.value[s.kind] ?? s.suggested ?? 1;
    return { ...s, chosen: n, unit: story.value.units[n - 1]! };
  })
);
function confirm(kind: SettingKind, n: number) {
  if (!props.locked) confirmArc(story.value, kind, n);
}
</script>
<template>
  <div class="lu-confirm sf-stack">
    <strong>{{ t("lockReport") }}</strong>
    <div v-for="s in settings" :key="s.kind" class="sf-stack">
      <div class="choices">
        <strong>{{ settingLabel(s.kind, en) }} · {{ s.value }}</strong>
        <button v-if="s.n" class="new" @click="emit('locate', s.n, false)">
          {{ t(s.manual ? "confirmed" : "literal", { n: s.n }) }}
        </button>
        <b v-else>{{ t("toConfirm") }}</b>
      </div>
      <template v-if="!s.n">
        <small>{{
          s.suggested === s.chosen ? t("modelPoint") : t("authorPoint")
        }}</small>
        <div v-if="s.quote && s.suggested === s.chosen">{{ s.quote }}</div>
        <div v-else>
          {{ s.unit.setup }} {{ s.unit.scene }} {{ s.unit.payoff }}
        </div>
        <div class="choices">
          <PopupSelect
            :model-value="s.chosen"
            :options="arcs"
            :accessible-label="
              t('locateLock', { name: settingLabel(s.kind, en) })
            "
            :disabled="locked"
            @update:model-value="choices[s.kind] = Number($event)"
          />
          <button
            class="new"
            :disabled="locked"
            @click="emit('locate', s.chosen, true)"
          >
            {{ t("editArc") }}
          </button>
          <button
            v-if="canRewrite"
            class="lu-lock-rewrite"
            :disabled="locked"
            @click="emit('rewrite', s.chosen, s.kind)"
          >
            {{ t("rewriteLock", { n: s.chosen }) }}
          </button>
          <button
            class="primary"
            :disabled="locked"
            @click="confirm(s.kind, s.chosen)"
          >
            {{ t("confirmLock", { n: s.chosen }) }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
