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

/** Read just the assigned cards, in source order even after a retry. */
export async function readChronicleCards(
  job: LongBookDecompositionJob,
  unitId: string,
  read: ReadDecompositionRecord
) {
  return mapDecompositionReads(
    chronicleReadingUnits(job, unitId),
    async ({ id, chunkId, chapterId }) => {
      const record = await read(id);
      const card =
        record?.data.kind === "reading" ? record.data.card : undefined;
      const chapter = card?.chapters.find((c) => c.chapterId === chapterId);
      if (!card || card.chunkId !== chunkId || !chapter)
        throw new Error(`缺少阅读记录：${id}`);
      // Historical cards can hold multiple chapters. Only expose the one
      // assigned to this checkpoint, just as for a modern single-chapter card.
      return card.chapters.length === 1
        ? card
        : { ...card, chapters: [chapter] };
    }
  );
}

export async function resolveChronicleEventRefs(
  job: LongBookDecompositionJob,
  unitId: string,
  points: readonly DecompositionChroniclePoint[],
  read: ReadDecompositionRecord,
  requireCoverage = false
): Promise<StoryBlockRange[][]> {
  if (
    !requireCoverage &&
    !points.some(({ sourceEventRefs }) => sourceEventRefs?.length)
  )
    return points.map(() => []);
  const readings = (await readChronicleCards(job, unitId, read)).flatMap(
    (c) => c.chapters
  );
  // Only the final union of a light job is required to cover its story.
  // Do not apply this to staged parts, historical materialization or deep
  // jobs, whose primary results are independent of the optional block pack.
  if (requireCoverage) {
    const storyOrders = new Set(
      readings.filter((c) => c.chapterEvents?.length !== 0).map((c) => c.order)
    );
    const uncovered = new Set(storyOrders);
    for (const p of points) {
      const cover = (order: number) => {
        if (!storyOrders.has(order))
          throw new Error(
            `${unitId} 第${order}章没有可用的情节记录，请排除未读、跳过或无情节的章节。`
          );
        uncovered.delete(order);
      };
      if (p.chapterOrders?.length) {
        p.chapterOrders.forEach(cover);
      } else {
        for (let order = p.startOrder; order <= p.endOrder; order++)
          cover(order);
      }
    }
    if (uncovered.size) {
      const where = [...uncovered].slice(0, 12).join("、");
      throw new Error(
        `${unitId} ${points.length ? "遗漏已通读章节" : "未产出任何有效剧情块"}：第${where}章。请补齐所属事件的真实范围，或补交独立事件；不要逐章补占位卡。`
      );
    }
    // Multiple independent points in a chapter must not silently reuse the
    // same passage. Legacy cards with only a chapter fallback cannot tell us
    // which passage belongs to which point; keep the honest full-text fallback.
    const splitOrders = new Set(
      readings
        .filter((c) => (c.chapterEvents?.length ?? 0) > 1)
        .map((c) => c.order)
    );
    const refsByOrder = new Map<number, string[][]>();
    for (const { startOrder, endOrder, sourceEventRefs } of points) {
      if (startOrder !== endOrder || !splitOrders.has(startOrder)) continue;
      const refs = refsByOrder.get(startOrder) ?? [];
      refs.push([...new Set(sourceEventRefs)]);
      refsByOrder.set(startOrder, refs);
    }
    for (const [order, refs] of refsByOrder) {
      if (refs.length < 2) continue;
      const all = refs.flat();
      if (refs.some((r) => !r.length) || new Set(all).size !== all.length)
        throw new Error(
          `第${order}章有多个剧情点，请用 sourceEventRefs 分别引用对应的通读事件，不要重复引用同一段。`
        );
    }
  }
  const events = new Map<string, { order: number; range?: StoryBlockRange }>();
  const ambiguous = new Set<string>();
  for (const chapter of readings) {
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

  return points.map(
    ({ startOrder, endOrder, sourceEventRefs, chapterOrders }) =>
      [...new Set(sourceEventRefs ?? [])].flatMap((ref) => {
        const event = events.get(ref);
        if (
          !event ||
          ambiguous.has(ref) ||
          event.order < startOrder ||
          event.order > endOrder ||
          (requireCoverage &&
            chapterOrders?.length &&
            !chapterOrders.includes(event.order))
        )
          throw new Error(
            `编年段 ${unitId} 的事件引用不在分配的阅读块及剧情点章节范围内：${ref}`
          );
        return event.range ? [event.range] : [];
      })
  );
}
