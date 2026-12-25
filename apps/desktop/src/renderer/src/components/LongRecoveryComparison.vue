<script setup lang="ts">
import { ref, shallowRef } from "vue";
import type { LongEditorRecoveryRecord } from "../composables/useLongEditorRecovery";
import { createScopedTranslator } from "../i18n";
const t = createScopedTranslator("workspace.longEditorRecovery");
const props = defineProps<{
  copies: LongEditorRecoveryRecord[];
  content: string;
  title: string;
  disabled: boolean;
}>();
const emit = defineEmits<{
  restore: [copy: LongEditorRecoveryRecord];
  discard: [copy: LongEditorRecoveryRecord];
}>();
const dialog = ref<HTMLDialogElement>();
const selected = shallowRef<LongEditorRecoveryRecord>();
function open(copy: LongEditorRecoveryRecord) {
  selected.value = copy;
  dialog.value?.showModal();
}
function decide(action: "restore" | "discard") {
  const copy = selected.value;
  if (!copy || props.disabled || !props.copies.includes(copy)) return;
  if (action === "restore") emit("restore", copy);
  else if (window.confirm(t("confirmDiscard"))) emit("discard", copy);
  else return;
  dialog.value?.close();
}
</script>
<template>
  <div class="recovery-notice">
    <span>{{ t("anotherCopy") }}</span>
    <button type="button" @click="open(copies[0]!)">{{ t("compare") }}</button>
    <dialog
      ref="dialog"
      :aria-label="t('compare')"
      @keydown.stop
      @close="selected = undefined"
    >
      <template v-if="selected">
        <strong>{{ title }} · {{ t("compare") }}</strong>
        <p>{{ t("separate") }}</p>
        <select
          v-if="copies.length > 1"
          v-model="selected"
          :aria-label="t('unsaved')"
        >
          <option v-for="(copy, index) in copies" :key="index" :value="copy">
            {{ new Date(copy.timestamp).toLocaleString() }}
          </option>
        </select>
        <div class="versions">
          <label
            >{{ t("current") }}<textarea readonly :value="content" />
          </label>
          <label
            >{{ t("unsaved") }} ·
            {{ new Date(selected.timestamp).toLocaleString()
            }}<textarea readonly :value="selected.content" />
          </label>
        </div>
        <footer>
          <button type="button" :disabled="disabled" @click="decide('discard')">
            {{ t("discard") }}
          </button>
          <button type="button" @click="dialog?.close()">
            {{ t("later") }}
          </button>
          <button
            type="button"
            :disabled="disabled || selected.content === content"
            @click="decide('restore')"
          >
            {{ t("useCopy") }}
          </button>
        </footer>
      </template>
    </dialog>
  </div>
</template>
<style scoped>
.recovery-notice,
footer {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.recovery-notice {
  padding: 6px 12px;
  background: var(--accent-soft);
  font-size: 0.9rem;
}
button,
select,
dialog,
textarea {
  border: 1px solid var(--theme-line);
  color: var(--text-primary);
  background: var(--surface-main);
  border-radius: 8px;
}
button,
select {
  padding: 5px 10px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.55;
  cursor: default;
}
dialog {
  margin: auto;
  width: min(92vw, 960px);
  padding: 20px;
  max-height: 90vh;
}
dialog::backdrop {
  background: rgb(0 0 0 / 34%);
}
.versions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  gap: 12px;
  margin: 16px 0;
}
textarea {
  display: block;
  width: 100%;
  height: min(45vh, 420px);
  margin-top: 6px;
  padding: 12px;
  font: inherit;
  line-height: 1.7;
  resize: vertical;
}
footer {
  justify-content: flex-end;
}
footer button:first-child {
  margin-right: auto;
}
footer button:last-child {
  background: var(--accent-soft);
  color: var(--accent);
}
</style>
