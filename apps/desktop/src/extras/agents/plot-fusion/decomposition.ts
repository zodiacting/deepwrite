import { decompositionReadingUnitId } from "@maomaoxiezuo/contracts";
import type {
  LongBookDecompositionJob,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts";
import { blockFor } from "./block-identity";
import type { FusionCore } from "./source-core";
export async function decompositionBlocks(
  core: FusionCore,
  job: LongBookDecompositionJob,
  filter?: string
) {
  const blocks: PlotFusionBlock[] = [];
  const units = Object.entries(job.units);
  // Prefer complete arcs; reading cards are a fallback, not thousands of extra IPC reads.
  const hasChronicle =
    !filter &&
    units.some(([id, u]) => id.startsWith("chronicle:") && u.status === "done");
  for (const [unitId, unit] of units) {
    if (
      (filter && filter !== unitId) ||
      (hasChronicle && !unitId.startsWith("chronicle:")) ||
      unit.status !== "done" ||
      !/^(chronicle|reading):/u.test(unitId)
    )
      continue;
    const records = await core.unit(job.id, unitId);
    for (const { data } of records) {
      const points =
        data.kind === "asset" && data.asset.kind === "chronicle"
          ? data.asset.points
          : data.kind === "reading"
            ? data.card.chapters.map((c) => ({
                ...c,
                startOrder: c.order,
                endOrder: c.order
              }))
            : [];
      for (const [i, point] of points.entries()) {
        const { startOrder, endOrder, title, summary } = point;
        if (
          startOrder < job.source.range.start ||
          endOrder > job.source.range.end ||
          endOrder < startOrder
        )
          throw new Error("拆书情节点超出授权范围。");
        blocks.push(
          blockFor(
            {
              kind: "decomposition",
              jobId: job.id,
              jobName: job.source.title,
              unitId,
              pointId: `${unitId}:${i}`,
              sourceId: job.source.sourceId,
              startOrder,
              endOrder,
              chapterLabel: `第${startOrder}–${endOrder}章`
            },
            title,
            summary,
            ""
          )
        );
      }
    }
  }
  // Unit/object iteration order is an implementation detail of the analysis
  // store. The picker is a reading surface, so expose every book's blocks in
  // chapter order with a stable title tie-breaker instead of leaking that order.
  return blocks.sort((left, right) => {
    const a = left.sourceRef.kind === "decomposition" ? left.sourceRef : null;
    const b = right.sourceRef.kind === "decomposition" ? right.sourceRef : null;
    return (
      (a?.startOrder ?? Number.MAX_SAFE_INTEGER) -
        (b?.startOrder ?? Number.MAX_SAFE_INTEGER) ||
      (a?.endOrder ?? Number.MAX_SAFE_INTEGER) -
        (b?.endOrder ?? Number.MAX_SAFE_INTEGER) ||
      left.title.localeCompare(right.title, "zh-CN")
    );
  });
}

/** Return only the facing edge's reading summary, never a card's quotes or other chapters. */
export async function neighborSummary(
  core: FusionCore,
  job: LongBookDecompositionJob,
  chapterId: string,
  order: number,
  direction: -1 | 1
) {
  const chunks = job.chunks.filter((c) => c.chapterIds.includes(chapterId));
  const edge = direction < 0 ? chunks.at(-1) : chunks[0];
  if (!edge) return;
  const id = decompositionReadingUnitId(edge, chapterId);
  if (job.units[id]?.status !== "done") return;
  for (const record of await core.unit(job.id, id)) {
    if (record.unitId !== id || record.data.kind !== "reading") continue;
    const card = record.data.card;
    if (card.chunkId !== edge.id) continue;
    const match = card.chapters.find(
      (c) =>
        c.chapterId === chapterId &&
        c.order === order &&
        c.segmentIndex === edge.segment?.index
    );
    if (match) return match.summary;
  }
}
