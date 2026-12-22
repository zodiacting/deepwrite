import {
  isChronicleStitchUnit,
  decompositionReadingUnitId,
  type DecompositionChroniclePoint,
  type LongBookDecompositionJob,
  type StoryBlock,
  type StoryBlockMeta,
  type StoryBlockRange
} from "@maomaoxiezuo/contracts";
import { blockFromRanges } from "../story-block-library/helpers";
import {
  codePointLength,
  makeRange,
  normalizeBlockRanges,
  sha256Text,
  sliceCodePoints,
  type StoryBlockChapterText
} from "../story-block-library/ranges";
import { mapDecompositionReads } from "./read-cache";
import { decompositionResourceId } from "./identity";
import {
  stitchSegmentSlice,
  chroniclePointKey,
  readChronicleSegments,
  validateChronicleStitch
} from "./chronicle-stitch";

import {
  resolveChronicleEventRefs,
  type ReadDecompositionRecord
} from "./chronicle-event-refs";

function pointRanges(
  point: DecompositionChroniclePoint,
  chaptersByOrder: ReadonlyMap<number, StoryBlockChapterText>,
  referenced: StoryBlockRange[],
  eventCounts: ReadonlyMap<string, number>
) {
  const orders = point.chapterOrders?.length
    ? [
        ...new Set([
          ...point.chapterOrders,
          ...referenced.map((range) => range.chapterOrder)
        ])
      ]
    : Array.from(
        { length: Math.max(0, point.endOrder - point.startOrder + 1) },
        (_, index) => point.startOrder + index
      );
  return orders.flatMap((order) => {
    const chapter = chaptersByOrder.get(order);
    if (!chapter?.text.trim()) return [];
    const precise = referenced.filter(
      (range) => range.chapterId === chapter.chapterId
    );
    if (
      orders.length === 1 &&
      (eventCounts.get(chapter.chapterId) ?? 0) > 1 &&
      precise.length > 0 &&
      precise.length === new Set(point.sourceEventRefs).size &&
      precise.every(
        (range) =>
          range.coverage === "verified_event" &&
          range.endCodePoint <= codePointLength(chapter.text) &&
          sha256Text(
            sliceCodePoints(
              chapter.text,
              range.startCodePoint,
              range.endCodePoint
            )
          ) === range.sha256
      )
    )
      return precise;
    return [
      makeRange(chapter, 0, codePointLength(chapter.text), "full_chapter")
    ];
  });
}

function mergedMeta(
  blocks: readonly StoryBlock[],
  override?: StoryBlockMeta
): StoryBlockMeta {
  const join = (key: "conflict" | "hookOrPayoff" | "turnSummary") =>
    override?.[key] ??
    [...new Set(blocks.flatMap(({ meta }) => (meta[key] ? [meta[key]] : [])))]
      .join("；")
      .slice(0, 2000);
  return {
    characters: [
      ...new Set([
        ...blocks.flatMap(({ meta }) => meta.characters),
        ...(override?.characters ?? [])
      ])
    ].slice(0, 500),
    tags: [
      ...new Set([
        ...blocks.flatMap(({ meta }) => meta.tags),
        ...(override?.tags ?? [])
      ])
    ].slice(0, 200),
    conflict: join("conflict"),
    hookOrPayoff: join("hookOrPayoff"),
    turnSummary: join("turnSummary")
  };
}

export async function materializeDecompositionStoryBlocks(
  job: LongBookDecompositionJob,
  chapters: readonly StoryBlockChapterText[],
  read: ReadDecompositionRecord
): Promise<StoryBlock[]> {
  const asset = async (id: string) => {
    const record = await read(id);
    return record?.data.kind === "asset" ? record.data.asset : undefined;
  };
  const segments = await readChronicleSegments(job, asset);
  const chaptersByOrder = new Map(
    chapters.map((chapter) => [chapter.order, chapter])
  );
  const chapterMap = new Map(
    chapters.map((chapter) => [chapter.chapterId, chapter])
  );
  const preciseOrders = new Set(
    segments.flatMap(({ points }) =>
      points
        .filter(
          ({ startOrder, endOrder, sourceEventRefs }) =>
            startOrder === endOrder && sourceEventRefs?.length
        )
        .map(({ startOrder }) => startOrder)
    )
  );
  const readingIds = new Set(
    job.chunks.flatMap((chunk) =>
      chunk.chapterIds.flatMap((id) => {
        const chapter = chapterMap.get(id);
        return chapter && preciseOrders.has(chapter.order)
          ? [decompositionReadingUnitId(chunk, id)]
          : [];
      })
    )
  );
  const eventCounts = new Map<string, number>();
  await mapDecompositionReads([...readingIds], async (id) => {
    if (job.units[id]?.status !== "done") return;
    const record = await read(id);
    if (record?.data.kind !== "reading") return;
    for (const { chapterId, chapterEvents } of record.data.card.chapters)
      eventCounts.set(
        chapterId,
        (eventCounts.get(chapterId) ?? 0) + (chapterEvents?.length ?? 0)
      );
  });
  const blocks = new Map<string, StoryBlock>();
  for (const { unitId, points } of segments) {
    const rangesByPoint = await resolveChronicleEventRefs(
      job,
      unitId,
      points,
      read
    );
    for (const [pointIndex, point] of points.entries()) {
      const key = chroniclePointKey({ unitId, pointIndex });
      const ranges = pointRanges(
        point,
        chaptersByOrder,
        rangesByPoint[pointIndex]!,
        eventCounts
      );
      if (!ranges.length) continue;
      blocks.set(
        key,
        blockFromRanges({
          blockId: decompositionResourceId("story_block", job.id, key),
          title: point.title,
          summary: point.summary.trim().slice(0, 4000) || point.title,
          ...normalizeBlockRanges(chapterMap, ranges),
          meta: point.meta,
          origin: "decomposition",
          order: blocks.size + 1
        })
      );
    }
  }
  const used = new Set<string>();
  for (const id of Object.keys(job.units)
    .filter(isChronicleStitchUnit)
    .sort()) {
    if (job.units[id]?.status !== "done") continue;
    const stitch = await asset(id);
    if (stitch?.kind !== "chronicle-stitch") continue;
    validateChronicleStitch(
      stitchSegmentSlice(job, id, segments),
      stitch,
      used
    );
    for (const merge of stitch.merges) {
      const members = merge.pointRefs
        .flatMap((ref) => {
          const key = chroniclePointKey(ref);
          const block = blocks.get(key);
          return block ? [{ key, block }] : [];
        })
        .sort((a, b) => a.block.order - b.block.order);
      if (members.length < 2) continue;
      const first = members[0]!;
      const originals = members.map(({ block }) => block);
      blocks.set(
        first.key,
        blockFromRanges({
          blockId: decompositionResourceId(
            "story_block",
            job.id,
            members.map(({ key }) => key).join("|")
          ),
          title: merge.title,
          summary: merge.summary,
          ...normalizeBlockRanges(
            chapterMap,
            originals.flatMap(({ ranges }) => ranges)
          ),
          meta: mergedMeta(originals, merge.meta),
          derivedFromBlockIds: originals.map(({ blockId }) => blockId),
          origin: "decomposition",
          order: first.block.order
        })
      );
      for (const { key } of members.slice(1)) blocks.delete(key);
    }
  }
  return [...blocks.values()].map((block, index) => ({
    ...block,
    order: index + 1
  }));
}
