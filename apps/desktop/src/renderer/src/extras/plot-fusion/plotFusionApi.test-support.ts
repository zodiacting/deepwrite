import { vi } from "vitest";
import { createExtrasAgentsFake } from "../agent-runtime/extrasAgent.test-support";
import { hash, raw, session, turn, block } from "./plotFusion.test-support";
import {
  PlotFusionRequests,
  PlotFusionSessionSchema,
  PlotFusionSessionSummarySchema,
  type PlotFusionBlock,
  type PlotFusionRequest,
  type PlotFusionSliceCatalog,
  type SystemEventEnvelope
} from "@maomaoxiezuo/contracts/renderer";
const packBlock: PlotFusionBlock = {
  ...block("pack-fusion-block"),
  title: "地方剧情块",
  summary: "主人公开门",
  meta: { characters: ["门卫"], tags: ["登场"], conflict: "门锁被换" },
  sourceRef: {
    kind: "story_block_pack",
    packId: "private-pack",
    packTitle: "我的剧情块集",
    packRevision: 4,
    blockId: "original-block",
    blockRevision: 1,
    chapterLabel: "第1章",
    scopeKind: "single_chapter_segment",
    ranges: [
      { chapterId: "c0", startCodePoint: 0, endCodePoint: 2, sha256: hash }
    ]
  }
};
export function fusionApi(existing = false) {
  const { extrasAgents, run } = createExtrasAgentsFake();
  const abort = vi.fn(async () => {}),
    unsubscribe = vi.fn();
  let emit!: (e: SystemEventEnvelope) => void;
  const events = {
    subscribe(fn: typeof emit) {
      emit = fn;
      return unsubscribe;
    }
  };
  const db = new Map<string, ReturnType<typeof session>>();
  if (existing) {
    db.set("old", session("old"));
    db.set("recent", {
      ...session("recent"),
      updatedAt: "2026-12-19T11:00:00.000Z",
      turns: [turn("previous")]
    });
  }
  const getSession = vi.fn(
    async ({ sessionId }: PlotFusionRequest<"getSession">) =>
      structuredClone(db.get(sessionId)!)
  );
  const updateSession = vi.fn(
    async ({ sessionId, patch }: PlotFusionRequest<"updateSession">) => {
      const s = PlotFusionSessionSchema.parse({
        ...db.get(sessionId),
        ...patch
      });
      db.set(sessionId, s);
      return structuredClone(s);
    }
  );
  const createSession = vi.fn(
    async (patch: PlotFusionRequest<"createSession">) => {
      const id = `work${db.size}`;
      const s = PlotFusionSessionSchema.parse({ ...session(id), ...patch });
      db.set(id, s);
      return structuredClone(s);
    }
  );
  const deleteSession = vi.fn(
    async ({ sessionId }: PlotFusionRequest<"deleteSession">) =>
      db.delete(sessionId)
  );
  const listSources = vi.fn(async () => [
    { kind: "saved", id: "a", title: "甲书" },
    {
      kind: "story_block_pack",
      id: "private-pack",
      title: "我的剧情块集",
      chapterCount: 1
    },
    { kind: "saved", id: "b", title: "乙书" },
    { kind: "long", id: "l", title: "在写" },
    { kind: "shelf", id: "w", title: "精选" },
    { kind: "decomposition", id: "job", title: "拆书" },
    {
      kind: "reference",
      id: "official-book",
      title: "官方事件书",
      catalogBookId: "official-book",
      editionId: "official-edition",
      chapterCount: 2
    }
  ]);
  const listChapters = vi.fn(async (p: PlotFusionRequest<"listChapters">) => ({
    revision: p.kind === "story_block_pack" ? 4 : 1,
    fingerprint: hash,
    bookUpdatedAt: "2026-12-18T10:00:00.000Z",
    chapters: Array.from(
      { length: p.kind === "shelf" ? 0 : 10 },
      (_, index) => ({
        index,
        id: `c${index}`,
        title: `章${index + 1}`,
        charCount: 10,
        ...(p.kind === "reference"
          ? { codePointLength: 10, textSha256: hash }
          : {})
      })
    ),
    blocks:
      p.kind === "story_block_pack"
        ? [packBlock]
        : p.kind === "shelf"
          ? [
              {
                ...block("group"),
                title: "剧情组",
                sourceRef: {
                  kind: "shelf",
                  workId: p.workId,
                  title: "精选",
                  chapterLabel: "序章",
                  episodeKey: "group",
                  passages: ["短引"]
                }
              }
            ]
          : p.kind === "reference"
            ? [
                {
                  ...block("official-event"),
                  title: "渡口封锁",
                  summary: "发现封锁后，主角被迫改变路线。",
                  sourceRef: {
                    kind: "reference",
                    catalogBookId: p.catalogBookId,
                    editionId: p.editionId,
                    bookTitle: "官方事件书",
                    cardId: "event-1",
                    blockRevision: 1,
                    chapterLabel: "第1–2章 · 共2章 · 整章全文",
                    ranges: [
                      {
                        chapterId: "c0",
                        startCodePoint: 0,
                        endCodePoint: 10,
                        sha256: hash
                      },
                      {
                        chapterId: "c1",
                        startCodePoint: 0,
                        endCodePoint: 10,
                        sha256: hash
                      }
                    ]
                  }
                }
              ]
            : []
  }));
  const previewBlock = vi.fn(
    async (request: PlotFusionRequest<"previewBlock">) => {
      const { sourceRef, title, summary } =
        PlotFusionRequests.previewBlock.parse(request);
      if (sourceRef.kind === "story_block_pack")
        return { block: packBlock, text: raw, contentHash: hash };
      const id =
        sourceRef.kind === "saved" ? sourceRef.sourceId : sourceRef.kind;
      return {
        block: {
          ...block(id),
          sourceRef,
          title: title || id,
          summary: summary ?? ""
        },
        text: raw,
        contentHash: hash
      };
    }
  );
  const getSlices = vi.fn(
    async (): Promise<PlotFusionSliceCatalog | null> => null
  );
  const saveSlices = vi.fn(async (c: PlotFusionSliceCatalog) => c);
  const listDecompositionBlocks = vi.fn(async () => [
    {
      ...block("arc"),
      title: "故事弧",
      sourceRef: {
        kind: "decomposition",
        jobId: "job",
        jobName: "拆书",
        unitId: "unit",
        chapterLabel: "第1章",
        startOrder: 1,
        endOrder: 1
      }
    }
  ]);
  const plotFusion = {
    listSessions: async () =>
      [...db.values()].map((s) =>
        PlotFusionSessionSummarySchema.parse({
          ...s,
          turnCount: s.turns.length,
          blockCount: 0
        })
      ),
    getSession,
    createSession,
    deleteSession,
    updateSession,
    listSources,
    listChapters,
    listDecompositionBlocks,
    previewBlock,
    getSlices,
    saveSlices
  };
  const longBookAnalysis = {
    chooseTexts: vi.fn(async () => ["a"]),
    chooseSource: vi.fn(async () => ({ id: "b" }))
  };
  const api = {
    plotFusion,
    events,
    extrasAgents,
    models: {
      resolveCapacity: vi.fn(async () => ({
        modelId: "test",
        contextWindow: 90000,
        maxTokens: 4096
      }))
    },
    session: { abort },
    longBookAnalysis
  };
  return {
    api,
    run,
    abort,
    unsubscribe,
    emit: (e: SystemEventEnvelope) => emit(e),
    db,
    plotFusion,
    longBookAnalysis
  };
}
