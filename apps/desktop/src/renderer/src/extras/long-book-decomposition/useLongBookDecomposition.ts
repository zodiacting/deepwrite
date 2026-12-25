import { editableAgentProfileBaseline } from "../../utils/agentSettingsBaseline";
import { computed, ref, shallowRef, watch } from "vue";
import {
  DEFAULT_DECOMPOSITION_PROFILE,
  splitDecompositionChunks,
  splitDecompositionChronicles,
  chronicleStitchBoundariesPerUnit,
  decompositionInputBudget,
  estimateDecomposition,
  type MaomaoxiezuoApi,
  type ModelConfig,
  type DecompositionMode,
  type StoryBlockPackSummary,
  type ThinkingLevel,
  type LongBookDecompositionProfile,
  type DecompositionSourceConfirmation,
  type CreateDecompositionJobInput,
  type LongBookSummary,
  type LongBookDecompositionJob,
  type DecompositionWritingIntent,
  type DecompositionRegistryData,
  type SystemEventEnvelope
} from "@maomaoxiezuo/contracts/renderer";
import { createLongAnalysisSources } from "../long-book-analysis/long-analysis-sources";
import { createDecompositionEngine } from "./engine";
import { createDecompositionCreationRecovery } from "./creation-recovery";
import { createDecompositionRegistryBinding } from "./registry-binding";
import { getErrorPayload } from "../../i18n/errors";

