import { join } from "node:path";
import {
  DecompositionWritingSnapshotSchema,
  DecompositionTargetPreparationSchema,
  LongBookDecompositionJobSchema,
  type DecompositionAsset,
  type DecompositionWritingSource,
  type LongBookDecompositionJob
} from "@maomaoxiezuo/contracts";
import {
  commitProjectTransaction,
  recoverProjectTransaction
} from "../project-transaction";
import { readNoFollowFile } from "../long-project-store/io";
import {
  planDecompositionTarget,
  prepareDecompositionTarget
} from "./target-service";
import {
  prepareDecompositionUnit,
  decompositionChapterReadingUnitIds
} from "./unit-persistence";
import { writeDecompositionLongUnit } from "./long-unit-writer";
import { finalizeDecomposition } from "./completion-service";
import { readDecompositionRegistry } from "./query";
import type { DecompositionService } from "./service";

const snapshotSchema = DecompositionWritingSnapshotSchema;
type Snapshot = ReturnType<typeof snapshotSchema.parse>;
const maxBytes = 32 * 1024 * 1024;

/** Replay saved results into an original book, without changing the material task or invoking a model. */
const pending = new Map<string, Promise<DecompositionWritingSource>>();
export function openDecompositionWritingSource(
  service: DecompositionService,
  jobId: string
) {
  const key = service.state.directory(jobId);
  const existing = pending.get(key);
  if (existing) return existing;
  const operation = replayWritingSource(service, jobId);
  pending.set(key, operation);
  void operation
    .finally(() => {
      if (pending.get(key) === operation) pending.delete(key);
    })
    .catch(() => undefined);
  return operation;
}
async function replayWritingSource(
  service: DecompositionService,
  jobId: string
) {
  const original = await service.state.load(jobId);
  if (original.status !== "completed" || !original.target)
    throw new Error("请先完成拆书，再进入对话改编。");
  if (original.target.kind === "long") {
    await service.longs.open({ bookId: original.target.bookId });
    return {
      bookId: original.target.bookId,
      writingIntent: original.writingIntent
    };
  }
  if (original.target.kind === "story-blocks")
    throw new Error("仅拆剧情块的任务请在剧情块库中使用。");
  const root = service.state.directory(jobId);
  await recoverProjectTransaction(root, maxBytes);
  let snapshot: Snapshot | undefined;
  try {
    const { bytes } = await readNoFollowFile(
      join(root, "writing-source.json"),
      maxBytes,
      "对话接续记录",
      root
    );
    snapshot = snapshotSchema.parse(JSON.parse(bytes.toString("utf8")));
    if (
      snapshot.job.id !== original.id ||
      snapshot.job.outputVersion !== original.outputVersion ||
      JSON.stringify(snapshot.job.source) !== JSON.stringify(original.source)
    )
      throw new Error("对话接续记录与拆书来源不一致。");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (snapshot?.completion.finalized && snapshot.job.target?.kind === "long") {
    await service.longs.open({ bookId: snapshot.job.target.bookId });
    return {
      bookId: snapshot.job.target.bookId,
      writingIntent: original.writingIntent
    };
  }
  // Validate the retained source and every result before creating any destination.
  const source = await service.source(original);
  for (const [id, unit] of Object.entries(original.units))
    if (unit.status === "done") await service.reader.record(original, id);
  const registry = await readDecompositionRegistry(original, service.reader);
  if (!snapshot) {
    const job = LongBookDecompositionJobSchema.parse({
      ...original,
      mode: "continuation",
      target: undefined,
      targetSelection: {
        kind: "long",
        action: "create",
        title: original.source.title.slice(0, 120)
      },
      phase: "prepare_target",
      status: "idle",
      units: Object.fromEntries(
        Object.entries(original.units).map(([id, unit]) => [
          id,
          {
            ...unit,
            outputRefs: [],
            receiptIds: [],
            requiredReceiptIds: [],
            regenerateApproved: undefined
          }
        ])
      )
    });
    snapshot = snapshotSchema.parse({
      job,
      preparation: planDecompositionTarget(
        job,
        (await service.state.readPreparation(jobId)).paths
      ),
      completion: {}
    });
  }
  const saved = snapshot;
  const persist = async () => {
    await commitProjectTransaction({
      projectRoot: root,
      maxFileBytes: maxBytes,
      operations: [
        {
          path: "writing-source.json",
          content: JSON.stringify(snapshotSchema.parse(saved))
        }
      ]
    });
  };
  // The native helpers use this journal, never the original material job's state.
  const state = {
    async save(job: LongBookDecompositionJob) {
      saved.job = job;
      await persist();
    },
    async readPreparation() {
      return saved.preparation;
    },
    async savePreparation(
      _id: string,
      preparation: import("./job-state-store").TargetPreparation
    ) {
      saved.preparation =
        DecompositionTargetPreparationSchema.parse(preparation);
      await persist();
    },
    async completion() {
      return saved.completion;
    },
    async saveCompletion(_id: string, completion: Snapshot["completion"]) {
      saved.completion = completion;
      await persist();
    }
  };
  await persist();
  const job = saved.job;
  if (!job.target)
    await prepareDecompositionTarget(
      job,
      state,
      service.longs,
      service.catalog,
      source.chapters.filter(
        ({ order }) =>
          order >= job.source.range.start && order <= job.source.range.end
      )
    );
  if (job.target?.kind !== "long") throw new Error("原书接续目标不完整。");
  const assets: DecompositionAsset[] = [];
  for (const [id, unit] of Object.entries(original.units)) {
    if (unit.status !== "done" || !id.startsWith("character:")) continue;
    const { data } = await service.reader.record(original, id);
    if (data.kind === "asset") assets.push(data.asset);
  }
  for (const [id, originalUnit] of Object.entries(original.units)) {
    const unit = job.units[id]!;
    if (originalUnit.status !== "done" || unit.receiptIds.length) continue;
    const { data } = await service.reader.record(original, id);
    const { base, recordOnly } = prepareDecompositionUnit(
      job,
      id,
      data,
      registry
    );
    let refs = unit.outputRefs;
    if (!recordOnly) {
      const chapter =
        data.kind === "reading" ? data.card.chapters[0]! : undefined;
      const chapterReadings = [];
      if (chapter)
        for (const readingId of decompositionChapterReadingUnitIds(
          original,
          chapter.chapterId
        )) {
          const record = await service.reader.record(original, readingId);
          if (record.data.kind === "reading")
            chapterReadings.push(record.data.card.chapters[0]!);
        }
      refs = (
        await writeDecompositionLongUnit(
          service.longs,
          job,
          id,
          data,
          base,
          registry,
          {
            assets,
            chapterReadings,
            ...(chapter
              ? {
                  sourceBody: source.chapters.find(
                    ({ id }) => id === chapter.chapterId
                  )!.text
                }
              : {})
          }
        )
      ).refs;
      job.target.baseRevision++;
    }
    unit.outputRefs = refs;
    unit.receiptIds = [base.id];
    await persist();
  }
  const opened = await service.longs.open({ bookId: job.target.bookId });
  await service.longs.updateBindings({
    bookId: job.target.bookId,
    linkedMaterialIdsByKind: Object.fromEntries(
      Object.entries(original.target.libraryIds).map(([kind, id]) => [
        kind,
        [
          ...new Set([
            ...(opened.book.linkedMaterialIdsByKind[
              kind as keyof typeof original.target.libraryIds
            ] ?? []),
            id
          ])
        ]
      ])
    ),
    linkedSkillIdsByKind: opened.book.linkedSkillIdsByKind,
    linkedResourceStageScopes: opened.book.linkedResourceStageScopes
  });
  await finalizeDecomposition(
    job,
    state,
    service.longs,
    service.catalog,
    service.reader,
    { sourceOnly: true }
  );
  return { bookId: job.target.bookId, writingIntent: original.writingIntent };
}
