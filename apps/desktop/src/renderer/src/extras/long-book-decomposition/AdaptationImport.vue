<script setup lang="ts">
import { onBeforeUnmount,onMounted,ref,computed } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import {uiMessage} from "../../ui-feedback";
import {formatError} from "../../i18n/errors";
import { createScopedTranslator } from "../../i18n";
import AnalysisPageShell from "../analysis-ui/AnalysisPageShell.vue";
import AnalysisSourceControls from "../long-book-analysis/AnalysisSourceControls.vue";
import type { LongBookDecompositionController } from "./useLongBookDecomposition";

const t = createScopedTranslator("extras.longBookDecomposition");
const props = defineProps<{
  controller: LongBookDecompositionController;
  disabled: boolean;
}>();
const emit = defineEmits<{ imported: [] }>();
let closed = false;
const picker = props.controller.createAdaptationPicker(() => closed);
onBeforeUnmount(() => {
  closed = true;
});
const paste=ref("");const selected=ref("");const busy=ref(false);
const books=ref<Awaited<ReturnType<typeof picker.listBooks>>>([]);
const choices=computed(()=>books.value.map(b=>({value:b.id,label:`${t(b.kind==="short"?"shortBook":"longBook")} · ${b.title}`})));
async function load(action:()=>Promise<unknown>){
 if(busy.value||closed||props.disabled||picker.isBusy.value)return;
 busy.value=true;
 try{await action();}catch(error){if(!closed)uiMessage.error(formatError(error,t("importFailed")));}finally{busy.value=false;}
}
function selectBook(id:string){selected.value=id;const book=books.value.find(b=>b.id===id);if(book)void load(()=>picker.selectBook(book));}
onMounted(async()=>{try{books.value=await picker.listBooks();const id=props.controller.adaptationBookId.value;if(id&&!closed)selectBook(id);}catch{if(!closed)uiMessage.error(t("importFailed"));}});
function accept(light:boolean) {
  if (!busy.value&&!props.disabled && picker.accept(light)) emit("imported");
}
const steps = ["Range", "Read", "Script"] as const;
</script>

<template>
  <AnalysisPageShell
    :title="t('importTitle')"
    :description="t('importSummary')"
    class="long-book-analysis-page adaptation-import"
  >
    <template #header-actions>
      <button
        type="button"
        @click="controller.adaptationImportOpen.value = false"
      >
        {{
          t(
            controller.job.value || controller.source.value
              ? "importReturn"
              : "importHistory"
          )
        }}
      </button>
    </template>
    <section class="analysis-card">
      <header class="analysis-card-heading">
        <h2>{{ t("importPick") }}</h2>
      </header>
      <AnalysisSourceControls
        :controller="picker"
        :disabled="disabled||busy"
        picker-only
      />
      <div class="import-extra">
        <PopupSelect :model-value="selected" :options="choices" :accessible-label="t('inApp')" :placeholder="t('inApp')" :disabled="busy||disabled||picker.isBusy.value" @change="selectBook(String($event))" />
        <details><summary>{{t('paste')}}</summary>
        <textarea v-model="paste" rows="6" :aria-label="t('paste')" />
        <button type="button" :disabled="disabled||busy||picker.isBusy.value||!paste.trim()" @click="load(()=>picker.chooseSource('txt',{name:t('pasted'),text:paste}))">{{t('importPaste')}}</button></details>
        <div v-if="picker.source.value" class="routes"><strong>{{picker.source.value.name}}</strong>
        <button type="button" :disabled="disabled||busy||picker.isBusy.value" @click="accept(true)">{{t('light')}}</button>
        <button type="button" :disabled="disabled||busy||picker.isBusy.value" @click="accept(false)">{{t('deep')}}</button></div>
      </div>
      <p class="import-note">
        {{
          t(
            controller.sourceDirty.value
              ? "importDirty"
              : controller.importLocked.value
                ? "importLocked"
                : "importFormats"
          )
        }}
      </p>
    </section>
    <ol class="analysis-card import-steps">
      <li v-for="(step, index) in steps" :key="step">
        <span aria-hidden="true">{{ index + 1 }}</span>
        <div>
          <strong>{{ t(`import${step}`) }}</strong>
          <p>{{ t(`import${step}Help`) }}</p>
        </div>
      </li>
    </ol>
    <p class="import-note">{{ t("importExisting") }}</p>
  </AnalysisPageShell>
</template>

<style scoped>
.import-extra,.routes{display:grid;gap:10px;margin-top:1rem}
.import-extra textarea{width:100%;padding:8px;background:var(--surface-main);border:1px solid var(--theme-line);color:var(--text-primary);font:inherit}
.import-extra button{padding:10px;border:1px solid var(--theme-line);border-radius:8px;background:var(--surface-main);color:var(--text-primary);text-align:left}
.import-extra button:hover{background:var(--surface-hover)}.import-extra button:disabled{opacity:.55}

.adaptation-import :deep(.analysis-page-controls) {
  justify-content: flex-start;
  flex-wrap: wrap;
}
.adaptation-import :deep(.analysis-page-actions) {
  order: -1;
  border: 0;
  padding: 0;
}
.adaptation-import :deep(.analysis-page-actions button) {
  border-color: var(--theme-line);
  white-space: normal;
}
.adaptation-import :deep(.analysis-page-actions .analysis-primary-button) {
  color: var(--surface-main);
  background: var(--text-primary);
}
.import-steps {
  display: grid;
  gap: 20px;
  margin: 0;
  list-style: none;
}
.import-steps li {
  display: flex;
  gap: 12px;
}
.import-steps li > span {
  display: grid;
  place-items: center;
  width: 1.85rem;
  height: 1.85rem;
  flex: none;
  border-radius: 50%;
  color: var(--text-primary);
  background: var(--accent-soft);
}
.import-steps p,
.import-note {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 0.928571rem;
  line-height: 1.65;
}
.analysis-card .import-note {
  margin-top: 12px;
}
</style>