export function useLongBookDecomposition(options: {
  api(): MaomaoxiezuoApi | undefined;
}) {
  let disposed = false;
  const api = () => {
    const value = options.api();
    if (!value) throw new Error("毛毛写作 API unavailable.");
    return value;
  };
  const configuredModels = shallowRef<readonly ModelConfig[]>([]);
  const engine = createDecompositionEngine(api, () => configuredModels.value);
  const confirmation = shallowRef<DecompositionSourceConfirmation | null>(null);
  const sources = createLongAnalysisSources({
    api,
    isBusy: () => engine.isBusy.value,
    isDisposed: () => disposed,
    onChange: () => {
      confirmation.value = null;
    }
  });
  const profiles = ref<LongBookDecompositionProfile[]>([
    DEFAULT_DECOMPOSITION_PROFILE
  ]);
  const profileId = ref(DEFAULT_DECOMPOSITION_PROFILE.id);
  const jobs = shallowRef<LongBookDecompositionJob[]>([]);
  const creationRecovery = createDecompositionCreationRecovery({
    api,
    job: engine.job,
    jobs,
    isDisposed: () => disposed
  });
  const books = shallowRef<LongBookSummary[]>([]);
  const registryBinding = createDecompositionRegistryBinding({
    api,
    job: engine.job
  });
  const readingModelId = ref("");
  const integrationModelId = ref("");
  const readingThinkingLevel = ref<ThinkingLevel>("off");
  const integrationThinkingLevel = ref<ThinkingLevel>("off");
  const loading = ref(false);
  const writingIntentSaving = ref(false);
  const entryStoryBlocks = ref(false);
  const entryWritingIntent = ref<DecompositionWritingIntent | null>(null);
  // A cancelled or stale file selection must not replace the open job or its corrections.
  const adaptationBookId=ref("");
  const adaptationImportOpen = ref(false);
  const importLocked = computed(
    () =>
      engine.isBusy.value ||
      engine.job.value?.status === "running" ||
      sources.sourceDirty.value ||
      sources.sourceSaving.value ||
      sources.sourceDeleting.value ||
      writingIntentSaving.value
  );
  function createAdaptationPicker(isClosed: () => boolean) {
    const closed = () => disposed || isClosed() || !adaptationImportOpen.value;
    const picker = createLongAnalysisSources({
      api,
      isBusy: () => importLocked.value,
      isDisposed: closed,
      onChange: () => {}
    });
    return {
      ...picker,
      isBusy: importLocked,
      listBooks:async()=>{
        const [catalog,longs]=await Promise.all([api().catalog.index(),api().long.list()]);
        return [...catalog.books.filter(b=>b.bookType==="short").map(b=>({id:b.id,title:b.title,kind:"short" as const})),...longs.books.map(b=>({id:b.id,title:b.title,kind:"long" as const}))];
      },
      async selectBook(book: {
        id: string;
        kind: "short" | "long";
        title: string;
      }) {
        if (closed() || importLocked.value) return false;
        const { readAdaptationBook } = await import("./readAdaptationBook");
        const text = await readAdaptationBook(api(), book, closed);
        if (closed() || importLocked.value) return false;
        return picker.chooseSource("txt", {
          name: book.title.slice(0, 256),
          text,
          origin: { id: book.id, kind: book.kind }
        });
      },
      accept(light = false) {
        if (closed() || importLocked.value || !picker.source.value)
          return false;
        sources.source.value = picker.source.value;
        sources.savedSources.value = picker.savedSources.value;
        confirmation.value = null;
        engine.job.value = null;
        entryStoryBlocks.value=light;
        entryWritingIntent.value = light?null:"screenplay_adaptation";
        adaptationImportOpen.value = false;
        return true;
      }
    };
  }
  const stopCapacityWatch = watch(
    [configuredModels, readingModelId, integrationModelId],
    () => {
      void Promise.allSettled(
        configuredModels.value
          .filter(({ id }) =>
            [readingModelId.value, integrationModelId.value].includes(id)
          )
          .map(engine.resolveModelCapacity)
      );
    }
  );
  const selectedProfile = computed(
    () =>
      profiles.value.find(({ id }) => id === profileId.value) ??
      DEFAULT_DECOMPOSITION_PROFILE
  );
  async function load() {
    loading.value = true;
    try {
      const [settings, savedJobs, longBooks] = await Promise.all([
        api().extrasAgents.profiles.list("long-book-decomposition"),
        api().longBookDecomposition.listJobs(),
        api().long.list(),
        sources.loadSavedSources()
      ]);
      profiles.value = settings.profiles;
      creationRecovery.adopt(savedJobs);
      books.value = longBooks.books;
    } finally {
      loading.value = false;
    }
  }
  async function confirm(range: { start: number; end: number }) {
    confirmation.value = null;
    await sources.saveSource();
    const source = sources.source.value;
    if (!source?.revision || !source.fingerprint)
      throw new Error("来源保存失败。");
    confirmation.value = await api().longBookAnalysis.sources.confirm({
      sourceId: source.id,
      sourceRevision: source.revision,
      fingerprint: source.fingerprint,
      range: { start: range.start, end: range.end }
    });
  }
  async function inspect() {
    if (!engine.job.value) return;
    await engine.refresh();
    const job = engine.job.value;
    if (job) await registryBinding.sync(job);
    jobs.value = await api().longBookDecomposition.listJobs();
  }
  async function selectJob(id: string) {
    if (engine.isBusy.value) return;
    engine.job.value = await api().longBookDecomposition.getJob(id);
    await inspect();
    engine.reconnect();
  }
  async function create(
    input: Pick<
      CreateDecompositionJobInput,
      | "mode"
      | "writingIntent"
      | "targetSelection"
      | "autoContinue"
      | "maxConcurrency"
      | "reuseJobId"
    >
  ) {
    if (
      !confirmation.value ||
      sources.sourceDirty.value ||
      sources.sourceSaving.value ||
      sources.sourceDeleting.value
    )
      throw new Error("请先保存并确认章节与范围。");
    await Promise.all(
      [readingModelId.value, integrationModelId.value].map(async (id) => {
        const model = configuredModels.value.find((model) => model.id === id);
        if (!model) throw new Error("请选择可用的拆解模型。");
        decompositionInputBudget(
          await engine.resolveModelCapacity(model),
          selectedProfile.value.systemPrompt.length
        );
      })
    );
    try {
      engine.job.value = await api().longBookDecomposition.createJob({
        ...input,
        confirmation: confirmation.value,
        profileId: profileId.value,
        models: {
          reading: {
            modelId: readingModelId.value,
            thinkingLevel: readingThinkingLevel.value
          },
          integration: {
            modelId: integrationModelId.value,
            thinkingLevel: integrationThinkingLevel.value
          }
        }
      });
    } catch (cause) {
      await creationRecovery.recover(cause).catch(() => undefined);
      throw cause;
    }
    entryWritingIntent.value = null;
    entryStoryBlocks.value = false;
    await inspect();
    if (engine.job.value?.lastError)
      throw new Error(engine.job.value.lastError);
  }
  async function listStoryBlockTargets(range: {
    start: number;
    end: number;
  }): Promise<StoryBlockPackSummary[]> {
    const confirmed = confirmation.value;
    if (
      !confirmed ||
      confirmed.range.start !== range.start ||
      confirmed.range.end !== range.end
    )
      return [];
    const packs = (await options.api()?.storyBlockLibrary?.listPacks()) ?? [];
    return confirmation.value === confirmed
      ? matchingStoryBlockTargets(packs, confirmed)
      : [];
  }
  function estimate(
    range: { start: number; end: number },
    concurrency?: number,
    mode?: DecompositionMode
  ) {
    const source = sources.source.value;
    const model = configuredModels.value.find(
      ({ id }) => id === readingModelId.value
    );
    if (!source || !model) return null;
    const capacity = engine.modelCapacity(model);
    if (!capacity) return null;
    const chapters = source.chapters.filter(
      ({ order }) => order >= range.start && order <= range.end
    );
    const chunks = splitDecompositionChunks(
      chapters,
      capacity,
      selectedProfile.value.systemPrompt.length
    );
    const integrationModel = configuredModels.value.find(
      ({ id }) => id === integrationModelId.value
    );
    const integration = integrationModel
      ? engine.modelCapacity(integrationModel)
      : undefined;
    return estimateDecomposition(
      chapters.length,
      chapters.reduce((sum, { charCount }) => sum + charCount, 0),
      chunks.length,
      concurrency,
      mode,
      integration
        ? splitDecompositionChronicles(chunks, integration).length
        : undefined,
      integration ? chronicleStitchBoundariesPerUnit(integration) : undefined
    );
  }
  return {
    ...sources,
    ...engine,
    confirmation,
    profiles,
    profileId,
    selectedProfile,
    jobs,
    books,
    registry: registryBinding.registry,
    loading,
    writingIntentSaving,
    entryWritingIntent,
    entryStoryBlocks,
    adaptationBookId,adaptationImportOpen,
    importLocked,
    createAdaptationPicker,
    readingModelId,
    integrationModelId,
    readingThinkingLevel,
    integrationThinkingLevel,
    load,
    confirm,
    create,
    selectJob,
    async setWritingIntent(writingIntent: DecompositionWritingIntent) {
      const current = engine.job.value;
      if (
        !current ||
        current.status !== "completed" ||
        writingIntentSaving.value
      )
        return;
      writingIntentSaving.value = true;
      try {
        const updated = await api().longBookDecomposition.control({
          jobId: current.id,
          action: "set-writing-intent",
          writingIntent
        });
        if (!updated || disposed) return;
        jobs.value = jobs.value.map((job) =>
          job.id === updated.id ? updated : job
        );
        if (engine.job.value?.id === current.id) engine.job.value = updated;
      } finally {
        writingIntentSaving.value = false;
      }
    },
    inspect,
    estimate,
    listStoryBlockTargets,
    supportsStoryBlockTargets: () => !!options.api()?.storyBlockLibrary,
    handleEvent(event: SystemEventEnvelope) {
      engine.handleEvent(event);
      creationRecovery.handleEvent(event);
    },
    async run() {
      await engine.run();
      try {
        await inspect();
      } catch (cause) {
        engine.error.value ??=
          getErrorPayload(cause)?.message ??
          (cause instanceof Error ? cause.message : String(cause));
      }
    },
    /** Task-local records for the progress dialog. */
    readUnit(unitId: string) {
      const job = engine.job.value;
      if (!job) throw new Error("没有打开的拆解任务。");
      return api().longBookDecomposition.readUnit(job.id, unitId);
    },
    async saveRegistry(next: DecompositionRegistryData, confirmed: boolean) {
      const base = registryBinding.registry.value;
      if (!engine.job.value || !base) return;
      engine.job.value = await api().longBookDecomposition.saveRegistry({
        jobId: engine.job.value.id,
        baseRevision: base.version,
        registry: JSON.parse(JSON.stringify(next)) as DecompositionRegistryData,
        confirm: confirmed
      });
      await inspect();
    },
    async saveProfiles(next: LongBookDecompositionProfile[]) {
      const previous = new Set(profiles.value.map(({ id }) => id));
      profiles.value = (
        await api().extrasAgents.profiles.save({
          agentId: "long-book-decomposition",
          baseProfiles: editableAgentProfileBaseline(profiles.value),
          profiles: next.map(({ builtin: _builtin, ...profile }) => ({
            ...profile,
            worldCategories: profile.worldCategories.map((category) => ({
              ...category
            }))
          }))
        })
      ).profiles;
      // A profile created in this save is the one the user means to run next.
      const created = profiles.value
        .filter(({ id, builtin }) => !builtin && !previous.has(id))
        .at(-1);
      if (created) profileId.value = created.id;
      else if (!profiles.value.some(({ id }) => id === profileId.value))
        profileId.value = profiles.value[0]?.id ?? profileId.value;
    },
    async loadProfileDefaults() {
      return (
        await api().extrasAgents.profiles.reset(
          "long-book-decomposition",
          undefined,
          true
        )
      ).profiles;
    },
    async resetProfile(id: string) {
      profiles.value = (
        await api().extrasAgents.profiles.reset("long-book-decomposition", id)
      ).profiles;
    },
    setConfiguredModels(
      models: readonly ModelConfig[],
      defaultModelId?: string
    ) {
      configuredModels.value = models.filter(
        ({ enabled }) => enabled !== false
      );
      for (const [id, thinking] of [
        [readingModelId, readingThinkingLevel],
        [integrationModelId, integrationThinkingLevel]
      ] as const) {
        const selected =
          configuredModels.value.find((item) => item.id === id.value) ??
          configuredModels.value.find((item) => item.id === defaultModelId) ??
          configuredModels.value[0];
        if (selected && selected.id !== id.value) {
          id.value = selected.id;
          thinking.value = selected.defaultThinkingLevel;
        }
      }
    },
    dispose() {
      disposed = true;
      stopCapacityWatch();
      registryBinding.dispose();
      engine.dispose();
    }
  };
}
export type LongBookDecompositionController = ReturnType<
  typeof useLongBookDecomposition
>;

function matchingStoryBlockTargets(
  packs: StoryBlockPackSummary[],
  confirmed: DecompositionSourceConfirmation
) {
  return packs.filter(
    (pack) =>
      pack.sourceKind === "analysis_source" &&
      pack.sourceId === confirmed.sourceId &&
      pack.sourceRevision === confirmed.sourceRevision &&
      pack.fingerprint === confirmed.fingerprint &&
      pack.range?.start === confirmed.range.start &&
      pack.range.end === confirmed.range.end
  );
}
