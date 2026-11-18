<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import type {
  ModelConfig,
  TransformationTarget
} from "@maomaoxiezuo/contracts/renderer";
import {
  writingContinuationPending,
  type WritingContinuationRequest
} from "../../composables/decompositionWritingContinuation";
import AnalysisPageShell from "../analysis-ui/AnalysisPageShell.vue";
import AnalysisModelSettings from "../analysis-ui/AnalysisModelSettings.vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { transformationT as t } from "./labels";
import { useLongBookTransformationStore } from "./useLongBookTransformation";
import PlanEditor from "./PlanEditor.vue";
import TransformationOutcome from "./TransformationOutcome.vue";
import TransformationWorkList from "./TransformationWorkList.vue";
import { retryFailedTransformationUnit } from "./retry-failed-unit";
import { summarizeTransformationReviews } from "./review-summary";
import "../analysis-ui/analysis-ui.css";
import "./transformation.css";

const props = defineProps<{
  models: readonly ModelConfig[];
  preferredModelId: string | null;
  initialJobId?: string | null;
}>();
const emit = defineEmits<{
  refreshCatalog: [];
  continueWriting: [request: WritingContinuationRequest];
  decompose: [];
  openTarget: [target: TransformationTarget];
}>();
const store = useLongBookTransformationStore();
const availableModels = computed(() =>
  props.models.filter((model) => model.enabled !== false)
);
const selectedModel = computed(() =>
  availableModels.value.find(({ id }) => id === store.modelId)
);
const jobOptions = computed(() =>
  store.jobs.map((job) => ({
    value: job.id,
    label: job.sourceTitle,
    description: `${t(job.kind === "screenplay_adaptation" ? "screenplay" : "condensation")} · ${t(job.status === "completed" ? "statusCompleted" : job.status === "running" ? "statusRunning" : job.status === "stopped" ? "statusStopped" : job.status === "failed" ? "statusFailed" : "statusIdle")} · ${job.options.targetTitle}`
  }))
);
const job = computed(() => store.job);
const unitEntries = computed(() => job.value?.units ?? []);
const doneCount = computed(
  () => unitEntries.value.filter(({ status }) => status === "done").length
);
const percent = computed(() =>
  unitEntries.value.length
    ? Math.floor((doneCount.value * 100) / unitEntries.value.length)
    : 0
);
const phaseKey = computed(() => {
  const phase = job.value?.phase;
  if (phase === "plan_review") return "phasePlanReview";
  if (phase === "completed") return "phaseCompleted";
  if (phase === "structure") return "phasePlan";
  if (phase === "draft") return "phaseDraft";
  if (phase === "review") return "phaseReview";
  return "phaseDiagnose";
});
const busy = computed(() => store.busy);
const reviewUnits = computed(() =>
  unitEntries.value.filter(({ phase }) => phase === "review")
);
const reviewSummary = computed(() =>
  summarizeTransformationReviews(job.value, store.records)
);
const reviewResults = computed(() => reviewSummary.value.results);
const reviewComplete = computed(() => reviewSummary.value.complete);
const reviewIssueCount = computed(() => reviewSummary.value.issueCount);
const drafts = computed(() =>
  unitEntries.value.filter(
    ({ phase, status }) => phase === "draft" && status === "done"
  )
);
const sourceChapterCount = computed(
  () => job.value?.sourceChapterCount ?? store.source?.chapterCount ?? 0
);
watch(
  availableModels,
  (models) => {
    if (models.some(({ id }) => id === store.modelId)) return;
    store.modelId =
      models.find(({ id }) => id === props.preferredModelId)?.id ??
      models[0]?.id ??
      "";
  },
  { immediate: true }
);
let previousModelId = store.modelId;
watch(
  selectedModel,
  (model) => {
    if (!model?.reasoning) store.thinkingLevel = "off";
    else if (
      model.id !== previousModelId ||
      (store.thinkingLevel !== "off" &&
        !model.thinkingLevelOptions.includes(store.thinkingLevel))
    )
      store.thinkingLevel = model.defaultThinkingLevel;
    previousModelId = model?.id ?? "";
  },
  { immediate: true, flush: "sync" }
);
watch(
  () => ({
    jobId: job.value?.id,
    reviewIds: reviewUnits.value
      .filter(({ status }) => status === "done")
      .map(({ id }) => id)
      .join("|")
  }),
  async ({ reviewIds }) => {
    for (const id of reviewIds.split("|").filter(Boolean)) {
      if (!store.records[id]) await store.protect(() => store.readUnit(id));
    }
  },
  { immediate: true }
);
watch(
  () => job.value?.target,
  (target) => {
    if (target) emit("refreshCatalog");
  }
);
onMounted(
  () =>
    void store.protect(async () => {
      await store.load(props.initialJobId ?? undefined, { historyOnly: true });
      if (!store.job && store.jobs[0]) await store.selectJob(store.jobs[0].id);
    })
);
async function continueSavedTask() {
  await store.protect(async () => {
    const current = job.value;
    if (
      !current ||
      busy.value ||
      current.status === "running" ||
      writingContinuationPending.value
    )
      return;
    if (store.planDirty) await store.savePlan();
    emit("continueWriting", { jobId: current.id });
  });
}
async function openUnit(id: string) {
  await store.protect(() => store.readUnit(id));
}
async function selectModel(modelId: string) {
  const model = availableModels.value.find(({ id }) => id === modelId);
  if (!model) return;
  const thinkingLevel = model.reasoning ? model.defaultThinkingLevel : "off";
  if (job.value)
    await store.protect(() => store.updateModel(modelId, thinkingLevel));
  else {
    store.modelId = modelId;
    store.thinkingLevel = thinkingLevel;
  }
}
async function selectThinkingLevel(thinkingLevel: typeof store.thinkingLevel) {
  if (job.value)
    await store.protect(() =>
      store.updateModel(job.value!.modelId, thinkingLevel)
    );
  else store.thinkingLevel = thinkingLevel;
}
async function run() {
  await store.protect(async () => {
    await store.run();
    if (store.job?.target) emit("refreshCatalog");
  });
}
async function approve() {
  await store.protect(async () => {
    await store.approvePlan();
    if (store.job?.target) emit("refreshCatalog");
  });
}
async function control(
  action: "retry" | "keep-user" | "regenerate",
  unitId?: string
) {
  await store.protect(async () => {
    await store.control(action, unitId);
    if (store.job?.target) emit("refreshCatalog");
  });
}
async function retryFailed() {
  const current = job.value;
  if (!current || busy.value) return;
  await retryFailedTransformationUnit(current, (unitId) =>
    control("retry", unitId)
  );
}
</script>

