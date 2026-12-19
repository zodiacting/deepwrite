<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { entriesFor, type Lineup } from "../utils/fusionLineup";
import {
  companionChoices,
  previewCompanion,
  useCompanion,
  canUndoCompanion,
  undoCompanion,
  type Placement
} from "../utils/fusionCompanions";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
const props = defineProps<{ plan: Lineup; locked: boolean }>();
const emit = defineEmits<{ locate: [id: number] }>();
const picked = ref(0);
const open = ref(false);
const proof = ref(false);
const receipt = shallowRef<Placement>([]);
const options = computed(() =>
  companionChoices(props.plan.book).map((choice) => {
    const book = entriesFor(choice.idea.book)[0]!;
    const layout = previewCompanion(props.plan, book.workId);
    return { ...choice, book, layout };
  })
);
// Prefer an existing match (including a restored one). Fall back to a pair
// that fits the current board, not a different genre or the first shelf item.
const active = computed(() =>
  options.value.find((o) => o.layout?.changes.length === 0)
);
const usable = computed(() => options.value.filter((o) => o.layout));
const candidates = computed(() =>
  usable.value.length ? usable.value : options.value
);
const pair = computed(
  () =>
    active.value ??
    candidates.value[picked.value % (candidates.value.length || 1)]
);
const layout = computed(() => pair.value?.layout);
const canUndo = computed(() => canUndoCompanion(props.plan, receipt.value));
function add() {
  if (props.locked || !pair.value || active.value) return;
  const added = useCompanion(props.plan, pair.value.book.workId);
  if (added) receipt.value = added;
}
function undo() {
  if (!props.locked && undoCompanion(props.plan, receipt.value))
    receipt.value = [];
}
function locate() {
  const arc = layout.value?.guest[0];
  if (active.value && arc && !props.locked)
    emit("locate", props.plan.units[arc - 1]!.id);
}
</script>
<template>
  <details
    v-if="pair"
    class="lu-companion"
    @toggle="
      open = ($event.target as HTMLDetailsElement).open;
      if (!open) proof = false;
    "
  >
    <summary>
      <b>{{
        t(active ? "mixUsed" : pair.idea.crossGenre ? "mixAcross" : "mixOffer")
      }}</b>
      {{ t("mixTitle", { book: pair.book.title, term: pair.guest.focus! }) }}
    </summary>
    <div v-if="open" class="lu-mix-card">
      <div class="choices lu-shortcuts">
        <strong>{{ pair.guest.label }}</strong>
        <button
          v-if="!active && candidates.length > 1"
          class="lu-mix-other"
          @click="picked++"
        >
          {{ t("mixOther") }}
        </button>
      </div>
      <small v-if="pair.idea.crossGenre">{{
        t("mixAcrossHelp", {
          genre: entriesFor(plan.book)[0]!.genre,
          source: pair.book.genre
        })
      }}</small>
      <template v-if="layout">
        <div class="lu-mix-how">
          <div>
            <b>{{
              t("mixStart", { a: layout.lead[0]!, b: layout.guest[0]! })
            }}</b>
            {{ pair.idea.first }}
          </div>
          <div v-if="layout.middle">
            <b>{{
              t("mixMiddle", { a: layout.middle.from, b: layout.middle.to })
            }}</b>
            {{ pair.idea.middle }}
          </div>
          <div>
            <b>{{
              t("mixEnd", { a: layout.guest.at(-1)!, b: layout.lead.at(-1)! })
            }}</b>
            {{ pair.idea.last }}
          </div>
        </div>
        <small>{{
          t("mixSlots", {
            lead: layout.lead.join(" → "),
            guest: layout.guest.join(" → ")
          })
        }}</small>
        <div class="choices lu-shortcuts">
          <template v-if="active">
            <button :disabled="locked" @click="locate">
              {{ t("mixLocate", { n: layout.guest[0]! }) }}
            </button>
            <button
              v-if="canUndo"
              class="lu-mix-undo"
              :disabled="locked"
              @click="undo"
            >
              {{ t("mixUndo") }}
            </button>
          </template>
          <template v-else>
            <button class="lu-mix-add" :disabled="locked" @click="add">
              {{
                t(
                  layout.leadPresent
                    ? "mixGuest"
                    : layout.guestPresent
                      ? "mixLead"
                      : "mixBoth"
                )
              }}
            </button>
            <small>{{ t("mixHint") }}</small>
          </template>
        </div>
      </template>
      <small v-else>{{ t("mixBusy") }}</small>
      <details
        class="lu-mix-proof"
        @toggle="proof = ($event.target as HTMLDetailsElement).open"
      >
        <summary>{{ t("mixProof", { n: pair.guest.steps.length }) }}</summary>
        <FusionEpisodeSteps
          v-if="proof"
          :key="pair.book.workId"
          :episode="pair.guest"
          :arcs="layout?.guest"
          :preview="!layout?.guestPresent"
          show-quotes
        />
      </details>
    </div>
  </details>
</template>
