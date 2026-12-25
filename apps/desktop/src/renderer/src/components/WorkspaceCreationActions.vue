<script setup lang="ts">
import { computed, ref } from "vue";
import { createScopedTranslator } from "../i18n";
const t = createScopedTranslator("workspace.scriptAdaptation");
const props = defineProps<{
  book?:
    | {
        id: string;
        title: string;
        kind: "long" | "short" | "script";
        linked: boolean;
      }
    | undefined;
  scripts: { id: string; title: string }[];
  backTitle?: string | undefined;
  guideOpen: boolean;
  fusionAvailable: boolean;
  lookingUp?: boolean;
  lookupFailed?: boolean;
}>();
const emit = defineEmits<{
  lookup: [];
  analyze: [];
  resume: [id: string];
  guide: [];
  fusion: [];
  back: [];
}>();
const picker = ref<HTMLDialogElement>();
const script = computed(() => props.book?.kind === "script");
function choose() {
  if (!props.book || props.book.linked || !picker.value || picker.value.open)
    return;
  picker.value.showModal();
  if (!script.value) emit("lookup");
}
defineExpose({ choose });
</script>
<template>
  <nav class="creation-actions" :aria-label="t('actions')">
    <button
      v-if="backTitle"
      type="button"
      class="back"
      :title="backTitle"
      @click="emit('back')"
    >
      ← {{ t("back", { title: backTitle }) }}
    </button>
    <strong v-if="book" :title="book.title">{{ book.title }}</strong>
    <span class="spacer" />
    <template v-if="book">
      <button v-if="fusionAvailable" type="button" @click="emit('fusion')">
        {{ t("fusion") }}
      </button>
      <button
        v-if="script"
        type="button"
        :aria-expanded="guideOpen"
        @click="emit('guide')"
      >
        {{ t(book.linked ? "plan" : "tools") }}
      </button>
      <button
        v-if="!book.linked"
        type="button"
        class="adapt"
        aria-haspopup="dialog"
        @click="choose"
      >
        {{ t(script ? "fromNovel" : "toScript") }}
      </button>
      <dialog
        ref="picker"
        :aria-label="t(script ? 'fromNovel' : 'toScript')"
        @keydown.stop
      >
        <header>
          <strong>{{ t(script ? "fromNovel" : "toScript") }}</strong
          ><button type="button" @click="picker?.close()">
            {{ t("close") }}
          </button>
        </header>
        <p>{{ t(script ? "separate" : "novelHint") }}</p>
        <p v-if="lookingUp" role="status">{{ t("lookingUp") }}</p>
        <p v-else-if="lookupFailed" role="alert">{{ t("lookupFailed") }}</p>
        <p v-else-if="!script && !scripts.length">{{ t("noLink") }}</p>
        <section v-if="scripts.length">
          <strong>{{ t("resume") }}</strong>
          <button
            v-for="item in scripts"
            :key="item.id"
            type="button"
            @click="
              picker?.close();
              emit('resume', item.id);
            "
          >
            {{ item.title }} →
          </button>
        </section>
        <button
          type="button"
          class="adapt"
          :disabled="lookingUp"
          @click="
            picker?.close();
            emit('analyze');
          "
        >
          {{ t(script ? "choose" : "analyze") }}
        </button>
      </dialog>
    </template>
  </nav>
</template>
<style scoped>
.creation-actions,
header {
  display: flex;
  align-items: center;
  gap: 6px;
}
.creation-actions {
  position: absolute;
  inset: 0 0 auto;
  height: var(--creation-bar-height);
  min-width: 0;
  padding: 0 14px;
  border-bottom: 1px solid var(--theme-line);
  background: var(--surface-main);
  color: var(--text-primary);
  font-size: 0.9rem;
}
.creation-actions > strong,
.back {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.spacer {
  flex: 1;
}
.creation-actions {
  -webkit-app-region: drag;
}
html[data-platform="darwin"] .creation-actions {
  padding-left: 86px;
}
dialog,
button {
  -webkit-app-region: no-drag;
}
button {
  padding: 5px 10px;
  cursor: pointer;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font: inherit;
}
nav > button:not(.back) {
  flex: none;
  white-space: nowrap;
}
.back {
  max-width: 40%;
  color: var(--accent);
}
button:disabled {
  opacity: 0.55;
  cursor: wait;
}
button:hover {
  background: var(--surface-hover);
}
button:focus-visible {
  outline: 2px solid var(--accent);
}
.adapt,
button[aria-expanded="true"] {
  background: var(--accent-soft);
  color: var(--accent);
}
.adapt:hover {
  border-color: var(--accent);
}
dialog {
  margin: auto;
  max-width: min(92vw, 450px);
  width: 100%;
  max-height: 85vh;
  padding: 20px;
  background: var(--surface-main);
  color: var(--text-primary);
  border: 1px solid var(--theme-line);
  border-radius: 14px;
}
dialog::backdrop {
  background: rgb(0 0 0 / 30%);
}
header {
  justify-content: space-between;
  font-size: 1rem;
}
p {
  color: var(--text-secondary);
  line-height: 1.7;
  margin: 12px 0 18px;
}
section {
  display: grid;
  gap: 6px;
  margin-bottom: 18px;
}
section button {
  text-align: start;
  overflow-wrap: anywhere;
  border-color: var(--theme-line);
}
</style>
