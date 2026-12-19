<script setup lang="ts">
import { computed, ref } from "vue";
import type { LineupController } from "../composables/useFusionLineup";
import { sourceT as t } from "../i18n/fusionSources";
import { lineT } from "../i18n/fusionLineup";
import {
  currentSample,
  openingText,
  sampleLimit
} from "../utils/fusionOpeningSample";
const props = defineProps<{
  state: LineupController;
  locked: boolean;
  canExpand: boolean;
}>();
const version = computed(() => props.state.version!);
const text = computed(() => currentSample(version.value.story)?.text ?? "");
const blocked = computed(
  () =>
    props.locked || !!props.state.rewrite || !!props.state.review?.issues.length
);
const dialog = ref<HTMLDialogElement>();
const draft = ref("");
const issue = ref("");
function edit() {
  if (blocked.value) return;
  draft.value = text.value;
  issue.value = "";
  dialog.value?.showModal();
}
function save() {
  if (blocked.value || text.value === draft.value.trim()) return;
  issue.value = props.state.editSample(version.value, draft.value);
  if (!issue.value) dialog.value?.close();
}
</script>
<template>
  <div class="fo-prose">{{ openingText(version.story) }}</div>
  <small v-if="state.canStartBook && !state.track?.batches.length">{{
    t("sampleStart")
  }}</small>
  <details class="fo-sample">
    <summary>{{ t(text ? "sampleOptions" : "sampleContinue") }}</summary>
    <p>
      {{ t(state.track?.batches.length ? "sampleOutline" : "sampleLocal") }}
    </p>
    <div class="choices">
      <button type="button" :disabled="blocked" @click="edit">
        {{ t(text ? "sampleEdit" : "sampleOwn") }}
      </button>
      <template v-if="canExpand && state.sampleCost && !state.changed">
        <button
          type="button"
          :disabled="blocked"
          @click="void state.sampleNow()"
        >
          {{ t(text ? "sampleOther" : "sampleWrite") }}
        </button>
        <small>{{ t("samplePrice", { n: state.sampleCost }) }}</small>
      </template>
    </div>
  </details>
  <dialog
    ref="dialog"
    class="lu-round-edit transient-scrollbar"
    :aria-label="t('sampleEdit')"
    @keydown.stop
  >
    <form class="sf-stack" @submit.prevent="save">
      <div class="fo-prose">{{ version.story.hook }}</div>
      <label
        >{{ t("sampleLabel") }}
        <textarea
          name="opening-sample"
          v-model="draft"
          rows="9"
          autofocus
          :maxlength="sampleLimit"
          :placeholder="t('sampleExample')"
          @input="issue = ''"
        />
      </label>
      <small>{{ t(text ? "sampleRemove" : "sampleLocal") }}</small>
      <strong v-if="issue" role="alert" class="lu-missing">{{ issue }}</strong>
      <div class="choices">
        <button type="button" @click="dialog?.close()">
          {{ lineT("discardEdit") }}
        </button>
        <button
          class="primary"
          type="submit"
          :disabled="blocked || draft.trim() === text"
        >
          {{ t(!draft.trim() && text ? "sampleClear" : "sampleKeep") }}
        </button>
      </div>
    </form>
  </dialog>
</template>
<style scoped>
.fo-prose {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.9;
  max-width: 43em;
}
.fo-sample {
  margin-bottom: 6px;
  line-height: 1.6;
}
.fo-sample summary {
  cursor: pointer;
  color: var(--accent);
}
.fo-sample p {
  margin: 6px 0;
}
</style>
