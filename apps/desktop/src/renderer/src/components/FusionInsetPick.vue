<script lang="ts">
// An outline survives switching books. Its undo token should too, but must not
// travel into a restored plan, a generated version or a progress file.
const receipts = new WeakMap<Unit, ReturnType<typeof insertInset>>();
</script>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import {
  insetsFor,
  maxUnits,
  type Lineup,
  type Unit
} from "../utils/fusionLineup";
import {
  canUndoInset,
  episodePace,
  insertInset,
  undoInset
} from "../utils/fusionRuns";
import PopupSelect from "./PopupSelect.vue";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
const props = defineProps<{ plan: Lineup; locked: boolean }>();
const emit = defineEmits<{ locate: [id: number] }>();
const open = ref(false),
  proof = ref(false);
const selected = ref<number>();
const picks = computed(() => insetsFor(props.plan));
const pick = computed(
  () =>
    picks.value.find((p) => p.episode.to === selected.value) ??
    picks.value.find((p) => p.placed) ??
    picks.value[0]
);
watch(
  () => props.plan,
  () => {
    selected.value = undefined;
    proof.value = false;
  }
);
watch(
  () => pick.value?.episode.to,
  () => {
    proof.value = false;
  }
);
const options = computed(() =>
  [...picks.value]
    .sort((a, b) => a.at - b.at || a.episode.to - b.episode.to)
    .map(({ at, episode, placed }) => ({
      value: episode.to,
      label: episode.label,
      group: {
        key: String(at),
        label: placed
          ? t("insetAdded", { n: at + 1 })
          : t("insetBetween", { a: at, b: at + 1 })
      }
    }))
);
const room = computed(() =>
  Math.min(
    maxUnits - props.plan.units.length,
    new Set(picks.value.filter((p) => !p.placed).map((p) => p.at)).size
  )
);
const receipt = computed(() => {
  const p = pick.value;
  return p?.placed ? receipts.get(props.plan.units[p.at]!) : undefined;
});
const reversible = computed(() => canUndoInset(props.plan, receipt.value));
const extra = computed(() => {
  if (!pick.value) return 0;
  const { count, rounds } = episodePace(pick.value.episode);
  return count * rounds;
});
function insert() {
  if (props.locked || !pick.value || pick.value.placed) return;
  const added = insertInset(props.plan, pick.value);
  if (added) {
    receipts.set(added.unit, added);
    selected.value = added.to;
  }
}
function undo() {
  const saved = receipt.value;
  if (!props.locked && saved && undoInset(props.plan, saved)) {
    receipts.delete(saved.unit);
    selected.value = saved.to;
  }
}
function locate() {
  const p = pick.value;
  if (p?.placed && !props.locked) emit("locate", props.plan.units[p.at]!.id);
}
</script>
<template>
  <details
    v-if="pick"
    class="lu-inset"
    @toggle="
      open = ($event.target as HTMLDetailsElement).open;
      if (!open) proof = false;
    "
  >
    <summary>
      <b>{{
        pick.placed
          ? t("insetAdded", { n: pick.at + 1 })
          : picks.length > 1
            ? t("insetChoices", { n: picks.length })
            : t("insetAsk", { a: pick.at, b: pick.at + 1 })
      }}</b>
      {{ pick.episode.label }}
    </summary>
    <div v-if="open" class="lu-inset-body">
      <div v-if="picks.length > 1" class="lu-inset-browse">
        <b>{{ t("insetBrowse") }}</b>
        <PopupSelect
          :model-value="pick.episode.to"
          :options="options"
          :accessible-label="t('insetBrowse')"
          :disabled="locked"
          @update:model-value="selected = Number($event)"
        />
        <small v-if="room">{{ t("insetMore", { n: room }) }}</small>
        <small v-else-if="plan.units.length >= maxUnits">{{
          t("insetFull")
        }}</small>
      </div>
      <div>{{ t("arcNumber", { n: pick.at }) }} · {{ pick.left.gain }}</div>
      <div class="lu-weave-plan">
        <b>{{ t("insetNew") }}</b>
        <div>{{ pick.idea }}</div>
      </div>
      <div>
        {{ t("arcNumber", { n: pick.at + (pick.placed ? 2 : 1) }) }} ·
        {{ pick.right.gain }}
      </div>
      <small role="status">{{
        pick.placed ? t("insetDone") : t("insetChapters", { n: extra })
      }}</small>
      <div class="choices">
        <button
          class="lu-inset-add"
          v-if="!pick.placed"
          :disabled="locked"
          @click="insert"
        >
          {{ t("insetUse", { a: pick.at, b: pick.at + 1 }) }}
        </button>
        <template v-else>
          <button class="lu-inset-find" :disabled="locked" @click="locate">
            {{ t("insetFind", { n: pick.at + 1 }) }}
          </button>
          <button
            class="lu-inset-undo"
            v-if="reversible"
            :disabled="locked"
            @click="undo"
          >
            {{ t("insetUndo") }}
          </button>
        </template>
      </div>
      <details
        :key="pick.episode.to"
        class="lu-inset-proof"
        @toggle="proof = ($event.target as HTMLDetailsElement).open"
      >
        <summary>
          {{ t("insetProof", { n: pick.episode.steps.length }) }}
        </summary>
        <FusionEpisodeSteps v-if="proof" :episode="pick.episode" show-quotes />
      </details>
    </div>
  </details>
</template>
