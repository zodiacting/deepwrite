import {
  decompositionReadingUnitId,
  type DecompositionChroniclePoint,
  type DecompositionRecord,
  type LongBookDecompositionJob,
  type StoryBlockRange
} from "@maomaoxiezuo/contracts";
import { mapDecompositionReads } from "./read-cache";

export type ReadDecompositionRecord = (
  unitId: string
) => Promise<DecompositionRecord | undefined>;

export function chronicleReadingUnits(
  job: LongBookDecompositionJob,
  unitId: string
) {
  const segment = job.chronicleSegments.find(({ id }) => id === unitId);
  const chunks = new Set(segment?.chunkIds);
  return job.chunks
    .filter(({ id }) => chunks.has(id))
    .flatMap((chunk) =>
      chunk.chapterIds.map((chapterId) => ({
        chunkId: chunk.id,
        chapterId,
        id: decompositionReadingUnitId(chunk, chapterId)
      }))
    )
    .filter(({ id }) => job.units[id]?.status === "done");
}

export async function resolveChronicleEventRefs(
  job: LongBookDecompositionJob,
  unitId: string,
  points: readonly DecompositionChroniclePoint[],
  read: ReadDecompositionRecord
): Promise<StoryBlockRange[][]> {
  if (!points.some(({ sourceEventRefs }) => sourceEventRefs?.length))
    return points.map(() => []);
  const readings = await mapDecompositionReads(
    chronicleReadingUnits(job, unitId),
    async ({ id, chunkId, chapterId }) => {
      const record = await read(id);
      if (
        record?.data.kind !== "reading" ||
        record.data.card.chunkId !== chunkId
      )
        return undefined;
      return record.data.card.chapters.find(
        (chapter) => chapter.chapterId === chapterId
      );
    }
  );
  const events = new Map<string, { order: number; range?: StoryBlockRange }>();
  const ambiguous = new Set<string>();
  for (const chapter of readings) {
    if (!chapter) continue;
    for (const { localId, resolvedRange } of chapter.chapterEvents ?? []) {
      const ref = `${chapter.chapterId}:${localId}`;
      if (events.has(ref)) ambiguous.add(ref);
      events.set(ref, {
        order: chapter.order,
        ...(resolvedRange?.chapterId === chapter.chapterId &&
        resolvedRange.chapterOrder === chapter.order
          ? { range: resolvedRange }
          : {})
      });
    }
  }

  return points.map(({ startOrder, endOrder, sourceEventRefs }) =>
    [...new Set(sourceEventRefs ?? [])].flatMap((ref) => {
      const event = events.get(ref);
      if (
        !event ||
        ambiguous.has(ref) ||
        event.order < startOrder ||
        event.order > endOrder
      )
        throw new Error(
          `编年段 ${unitId} 的事件引用不在分配的阅读块及剧情点章节范围内：${ref}`
        );
      return event.range ? [event.range] : [];
    })
  );
}
