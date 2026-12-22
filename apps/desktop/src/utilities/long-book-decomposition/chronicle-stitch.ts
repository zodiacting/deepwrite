import {
  decompositionEvidenceBudget,
  isChronicleStitchUnit,
  type DecompositionAsset,
  type LongBookDecompositionJob
} from "@maomaoxiezuo/contracts";
import { briefTokens } from "./brief-text";
import { mapDecompositionReads } from "./read-cache";

export function stitchSegmentSlice<T>(
  job: LongBookDecompositionJob,
  unitId: string,
  segments: readonly T[]
): readonly T[] {
  const batch = job.units[unitId]?.stitchBatch;
  return batch
    ? segments.slice(batch.startBoundary, batch.endBoundary + 1)
    : segments;
}
const EDGE_POINTS = 2;
export const stitchBriefTitle = "【相邻编年段交界】";
type Chronicle = Extract<DecompositionAsset, { kind: "chronicle" }>;
type Stitch = Extract<DecompositionAsset, { kind: "chronicle-stitch" }>;
type ReadAsset = (unitId: string) => Promise<DecompositionAsset | undefined>;

export async function readChronicleSegments(
  job: LongBookDecompositionJob,
  read: ReadAsset,
  stitchId?: string
) {
  // Old tasks may have chronicle records without the segment plan.
  const ids = job.chronicleSegments.length
    ? job.chronicleSegments.map(({ id }) => id)
    : Object.keys(job.units).filter(
        (id) => id.startsWith("chronicle:") && !isChronicleStitchUnit(id)
      );
  const selected = stitchId ? stitchSegmentSlice(job, stitchId, ids) : ids;
  return mapDecompositionReads(selected, async (unitId) => {
    const asset =
      job.units[unitId]?.status === "done" ? await read(unitId) : undefined;
    return { unitId, points: asset?.kind === "chronicle" ? asset.points : [] };
  });
}

export type ChronicleSegment = { unitId: string; points: Chronicle["points"] };
export type ChroniclePointRef = Stitch["merges"][number]["pointRefs"][number];
export const chroniclePointKey = ({ unitId, pointIndex }: ChroniclePointRef) =>
  `${unitId}:${pointIndex}`;

export function chronicleBoundaries(segments: readonly ChronicleSegment[]) {
  return segments.slice(1).map((right, index) => {
    const left = segments[index]!;
    const tail = Math.max(0, left.points.length - EDGE_POINTS);
    return {
      left: left.points.slice(tail).map((point, index) => ({
        unitId: left.unitId,
        pointIndex: tail + index,
        point
      })),
      right: right.points.slice(0, EDGE_POINTS).map((point, pointIndex) => ({
        unitId: right.unitId,
        pointIndex,
        point
      }))
    };
  });
}

export function stitchBoundaryLines(segments: readonly ChronicleSegment[]) {
  return chronicleBoundaries(segments).map(({ left, right }) =>
    left.length && right.length
      ? (
          [
            ["段尾", left],
            ["段首", right]
          ] as const
        )
          .flatMap(([side, points]) =>
            points.map(
              ({ unitId, pointIndex, point }) =>
                `${side} unitId=${unitId} pointIndex=${pointIndex}｜第${point.startOrder}–${point.endOrder}章｜${point.title.slice(0, 80)}：${point.summary.slice(0, 120)}`
            )
          )
          .join("\n")
      : ""
  );
}

export function planChronicleStitchBatches(
  job: LongBookDecompositionJob,
  segments: readonly ChronicleSegment[]
) {
  const batches: NonNullable<
    LongBookDecompositionJob["units"][string]["stitchBatch"]
  >[] = [];
  const budget = decompositionEvidenceBudget(job.models.integration);
  const header = briefTokens(stitchBriefTitle) + 1;
  let used = header;
  let startBoundary = 0;
  const lines = stitchBoundaryLines(segments);
  for (const [index, line] of lines.entries()) {
    const cost = briefTokens(line) + 1;
    if (used + cost > budget && index > startBoundary) {
      batches.push({ startBoundary, endBoundary: index });
      startBoundary = index;
      used = header;
    }
    used += cost;
  }
  if (lines.length) batches.push({ startBoundary, endBoundary: lines.length });
  return batches;
}

export function validateChronicleStitch(
  segments: readonly ChronicleSegment[],
  asset: Stitch,
  used = new Set<string>()
) {
  const boundaries = chronicleBoundaries(segments);
  const linked = new Map<string, Set<string>>();
  for (const { left, right } of boundaries)
    for (const a of left)
      for (const b of right) {
        if (
          b.point.startOrder > a.point.endOrder + 1 ||
          a.point.startOrder > b.point.endOrder + 1
        )
          continue;
        const first = chroniclePointKey(a);
        const second = chroniclePointKey(b);
        for (const [from, to] of [
          [first, second],
          [second, first]
        ] as const) {
          const neighbors = linked.get(from) ?? new Set<string>();
          neighbors.add(to);
          linked.set(from, neighbors);
        }
      }
  for (const merge of asset.merges) {
    const keys = merge.pointRefs.map(chroniclePointKey);
    if (new Set(keys).size !== keys.length || keys.some((key) => used.has(key)))
      throw new Error("缝合决议不能重复引用同一剧情点。");
    const remaining = new Set(keys);
    const queue = [keys[0]!];
    remaining.delete(queue[0]!);
    for (const key of queue)
      for (const neighbor of linked.get(key) ?? [])
        if (remaining.delete(neighbor)) queue.push(neighbor);
    if (remaining.size)
      throw new Error("缝合只能连接相邻编年段交界处、章节连续的剧情点。");
    keys.forEach((key) => used.add(key));
  }
}
