import { computed, onScopeDispose, ref, watch } from "vue";
import { defineStore } from "pinia";
import {
  DEFAULT_TRANSFORMATION_PROFILE,
  type TransformationControlInput,
  type TransformationJob,
  type TransformationKind,
  type TransformationPlan,
  type TransformationSource,
  type TransformationSourceView,
  type TransformationUnitRecord,
  type ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import { formatError } from "../../i18n/errors";
import { uiMessage } from "../../ui-feedback";
import { createTransformationRun } from "./run";
import {
  longBookTransformationLaunchJobId,
  longBookTransformationRunning
} from "./activity";
import { transformationT as t } from "./labels";

function api() {
  const value = globalThis.window?.maomaoxiezuo;
  if (!value) throw new Error(t("unavailable"));
  return value;
}
const copyPlan = (value: TransformationPlan) =>
  JSON.parse(JSON.stringify(value)) as TransformationPlan;
function copyTransformationSource(
  source: TransformationSource
): TransformationSource {
  switch (source.kind) {
    case "decomposition":
      return { kind: source.kind, jobId: source.jobId };
    case "long":
      return { kind: source.kind, bookId: source.bookId };
    case "imported":
      return {
        kind: source.kind,
        sourceId: source.sourceId,
        sourceRevision: source.sourceRevision,
        confirmationId: source.confirmationId
      };
  }
}
export const sourceKey = (source: TransformationSource) =>
  JSON.stringify(source);

export const useLongBookTransformationStore = defineStore(
  "long-book-transformation",
  () => {
    const sources = ref<TransformationSourceView[]>([]);
    const sourceId = ref("");
    const jobs = ref<TransformationJob[]>([]);
    const job = ref<TransformationJob | null>(null);
    const kind = ref<TransformationKind>("screenplay_adaptation");
    const screenplayFormat = ref<"short_drama" | "television" | "film">(
      "short_drama"
    );
    const fidelity = ref<"faithful" | "balanced" | "free">("balanced");
    const modelId = ref("");
    const thinkingLevel = ref<ThinkingLevel>("off");
    const targetTitle = ref("");
    const targetUnits = ref(30);
    const targetCharacters = ref(60_000);
    const episodeMinutes = ref(2);
    const brief = ref("");
    const preserveCharacters = ref("");
    const preservePlotLines = ref("");
    const plan = ref<TransformationPlan | null>(null);
    const records = ref<Record<string, TransformationUnitRecord>>({});
    const loading = ref(false);
    const saving = ref(false);
    const source = computed(() =>
      sources.value.find((item) => sourceKey(item.source) === sourceId.value)
    );
    const planDirty = computed(
      () =>
        Boolean(plan.value) &&
        JSON.stringify(plan.value) !== JSON.stringify(job.value?.plan)
    );
    function update(next: TransformationJob) {
      if (job.value?.id !== next.id || !planDirty.value)
        plan.value = next.plan ? copyPlan(next.plan) : null;
      job.value = next;
      modelId.value = next.modelId;
      thinkingLevel.value = next.thinkingLevel;
      const index = jobs.value.findIndex(({ id }) => id === next.id);
      if (index < 0) jobs.value.unshift(next);
      else jobs.value[index] = next;
    }
    const runner = createTransformationRun({
      api,
      current: () => job.value,
      update
    });
    const busy = computed(() => runner.running.value || saving.value);
    watch(
      runner.running,
      (value) => (longBookTransformationRunning.value = value),
      { immediate: true }
    );
    const unsubscribe = globalThis.window?.maomaoxiezuo?.events.subscribe(
      runner.handleEvent
    );
    async function protect<T>(operation: () => Promise<T>): Promise<void> {
      try {
        await operation();
      } catch (error) {
        uiMessage.error(formatError(error, t("error")));
      }
    }
    function selectSource(key: string) {
      if (busy.value) return;
      sourceId.value = key;
      const selected = source.value;
      if (selected)
        targetTitle.value = t(
          kind.value === "screenplay_adaptation"
            ? "defaultScreenplay"
            : "defaultCondensation",
          { title: selected.title }
        );
    }
    function launch(source: TransformationSource) {
      if (busy.value) return;
      job.value = null;
      plan.value = null;
      records.value = {};
      selectSource(sourceKey(source));
    }
    async function load(
      preferredJobId?: string,
      options: { historyOnly?: boolean } = {}
    ) {
      loading.value = true;
      try {
        const [nextSources, nextJobs] = await Promise.all([
          options.historyOnly
            ? Promise.resolve([])
            : api().longBookTransformation.listSources(),
          api().longBookTransformation.list()
        ]);
        sources.value = nextSources;
        jobs.value = nextJobs;
        const pending =
          preferredJobId ?? longBookTransformationLaunchJobId.value;
        if (pending) {
          if (longBookTransformationLaunchJobId.value === pending)
            longBookTransformationLaunchJobId.value = null;
          if (nextJobs.some(({ id }) => id === pending))
            await selectJob(pending);
          else {
            const matching = nextSources.find(
              ({ source }) =>
                source.kind === "decomposition" && source.jobId === pending
            );
            if (matching) launch(matching.source);
          }
        } else if (!source.value && nextSources[0])
          selectSource(sourceKey(nextSources[0].source));
        if (job.value)
          update(
            await api().longBookTransformation.get({ jobId: job.value.id })
          );
      } finally {
        loading.value = false;
      }
    }
    async function selectJob(id: string) {
      if (busy.value) return;
      if (planDirty.value) return void uiMessage.info(t("planDirtySwitch"));
      update(await api().longBookTransformation.get({ jobId: id }));
      records.value = {};
      void protect(() => runner.start("status"));
    }
    function newJob() {
      if (busy.value) return;
      if (planDirty.value) return void uiMessage.info(t("planDirtySwitch"));
      job.value = null;
      plan.value = null;
      records.value = {};
    }
    const lines = (value: string) =>
      value
        .split(/\r?\n/u)
        .map((line) => line.trim())
        .filter(Boolean);
    async function create() {
      const selectedSource = source.value?.source;
      if (!selectedSource || busy.value) return;
      if (!modelId.value) return void uiMessage.error(t("chooseModel"));
      if (
        !Number.isInteger(targetUnits.value) ||
        targetUnits.value < 1 ||
        !Number.isInteger(targetCharacters.value) ||
        targetCharacters.value < 1
      )
        return void uiMessage.error(t("invalidNumbers"));
      saving.value = true;
      try {
        update(
          await api().longBookTransformation.create({
            source: copyTransformationSource(selectedSource),
            kind: kind.value,
            options: {
              targetTitle: targetTitle.value.trim(),
              brief: brief.value,
              targetUnits: targetUnits.value,
              targetCharacters: targetCharacters.value,
              screenplayFormat: screenplayFormat.value,
              fidelity: fidelity.value,
              ...(kind.value === "screenplay_adaptation"
                ? { episodeMinutes: episodeMinutes.value }
                : {}),
              preserveCharacters: lines(preserveCharacters.value),
              preservePlotLines: lines(preservePlotLines.value)
            },
            modelId: modelId.value,
            thinkingLevel: thinkingLevel.value,
            profileId: DEFAULT_TRANSFORMATION_PROFILE.id
          })
        );
      } finally {
        saving.value = false;
      }
      await run();
    }
    async function run() {
      await protect(() => runner.start());
    }
    async function savePlan() {
      if (!job.value || !plan.value || busy.value) return;
      saving.value = true;
      try {
        const saved = await api().longBookTransformation.savePlan({
          jobId: job.value.id,
          baseRevision: job.value.revision,
          plan: copyPlan(plan.value)
        });
        plan.value = saved.plan ? copyPlan(saved.plan) : null;
        update(saved);
        uiMessage.success(t("planSaved"));
      } finally {
        saving.value = false;
      }
    }
    async function approvePlan() {
      if (!job.value || !plan.value || busy.value) return;
      if (planDirty.value) await savePlan();
      saving.value = true;
      try {
        update(
          await api().longBookTransformation.approvePlan({
            jobId: job.value.id,
            baseRevision: job.value.revision
          })
        );
      } finally {
        saving.value = false;
      }
      await run();
    }
    async function control(
      action: TransformationControlInput["action"],
      unitId?: string
    ) {
      if (!job.value || busy.value) return;
      const next = await api().longBookTransformation.control({
        jobId: job.value.id,
        action,
        ...(unitId ? { unitId } : {})
      });
      if (next) update(next);
      if (
        action === "retry" ||
        action === "regenerate" ||
        action === "keep-user"
      )
        await run();
    }
    async function updateModel(
      nextModelId: string,
      nextThinkingLevel: ThinkingLevel
    ) {
      if (!job.value || busy.value) return;
      saving.value = true;
      try {
        update(
          await api().longBookTransformation.updateModel({
            jobId: job.value.id,
            baseRevision: job.value.revision,
            modelId: nextModelId,
            thinkingLevel: nextThinkingLevel
          })
        );
      } finally {
        saving.value = false;
      }
    }
    async function readUnit(unitId: string) {
      if (!job.value) return;
      records.value[unitId] = await api().longBookTransformation.readUnit({
        jobId: job.value.id,
        unitId
      });
    }
    watch(kind, () => {
      if (source.value) selectSource(sourceId.value);
    });
    onScopeDispose(() => {
      unsubscribe?.();
      runner.dispose();
      longBookTransformationRunning.value = false;
    });
    return {
      sources,
      sourceId,
      source,
      jobs,
      job,
      kind,
      screenplayFormat,
      fidelity,
      modelId,
      thinkingLevel,
      targetTitle,
      targetUnits,
      targetCharacters,
      episodeMinutes,
      brief,
      preserveCharacters,
      preservePlotLines,
      plan,
      planDirty,
      records,
      loading,
      saving,
      busy,
      running: runner.running,
      stopping: runner.stopping,
      activeUnitId: runner.activeUnitId,
      selectSource,
      launch,
      load,
      selectJob,
      newJob,
      create,
      run,
      savePlan,
      approvePlan,
      control,
      updateModel,
      readUnit,
      stop: runner.stop,
      protect,
      discardEdits() {
        plan.value = job.value?.plan ? copyPlan(job.value.plan) : null;
      }
    };
  }
);
