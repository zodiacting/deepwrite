import {
  isChronicleStitchUnit,
  type LongBookAnalysisChapter,
  type LongBookDecompositionJob,
  type StoryBlockPack
} from "@maomaoxiezuo/contracts";
import type { StoryBlockLibraryService } from "../story-block-library/service";
import { chapterRecord, now } from "../story-block-library/helpers";
import { decompositionResourceId } from "./identity";
import type { DecompositionRecordsReader } from "./records-reader";
import { materializeDecompositionStoryBlocks } from "./story-blocks-materializer";

import { chronicleReadingUnits } from "./chronicle-event-refs";
import { decompositionSha } from "./content-guard";
import { mapDecompositionReads } from "./read-cache";

const generatedPackId = (job: LongBookDecompositionJob) =>
  decompositionResourceId("story_block_pack", job.id, "decomposition");

function snapshot(
  job: LongBookDecompositionJob,
  chapters: readonly LongBookAnalysisChapter[]
) {
  return chapters
    .filter(
      ({ order }) =>
        order >= job.source.range.start && order <= job.source.range.end
    )
    .map(({ id, order, title, text, volume }) => ({
      ...chapterRecord({
        chapterId: id,
        order,
        title: title.trim().slice(0, 300) || `第${order}章`,
        text
      }),
      ...(volume ? { volume: volume.slice(0, 256) } : {})
    }));
}
type Chapters = ReturnType<typeof snapshot>;
const chapterIndex = (chapters: Chapters) =>
  chapters.map(({ text: _text, ...chapter }) => chapter);

function initialPack(
  job: LongBookDecompositionJob,
  chapters: Chapters
): StoryBlockPack {
  const at = now();
  const title =
    job.targetSelection.kind === "story-blocks" &&
    job.targetSelection.action === "create"
      ? job.targetSelection.title
      : job.source.title;
  return {
    schemaVersion: 1,
    packId: generatedPackId(job),
    revision: 1,
    title: title.trim().slice(0, 300) || "剧情块集",
    source: {
      kind: "analysis_source",
      sourceId: job.source.sourceId,
      sourceRevision: job.source.sourceRevision,
      fingerprint: job.source.fingerprint,
      range: job.source.range,
      chapterCount: chapters.length
    },
    tags: [],
    chapters: chapterIndex(chapters),
    blocks: [],
    createdAt: at,
    updatedAt: at
  };
}

function assertSameSource(
  job: LongBookDecompositionJob,
  pack: StoryBlockPack,
  chapters: Chapters
) {
  if (
    pack.source.kind !== "analysis_source" ||
    pack.source.sourceId !== job.source.sourceId ||
    pack.source.sourceRevision !== job.source.sourceRevision ||
    pack.source.fingerprint !== job.source.fingerprint ||
    pack.source.range.start !== job.source.range.start ||
    pack.source.range.end !== job.source.range.end ||
    pack.chapters.length !== chapters.length ||
    pack.chapters.some((record, index) => {
      const chapter = chapters[index]!;
      return (
        record.chapterId !== chapter.chapterId ||
        record.order !== chapter.order ||
        record.textSha256 !== chapter.textSha256
      );
    })
  )
    throw new Error("剧情块集与已确认的来源版次或章节范围不一致。");
}

export async function prepareStoryBlocksTarget(
  job: LongBookDecompositionJob,
  library: StoryBlockLibraryService,
  source: readonly LongBookAnalysisChapter[]
) {
  const selection = job.targetSelection;
  if (selection.kind !== "story-blocks")
    throw new Error("剧情块集目标不匹配。");
  const chapters = snapshot(job, source);
  const created = initialPack(job, chapters);
  const packId =
    selection.action === "select" ? selection.packId : created.packId;
  const indexed = (await library.listPacks()).some(
    (pack) => pack.packId === packId
  );
  const pack =
    selection.action === "select" || indexed
      ? await library.getPack(packId)
      : await library.upsertPack(created, chapters, 0);
  assertSameSource(job, pack, chapters);
  job.target = {
    kind: "story-blocks",
    packId,
    baseRevision: pack.revision,
    state: "ready"
  };
}

export async function completeStoryBlocks(
  job: LongBookDecompositionJob,
  library: StoryBlockLibraryService,
  reader: DecompositionRecordsReader,
  source: readonly LongBookAnalysisChapter[]
) {
  const target = job.target?.kind === "story-blocks" ? job.target : undefined;
  const packId = target?.packId ?? generatedPackId(job);
  const chapters = snapshot(job, source);
  const { blocks, outputDigest } = await reader.snapshot(async () => {
    const materialized = await materializeDecompositionStoryBlocks(
      job,
      chapters,
      (id) => reader.record(job, id)
    );
    if (!materialized.length)
      return { blocks: materialized, outputDigest: undefined };
    const chronicles = Object.keys(job.units).filter(
      (id) =>
        id.startsWith("chronicle:") &&
        !isChronicleStitchUnit(id) &&
        job.units[id]?.status === "done"
    );
    const ids = new Set([
      ...chronicles,
      ...chronicles.flatMap((id) =>
        chronicleReadingUnits(job, id).map(({ id }) => id)
      ),
      ...Object.keys(job.units).filter(
        (id) => isChronicleStitchUnit(id) && job.units[id]?.status === "done"
      )
    ]);
    const outputs = await mapDecompositionReads([...ids].sort(), async (id) => [
      id,
      decompositionSha(JSON.stringify((await reader.record(job, id)).data))
    ]);
    return {
      blocks: materialized,
      outputDigest: decompositionSha(JSON.stringify(outputs))
    };
  });
  if (!outputDigest) {
    if (job.mode === "story-blocks")
      throw new Error("拆解未产出任何有效剧情块，无法保存剧情块集。");
    return;
  }
  const current =
    target || (await library.listPacks()).some((pack) => pack.packId === packId)
      ? await library.getPack(packId)
      : undefined;
  if (current) assertSameSource(job, current, chapters);

  const ownSource =
    current?.source.decompositionJobId === job.id ? current.source : undefined;
  const receiptRevision = ownSource?.decompositionPackRevision;
  // Adopt an interrupted write only while the pack is still at that exact
  // revision. A later edit keeps the receipt but must not advance the CAS base.
  const recoveredRevision =
    target &&
    current?.revision === receiptRevision &&
    receiptRevision === target.baseRevision + 1
      ? receiptRevision
      : undefined;
  if (ownSource?.outputDigest === outputDigest) {
    job.storyBlockPackId = packId;
    if (target && recoveredRevision) target.baseRevision = recoveredRevision;
    return;
  }
  const expectedRevision = target
    ? (recoveredRevision ?? target.baseRevision)
    : (receiptRevision ?? (ownSource && current?.revision === 1 ? 1 : 0));
  const revision = (current?.revision ?? 0) + 1;
  const pack = current ?? initialPack(job, chapters);
  const next = await library.upsertPack(
    {
      ...pack,
      revision,
      source: {
        ...pack.source,
        decompositionJobId: job.id,
        outputDigest,
        decompositionPackRevision: revision,
        ...(job.target?.kind === "long"
          ? { supplementaryLongBookId: job.target.bookId }
          : {})
      },
      blocks: [
        ...blocks,
        ...pack.blocks.filter((block) => block.origin !== "decomposition")
      ].map((block, index) => ({ ...block, order: index + 1 })),
      updatedAt: now()
    },
    chapters,
    expectedRevision
  );
  job.storyBlockPackId = next.packId;
  if (target) target.baseRevision = next.revision;
}