<template>
  <AnalysisPageShell
    class="long-book-transformation-page transformation-page"
    :title="t('legacyTitle')"
    :description="t('legacyHelp')"
  >
    <template #header-actions>
      <div class="analysis-header-actions">
        <button type="button" @click="emit('decompose')">
          {{ t("backToDecomposition") }}
        </button>
        <button
          type="button"
          :disabled="busy || store.loading"
          :aria-label="t('refresh')"
          @click="
            store.protect(() => store.load(undefined, { historyOnly: true }))
          "
        >
          {{ t("refresh") }}
        </button>
      </div>
    </template>
    <section
      v-if="job"
      class="analysis-card transformation-card transformation-model-card"
      :aria-label="t('model')"
    >
      <h2>{{ t("model") }}</h2>
      <AnalysisModelSettings
        field
        :model-id="job?.modelId ?? store.modelId"
        :thinking-level="job?.thinkingLevel ?? store.thinkingLevel"
        :models="availableModels"
        :disabled="
          busy || job?.status === 'running' || job?.status === 'completed'
        "
        :label="t('model')"
        @update:modelId="selectModel"
        @update:thinkingLevel="selectThinkingLevel"
      />
      <p class="transformation-muted">{{ t("modelHelp") }}</p>
    </section>
    <section
      v-if="store.jobs.length"
      class="analysis-card transformation-heading"
    >
      <h2>{{ t("previousJobs") }}</h2>
      <PopupSelect
        class="transformation-job-select"
        :model-value="job?.id ?? ''"
        :options="jobOptions"
        :accessible-label="t('chooseJob')"
        :placeholder="t('chooseJob')"
        :disabled="busy"
        @update:model-value="
          store.protect(() => store.selectJob(String($event)))
        "
      />
    </section>

    <p v-if="!store.loading && !store.jobs.length" class="transformation-muted">
      {{ t("legacyEmpty") }}
    </p>

    <template v-if="job">
      <section class="analysis-card transformation-card">
        <div class="transformation-heading">
          <div>
            <p class="analysis-eyebrow">
              {{
                t(
                  job.kind === "screenplay_adaptation"
                    ? "screenplay"
                    : "condensation"
                )
              }}
            </p>
            <h2>{{ job.options.targetTitle }}</h2>
          </div>
          <span class="transformation-badge">{{ t(phaseKey) }}</span>
        </div>
        <p class="transformation-muted">
          {{ t("source") }}：{{ job.sourceTitle }} ·
          {{
            t("sourceDetail", {
              chapters: sourceChapterCount,
              characters: job.sourceCharacters
            })
          }}
        </p>
        <p v-if="job.options.brief" class="transformation-readable">
          {{ job.options.brief }}
        </p>
        <progress
          class="transformation-progress"
          :value="percent"
          max="100"
          :aria-label="
            t('progress', { done: doneCount, total: unitEntries.length })
          "
        />
        <div class="transformation-heading">
          <span>{{
            t("progress", { done: doneCount, total: unitEntries.length })
          }}</span
          ><span>{{ percent }}%</span>
        </div>
        <p v-if="job.lastError" class="transformation-note">
          {{ t("lastError") }}：{{ job.lastError }}
        </p>
        <p
          v-if="job.status === 'running' || store.running"
          class="transformation-muted"
        >
          {{ t("stopBeforeConversation") }}
        </p>
        <div class="transformation-actions">
          <button
            type="button"
            class="analysis-primary-button"
            :disabled="
              busy ||
              store.loading ||
              job.status === 'running' ||
              writingContinuationPending
            "
            @click="continueSavedTask"
          >
            {{ t("continueSavedTask") }}
          </button>
          <button
            v-if="job.status === 'running' || store.running"
            type="button"
            :disabled="store.stopping"
            @click="store.protect(() => store.stop())"
          >
            {{ t("stop") }}
          </button>
          <button
            v-else-if="
              job.status !== 'completed' && job.phase !== 'plan_review'
            "
            type="button"
            class="analysis-primary-button"
            :disabled="busy"
            @click="
              unitEntries.some(({ status }) => status === 'failed')
                ? retryFailed()
                : run()
            "
          >
            {{
              unitEntries.some(({ status }) => status === "failed")
                ? t("retry")
                : t("resume")
            }}
          </button>
          <button
            v-if="job.target"
            type="button"
            class="analysis-primary-button"
            @click="emit('openTarget', job.target)"
          >
            {{ t("openTarget") }}
          </button>
        </div>
        <TransformationWorkList
          :units="unitEntries"
          :records="store.records"
          @open-unit="openUnit"
          @keep-user="control('keep-user', $event)"
          @regenerate="control('regenerate', $event)"
        />
      </section>

      <section
        v-if="job.phase === 'plan_review' && store.plan"
        class="analysis-card transformation-card"
      >
        <div class="transformation-heading">
          <h2>{{ t("planTitle") }}</h2>
          <span v-if="store.planDirty" class="transformation-badge">{{
            t("unsavedPlan")
          }}</span>
        </div>
        <PlanEditor v-model="store.plan" :disabled="busy" />
        <div class="transformation-actions">
          <button
            type="button"
            :disabled="busy || !store.planDirty"
            @click="store.discardEdits()"
          >
            {{ t("discardEdits") }}
          </button>
          <button
            type="button"
            :disabled="busy || !store.planDirty"
            @click="store.protect(() => store.savePlan())"
          >
            {{ t("savePlan") }}
          </button>
          <button
            type="button"
            class="analysis-primary-button"
            :disabled="busy"
            @click="approve"
          >
            {{ t("approvePlan") }}
          </button>
        </div>
      </section>

      <TransformationOutcome
        v-if="job.phase === 'completed'"
        :review-complete="reviewComplete"
        :review-issue-count="reviewIssueCount"
        :review-results="reviewResults"
        :drafts="drafts"
        :sections="job.plan?.sections ?? []"
        :records="store.records"
        @open-unit="openUnit"
      />
    </template>
  </AnalysisPageShell>
</template>
