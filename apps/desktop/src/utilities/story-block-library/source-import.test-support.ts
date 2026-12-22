import { realpath } from "node:fs/promises";
import { DEFAULT_DECOMPOSITION_PROFILE } from "@maomaoxiezuo/contracts";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import { DecompositionJobStateStore } from "../long-book-decomposition/job-state-store";
import { DecompositionRecordStore } from "../long-book-decomposition/record-store";
import { StoryBlockLibraryService } from "./service";

export async function createDecompositionImportFixture(workspace: string) {
  const workspaceDirectory = await realpath(workspace);
  const sourceStore = {
    load: async () => ({
      id: "emptySource",
      revision: 1,
      name: "含空章原书",
      fingerprint: "b".repeat(64),
      chapters: [
        { id: "e1", order: 1, title: "第一章", text: "正文甲" },
        { id: "e2", order: 2, title: "空章", text: "" },
        { id: "e3", order: 3, title: "第三章", text: "正文乙" }
      ]
    })
  } as unknown as LongBookAnalysisSourceStore;
  const service = new StoryBlockLibraryService({
    workspaceDirectory,
    analysisSources: sourceStore
  });
  const state = new DecompositionJobStateStore(workspaceDirectory);
  const now = new Date().toISOString();
  const job = {
    schemaVersion: 1 as const,
    id: "decomp_empty_chapters",
    createdAt: now,
    updatedAt: now,
    mode: "continuation" as const,
    outputVersion: 1,
    targetSelection: {
      action: "create" as const,
      kind: "long" as const,
      title: "测试书"
    },
    target: {
      kind: "long" as const,
      bookId: "book_test",
      baseRevision: 0,
      state: "completed" as const
    },
    source: {
      sourceId: "emptySource",
      sourceRevision: 1,
      title: "含空章原书",
      fingerprint: "a".repeat(64),
      confirmationId: "confirm_empty",
      confirmedAt: now,
      chapterCount: 3,
      characterCount: 6,
      range: { start: 2, end: 3 }
    },
    profile: DEFAULT_DECOMPOSITION_PROFILE,
    models: {
      reading: {
        modelId: "faux",
        thinkingLevel: "off" as const,
        contextWindow: 128_000
      },
      integration: {
        modelId: "faux",
        thinkingLevel: "off" as const,
        contextWindow: 128_000
      }
    },
    chunks: [
      {
        id: "chunk:1",
        startOrder: 1,
        endOrder: 3,
        chapterIds: ["e1", "e2", "e3"],
        estimatedTokens: 1
      }
    ],
    chronicleSegments: [],
    phase: "done" as const,
    status: "completed" as const,
    autoContinue: false,
    units: {
      "chronicle:1": {
        phase: "integrate" as const,
        status: "done" as const,
        attempts: 1,
        inputRevision: "rev1",
        dependencies: [],
        outputRefs: [],
        receiptIds: [],
        updatedAt: now
      }
    }
  };
  const preparation = {
    operationId: "operation_empty",
    bookId: "book_test",
    groupId: "group_test",
    libraryIds: {
      character: "lib_char",
      plot: "lib_plot",
      draft: "lib_draft",
      other: "lib_other",
      gimmick: "lib_gimmick"
    },
    paths: {
      book: workspaceDirectory,
      materials: workspaceDirectory,
      groups: workspaceDirectory
    },
    steps: ["created"]
  };
  await state.initialize(job, preparation);
  const records = new DecompositionRecordStore((id) => state.directory(id));
  await records.save(job, "chronicle:1", {
    kind: "asset",
    asset: {
      kind: "chronicle",
      summary: "主线事件",
      points: [
        {
          title: "跨章事件",
          summary: "跨越空章",
          startOrder: 2,
          endOrder: 3
        },
        {
          title: "空章事件",
          summary: "没有正文",
          startOrder: 2,
          endOrder: 2
        }
      ]
    }
  });
  return { service, state, records, job, preparation };
}
