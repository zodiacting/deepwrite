import { expect, it, vi } from "vitest";
import { createSSRApp, effectScope, nextTick, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  DEFAULT_DECOMPOSITION_PROFILE,
  type MaomaoxiezuoApi,
  type LongBookDecompositionJob,
  type StoryBlockPackSummary,
  type ModelConfig
} from "@maomaoxiezuo/contracts/renderer";
import { useDecompositionStoryBlockTargets } from "./story-block-targets";
import { decompositionJobOption } from "./job-option";
import DecompositionTaskBar from "./DecompositionTaskBar.vue";
import { useLongBookDecomposition } from "./useLongBookDecomposition";
import DecompositionProgress from "./DecompositionProgress.vue";
import { createScopedTranslator } from "../../i18n";

it("创建超时后工作台保留原任务入口，点击继续恢复原任务而不重新创建", async () => {
  const now = new Date().toISOString();
  const model: ModelConfig = {
    id: "model_test",
    label: "合成模型",
    provider: "test",
    modelId: "test",
    api: "openai-completions",
    baseUrl: "https://example.test",
    reasoning: false,
    hasApiKey: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: [],
    temperatureOptions: [0.1, 0.7, 1],
    contextWindow: 128_000,
    maxTokens: 8192
  };
  let stored: LongBookDecompositionJob = {
    schemaVersion: 1,
    id: "ldjob_creation_timeout",
    createdAt: now,
    updatedAt: now,
    mode: "continuation",
    outputVersion: 1,
    autoContinue: false,
    profile: DEFAULT_DECOMPOSITION_PROFILE,
    source: {
      sourceId: "long_book_analysis_source_test",
      sourceRevision: 1,
      title: "合成样书",
      fingerprint: "a".repeat(64),
      confirmationId: "confirmation_test",
      confirmedAt: now,
      chapterCount: 1,
      characterCount: 5,
      range: { start: 1, end: 1 }
    },
    targetSelection: { kind: "long", action: "create", title: "合成目标" },
    models: {
      reading: {
        modelId: model.id,
        thinkingLevel: "off",
        contextWindow: 128_000,
        maxTokens: 8192
      },
      integration: {
        modelId: model.id,
        thinkingLevel: "off",
        contextWindow: 128_000,
        maxTokens: 8192
      }
    },
    chunks: [
      {
        id: "chunk:1",
        chapterIds: ["chapter_test"],
        startOrder: 1,
        endOrder: 1,
        estimatedTokens: 5
      }
    ],
    chronicleSegments: [],
    phase: "prepare_target",
    status: "idle",
    units: {}
  };
  const failure = {
    code: "decomposition.command_timeout",
    message: "合成创建等待超时",
    details: { jobId: stored.id }
  };
  const createJob = vi.fn().mockRejectedValue(failure);
  const listJobs = vi.fn(async () => [structuredClone(stored)]);
  const control = vi.fn<MaomaoxiezuoApi["longBookDecomposition"]["control"]>(
    async (input) => {
      expect(input).toEqual({ jobId: stored.id, action: "resume" });
      stored = {
        ...stored,
        phase: "registry_review",
        status: "idle",
        target: {
          kind: "long",
          bookId: "longbook_recovered",
          baseRevision: 0,
          state: "ready"
        }
      };
      return structuredClone(stored);
    }
  );
  const controller = useLongBookDecomposition({
    api: () =>
      ({
        longBookDecomposition: {
          createJob,
          listJobs,
          control,
          getJob: vi.fn(async () => structuredClone(stored))
        }
      }) as unknown as MaomaoxiezuoApi
  });
  controller.setConfiguredModels([model]);
  controller.source.value = {
    id: stored.source.sourceId,
    kind: "txt",
    name: "合成样书",
    revision: 1,
    fingerprint: stored.source.fingerprint,
    diagnostics: [],
    chapters: [
      {
        id: "chapter_test",
        order: 1,
        title: "第一章",
        text: "合成正文。",
        charCount: 5,
        sourceName: "合成样书.txt"
      }
    ]
  };
  controller.confirmation.value = {
    id: stored.source.confirmationId,
    sourceId: stored.source.sourceId,
    sourceRevision: 1,
    fingerprint: stored.source.fingerprint,
    confirmedAt: now,
    range: stored.source.range
  };
  try {
    await expect(
      controller.create({
        mode: stored.mode,
        targetSelection: stored.targetSelection,
        autoContinue: false,
        maxConcurrency: 5
      })
    ).rejects.toEqual(failure);
    expect(controller.job.value).toMatchObject({
      id: stored.id,
      phase: "prepare_target"
    });
    expect(controller.jobs.value).toHaveLength(1);
    const html = await renderToString(
      createSSRApp(DecompositionProgress, {
        controller,
        disabled: false
      })
    );
    const resume = createScopedTranslator("extras.longBookDecomposition")(
      "resume"
    );
    expect(html).toMatch(
      new RegExp(`<button[^>]*>\\s*${resume}\\s*</button>`, "u")
    );
    await controller.run();
    expect(controller.job.value).toMatchObject({
      id: stored.id,
      phase: "registry_review"
    });
    expect(controller.error.value).toBeNull();
    expect(control).toHaveBeenCalledTimes(1);
    expect(createJob).toHaveBeenCalledTimes(1);
  } finally {
    controller.dispose();
  }
});

