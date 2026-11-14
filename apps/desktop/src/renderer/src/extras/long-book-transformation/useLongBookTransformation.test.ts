import { afterEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { isProxy } from "vue";
import type {
  CreateTransformationInput,
  TransformationJob,
  TransformationSourceView
} from "@maomaoxiezuo/contracts/renderer";
import { useLongBookTransformationStore } from "./useLongBookTransformation";

const sourceView: TransformationSourceView = {
  source: { kind: "decomposition", jobId: "decomposition_01" },
  title: "来源长篇",
  chapterCount: 2,
  characterCount: 2000,
  updatedAt: "2026-11-14T00:00:00.000Z"
};

function makeJob(input: CreateTransformationInput): TransformationJob {
  return {
    schemaVersion: 1,
    id: "tbjob_test01",
    revision: 1,
    createdAt: "2026-11-14T00:00:00.000Z",
    updatedAt: "2026-11-14T00:00:00.000Z",
    source: input.source,
    sourceTitle: sourceView.title,
    sourceFingerprint: "fingerprint",
    sourceChapterCount: sourceView.chapterCount,
    sourceCharacters: sourceView.characterCount,
    kind: input.kind,
    options: input.options,
    modelId: input.modelId,
    thinkingLevel: input.thinkingLevel,
    profileId: input.profileId,
    phase: "plan_review",
    status: "idle",
    units: [],
    planVersion: 0
  };
}

describe("long book transformation store", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends a plain source reference across the preload boundary", async () => {
    setActivePinia(createPinia());
    let job: TransformationJob | undefined;
    const create = vi.fn(async (input: CreateTransformationInput) => {
      const cloneableInput = structuredClone(input);
      job = makeJob(cloneableInput);
      return job;
    });
    const api = {
      events: { subscribe: vi.fn(() => () => undefined) },
      longBookTransformation: {
        listSources: vi.fn(async () => [sourceView]),
        list: vi.fn(async () => []),
        create,
        get: vi.fn(async () => job!)
      }
    };
    vi.stubGlobal("window", { maomaoxiezuo: api });

    const store = useLongBookTransformationStore();
    await store.load();
    expect(isProxy(store.source?.source)).toBe(true);
    store.modelId = "test-model";

    await store.create();

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0].source).toEqual(sourceView.source);
    expect(store.job?.phase).toBe("plan_review");
  });
});
