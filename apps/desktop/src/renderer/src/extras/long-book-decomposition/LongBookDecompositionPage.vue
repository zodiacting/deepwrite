<script setup lang="ts">
import {
  writingContinuationPending,
  type WritingContinuationRequest
} from "../../composables/decompositionWritingContinuation";
import { computed, ref, watch, onMounted } from "vue";
import type {
  CatalogSnapshot,
  DecompositionContentRef,
  DecompositionTarget,
  DecompositionRegistryData,
  ModelConfig,
  CreateDecompositionJobInput,
  DecompositionControlInput
} from "@maomaoxiezuo/contracts/renderer";
import AnalysisPageShell from "../analysis-ui/AnalysisPageShell.vue";
import AnalysisSourceControls from "../long-book-analysis/AnalysisSourceControls.vue";
import LongAnalysisSourceSummary from "../long-book-analysis/LongAnalysisSourceSummary.vue";
import DecompositionSetup from "./DecompositionSetup.vue";
import AdaptationImport from "./AdaptationImport.vue";
import DecompositionRangeCard from "./DecompositionRangeCard.vue";
import DecompositionRegistryEditor from "./DecompositionRegistryEditor.vue";
import DecompositionProfileManager from "./DecompositionProfileManager.vue";
import DecompositionProgress from "./DecompositionProgress.vue";
import DecompositionTaskBar from "./DecompositionTaskBar.vue";
import DecompositionDialog from "./DecompositionDialog.vue";
import DecompositionRecordDialog from "./DecompositionRecordDialog.vue";
import DecompositionRefreshButton from "./DecompositionRefreshButton.vue";
import DecompositionNotice from "./DecompositionNotice.vue";
import DecompositionWorkflowGuide from "./DecompositionWorkflowGuide.vue";
import type { LongBookDecompositionController } from "./useLongBookDecomposition";
import { createScopedTranslator } from "../../i18n";
import { getErrorPayload } from "../../i18n/errors";
import { uiMessage } from "../../ui-feedback";
import "../long-book-analysis/long-book-analysis.css";
import "./decomposition.css";
import "./decomposition-tables.css";
import "./decomposition-subtasks.css";
const t = createScopedTranslator("extras.longBookDecomposition");
const props = defineProps<{
  controller: LongBookDecompositionController;
  models: readonly ModelConfig[];
  catalogSnapshot: CatalogSnapshot | null;
}>();
const emit = defineEmits<{
  refreshCatalog: [];
  open: [ref: DecompositionContentRef];
  openTarget: [target: DecompositionTarget];
  openStoryBlockPack: [packId: string];
  openMaterialPack: [bookId: string];
  continueWriting: [request: WritingContinuationRequest];
  openLegacyTransformation: [];
}>();
const adapting = computed(
  () =>
    (props.controller.job.value
      ? props.controller.job.value.writingIntent
      : props.controller.entryWritingIntent.value) === "screenplay_adaptation"
);
const wholeBook = () => ({
  start: 1,
  end: props.controller.source.value?.chapters.length ?? 1
});
const range = ref({
  ...(props.controller.confirmation.value?.range ?? wholeBook())
});
const busy = ref(false);
const setupVersion = ref(0);
const workbench = ref<InstanceType<typeof AnalysisPageShell>>();
function onImported() {
  range.value = wholeBook();
  // Start with a new target, never an old title, reuse-job id or material group.
  setupVersion.value++;
  workbench.value?.$el.scrollTo({ top: 0 });
}
const hasLegacyTasks = ref(false);
const profilesOpen = ref(false);
const deleting = ref(false);
const viewing = ref<{ unitId: string; title: string } | null>(null);
watch(
  () => props.controller.source.value?.id,
  () => {
    range.value = wholeBook();
  }
);
watch(
  range,
  () => {
    props.controller.confirmation.value = null;
  },
  { deep: true }
);
async function action(operation: () => Promise<unknown>) {
  busy.value = true;
  try {
    await operation();
    emit("refreshCatalog");
  } catch (error) {
    uiMessage.error(
      getErrorPayload(error)?.message ??
        (error instanceof Error ? error.message : t("operationFailed"))
    );
  } finally {
    busy.value = false;
  }
}
async function create(
  input: Pick<
    CreateDecompositionJobInput,
    | "mode"
    | "writingIntent"
    | "targetSelection"
    | "autoContinue"
    | "reuseJobId"
    | "maxConcurrency"
  >
) {
  await action(() => props.controller.create(input));
}
async function control(
  which: DecompositionControlInput["action"],
  unitId?: string,
  choice?: "keep-user" | "regenerate"
) {
  await action(async () => {
    await props.controller.control(which, unitId, choice);
    await props.controller.inspect();
  });
}
async function saveRegistry(data: DecompositionRegistryData, confirm: boolean) {
  await action(() => props.controller.saveRegistry(data, confirm));
  if (confirm && props.controller.job.value?.phase === "integrate")
    void props.controller.run();
}
function newTask() {
  props.controller.job.value = null;
}
function openWritingTarget(target: DecompositionTarget) {
  const job = props.controller.job.value;
  if (job?.status === "completed")
    emit("continueWriting", {
      source: { kind: "decomposition", jobId: job.id }
    });
  else emit("openTarget", target);
}
function openMaterials(target: DecompositionTarget) {
  if (target.kind === "long") emit("openMaterialPack", target.bookId);
  else emit("openTarget", target);
}
/** With an open task refresh its progress; otherwise reload tasks and sources. */
function refresh() {
  void loadLegacyTasks();
  return action(() =>
    props.controller.job.value
      ? props.controller.inspect()
      : props.controller.load()
  );
}
async function loadLegacyTasks() {
  const api = globalThis.window?.maomaoxiezuo;
  if (!api) return;
  try {
    hasLegacyTasks.value = (await api.longBookTransformation.list()).length > 0;
  } catch (error) {
    // A history read failure must not block decomposition or hide recovery.
    hasLegacyTasks.value = true;
    uiMessage.error(
      getErrorPayload(error)?.message ??
        (error instanceof Error ? error.message : t("operationFailed"))
    );
  }
}
onMounted(() => {
  void action(() => props.controller.load());
  void loadLegacyTasks();
});
</script>
<template>
  <AdaptationImport
    v-if="controller.adaptationImportOpen.value"
    :controller="controller"
    :disabled="busy || writingContinuationPending"
    @imported="onImported"
  />
  <AnalysisPageShell
    v-show="!controller.adaptationImportOpen.value"
    ref="workbench"
    :title="t(adapting ? 'adaptationTitle' : 'title')"
    :description="t(adapting ? 'adaptationDescription' : 'description')"
    class="long-book-analysis-page long-book-decomposition-page"
  >
    <template #header-actions>
      <AnalysisSourceControls
        v-if="!controller.job.value && !controller.adaptationImportOpen.value"
        :controller="controller"
        :disabled="busy || controller.sourceSaving.value"
        :manage-label="t('profiles')"
        @manage-presets="profilesOpen = true"
      >
        <DecompositionRefreshButton
          :disabled="controller.isBusy.value || busy"
          @click="refresh"
        />
        <DecompositionNotice />
      </AnalysisSourceControls>
      <div v-else class="analysis-header-actions">
        <DecompositionNotice />
        <DecompositionRefreshButton
          :disabled="controller.isBusy.value || busy"
          @click="refresh"
        />
      </div>
      <button
        v-if="hasLegacyTasks"
        data-action="legacy-transformation"
        type="button"
        :title="t('legacyTransformationHelp')"
        @click="emit('openLegacyTransformation')"
      >
        {{ t("legacyTransformationTasks") }}
      </button>
    </template>
    <DecompositionWorkflowGuide :controller="controller" />
    <DecompositionTaskBar
      v-if="controller.jobs.value.length || controller.job.value"
      :controller="controller"
      :catalog="catalogSnapshot"
      :disabled="controller.isBusy.value || busy"
      @select="(id) => action(() => controller.selectJob(id))"
      @new-task="newTask"
      @remove="deleting = true"
    />
    <template v-if="!controller.job.value">
      <LongAnalysisSourceSummary
        :controller="controller"
        :empty-title="t('sourceEmptyTitle')"
        :empty-help="t('sourceEmptyHelp')"
        :empty-chips="['TXT / Markdown', t('sourceChips')]"
      />
      <DecompositionRangeCard
        v-if="controller.source.value"
        v-model:range="range"
        :controller="controller"
        :disabled="busy || controller.sourceDeleting.value"
        @save="action(() => controller.saveSource())"
        @confirm="action(() => controller.confirm(range))"
      />
      <DecompositionSetup
        :key="setupVersion"
        :controller="controller"
        :models="models"
        :catalog="catalogSnapshot"
        :range="range"
        :disabled="busy || controller.sourceDeleting.value"
        @create="create"
      />
    </template>
    <template v-else>
      <DecompositionProgress
        :controller="controller"
        :disabled="busy || controller.isBusy.value"
        :task-pending="busy"
        :writing-pending="writingContinuationPending"
        @control="control"
        @view="(unitId, title) => (viewing = { unitId, title })"
        @open-target="openWritingTarget"
        @open-story-block-pack="emit('openStoryBlockPack', $event)"
        @open-materials="openMaterials"
        @run="controller.run()"
        @stop="action(() => controller.stop())"
      />
      <DecompositionRegistryEditor
        v-if="
          controller.job.value.phase === 'registry_review' &&
          controller.registry.value
        "
        :registry="controller.registry.value"
        :profile="controller.job.value.profile"
        :disabled="busy"
        @save="saveRegistry"
      />
    </template>
    <DecompositionRecordDialog
      v-if="viewing"
      :controller="controller"
      :unit-id="viewing.unitId"
      :title="viewing.title"
      @close="viewing = null"
      @open="
        viewing = null;
        emit('open', $event);
      "
    />
    <DecompositionProfileManager
      :open="profilesOpen"
      :controller="controller"
      @close="profilesOpen = false"
    />
  </AnalysisPageShell>
  <DecompositionDialog
    v-if="deleting"
    danger
    :title="t('deleteJob')"
    :message="t('deleteHelp')"
    :confirm-label="t('remove')"
    :cancel-label="t('cancel')"
    @cancel="deleting = false"
    @confirm="
      deleting = false;
      control('delete');
    "
  />
</template>