it("filters existing packs by exact confirmed source revision and range", async () => {
  const now = new Date().toISOString();
  const confirmed = {
    id: "confirmation_test",
    sourceId: "long_book_analysis_source_test",
    sourceRevision: 2,
    fingerprint: "b".repeat(64),
    range: { start: 2, end: 5 },
    confirmedAt: now
  };
  const match: StoryBlockPackSummary = {
    packId: "pack_match",
    revision: 1,
    title: "合成剧情块集",
    sourceKind: "analysis_source",
    sourceId: confirmed.sourceId,
    sourceRevision: confirmed.sourceRevision,
    fingerprint: confirmed.fingerprint,
    range: confirmed.range,
    blockCount: 1,
    chapterCount: 4,
    totalChars: 100,
    tags: [],
    updatedAt: now
  };
  const listPacks = vi.fn(async () => [
    match,
    { ...match, packId: "pack_other_source", sourceId: "other" },
    { ...match, packId: "pack_other_revision", sourceRevision: 1 },
    { ...match, packId: "pack_other_fingerprint", fingerprint: "c".repeat(64) },
    { ...match, packId: "pack_other_range", range: { start: 1, end: 5 } },
    { ...match, packId: "pack_long_book", sourceKind: "long_book" },
    { ...match, packId: "pack_legacy_without_metadata", range: undefined }
  ]);
  const controller = useLongBookDecomposition({
    api: () =>
      ({ storyBlockLibrary: { listPacks } }) as unknown as MaomaoxiezuoApi
  });
  try {
    controller.confirmation.value = confirmed;
    expect(await controller.listStoryBlockTargets(confirmed.range)).toEqual([
      match
    ]);
    expect(
      await controller.listStoryBlockTargets({ start: 1, end: 5 })
    ).toEqual([]);
    const pending = controller.listStoryBlockTargets(confirmed.range);
    controller.confirmation.value = null;
    expect(await pending).toEqual([]);
    controller.confirmation.value = confirmed;
    const selectedId = ref(match.packId);
    const range = ref({ ...confirmed.range });
    const scope = effectScope();
    try {
      const targets = scope.run(() =>
        useDecompositionStoryBlockTargets({
          enabled: () => true,
          confirmation: () => controller.confirmation.value,
          range: () => range.value,
          list: (range) => controller.listStoryBlockTargets(range),
          selectedId,
          onError: vi.fn()
        })
      )!;
      await vi.waitFor(() => expect(targets.value).toEqual([match]));
      expect(selectedId.value).toBe(match.packId);
      range.value.end++;
      await nextTick();
      expect(targets.value).toEqual([]);
      expect(selectedId.value).toBe("");
    } finally {
      scope.stop();
    }
  } finally {
    controller.dispose();
  }
});

it("renders the pack action and hides the writing selector for completed light jobs", async () => {
  const job = {
    id: "ldjob_light",
    phase: "done",
    status: "completed",
    mode: "story-blocks",
    source: { title: "测试书", range: { start: 1, end: 1 } },
    target: {
      kind: "story-blocks",
      state: "completed",
      packId: "pack_fixture",
      baseRevision: 2
    },
    targetSelection: {
      action: "create",
      kind: "story-blocks",
      title: "测试剧情块集"
    },
    storyBlockPackId: "pack_fixture",
    units: {},
    createdAt: new Date().toISOString()
  } as LongBookDecompositionJob;
  const controller = useLongBookDecomposition({ api: () => undefined });
  try {
    controller.job.value = job;
    controller.jobs.value = [job];
    const taskBar = await renderToString(
      createSSRApp(DecompositionTaskBar, {
        controller,
        catalog: null,
        disabled: false
      })
    );
    const progress = await renderToString(
      createSSRApp(DecompositionProgress, {
        controller,
        disabled: false
      })
    );
    const t = createScopedTranslator("extras.longBookDecomposition");
    expect(taskBar).not.toContain("decomposition-writing-intent");
    expect(decompositionJobOption(job, [], null).label).toMatch(
      /^测试剧情块集 · /u
    );
    expect(
      decompositionJobOption(
        {
          ...job,
          targetSelection: {
            action: "select",
            kind: "story-blocks",
            packId: "pack_fixture"
          }
        },
        [],
        null
      ).label
    ).toMatch(/^测试书 · /u);
    expect(progress).toContain(t("openStoryBlockPack"));
  } finally {
    controller.dispose();
  }
});
