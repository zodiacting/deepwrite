import {
  decompositionEvidenceBudget,
  isChronicleStitchUnit,
  type DecompositionAsset,
  type LongBookDecompositionJob
} from "@maomaoxiezuo/contracts";
import { briefTokens } from "./brief-text";
import { mapDecompositionReads } from "./read-cache";

// Keep the original unit and point indices across batching and restarts. Splits
// only expose candidate edges to the reviewer; they never merge any text.
function reviewWindows(segments: readonly ChronicleSegment[]) {
  return segments.flatMap(({ unitId, points }, segmentIndex) => {
    const windows: (ChronicleSegment & {
      segmentIndex: number;
      offset: number;
    })[] = [];
    let offset = 0;
    for (let i = 1; i < points.length; i++) {
      const left = points[i - 1]!,
        right = points[i]!;
      if (
        left.startOrder !== left.endOrder ||
        right.startOrder !== right.endOrder ||
        left.endOrder + 1 !== right.startOrder ||
        points[i - 2]?.endOrder === left.startOrder ||
        points[i + 1]?.startOrder === right.endOrder
      )
        continue;
      windows.push({
        unitId,
        points: points.slice(offset, i),
        offset,
        segmentIndex
      });
      offset = i;
    }
    windows.push({
      unitId,
      points: points.slice(offset),
      offset,
      segmentIndex
    });
    return windows;
  });
}

type StitchBatch = NonNullable<
  LongBookDecompositionJob["units"][string]["stitchBatch"]
>;
function selectedWindows(
  segments: readonly ChronicleSegment[],
  batch?: StitchBatch
) {
  if (!batch?.pointWindow) return segments;
  const [first, last] = batch.pointWindow;
  return reviewWindows(segments).filter(
    ({ segmentIndex, offset }) =>
      (segmentIndex !== 0 || offset >= first) &&
      (segmentIndex !== segments.length - 1 || offset <= last)
  );
}
export function stitchSegmentSlice(
  job: LongBookDecompositionJob,
  unitId: string,
  segments: readonly ChronicleSegment[]
) {
  const batch = job.units[unitId]?.stitchBatch;
  return batch
    ? selectedWindows(
        segments.slice(batch.startBoundary, batch.endBoundary + 1),
        batch
      )
    : segments;
}
const EDGE_POINTS = 2;
export const stitchBriefTitle = "【相邻剧情点边界：段内逐章切分与跨段交界】";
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
  const batch = stitchId ? job.units[stitchId]?.stitchBatch : undefined;
  const selected = batch
    ? ids.slice(batch.startBoundary, batch.endBoundary + 1)
    : ids;
  const segments = await mapDecompositionReads(selected, async (unitId) => {
    const asset =
      job.units[unitId]?.status === "done" ? await read(unitId) : undefined;
    return { unitId, points: asset?.kind === "chronicle" ? asset.points : [] };
  });
  return selectedWindows(segments, batch);
}

export type ChronicleSegment = {
  unitId: string;
  points: Chronicle["points"];
  offset?: number;
};
export type ChroniclePointRef = Stitch["merges"][number]["pointRefs"][number];
export const chroniclePointKey = ({ unitId, pointIndex }: ChroniclePointRef) =>
  `${unitId}:${pointIndex}`;

export function chronicleBoundaries(segments: readonly ChronicleSegment[]) {
  return segments.slice(1).map((right, index) => {
    const left = segments[index]!;
    const count = left.unitId === right.unitId ? 1 : EDGE_POINTS;
    const tail = Math.max(0, left.points.length - count);
    return {
      left: left.points.slice(tail).map((point, index) => ({
        unitId: left.unitId,
        pointIndex: (left.offset ?? 0) + tail + index,
        point
      })),
      right: right.points.slice(0, count).map((point, pointIndex) => ({
        unitId: right.unitId,
        pointIndex: (right.offset ?? 0) + pointIndex,
        point
      }))
    };
  });
}

function boundaryEvidence(
  point: ChronicleSegment["points"][number],
  includeMeta: boolean
) {
  const { title, summary } = point;
  const meta = includeMeta ? point.meta : undefined;
  return [
    `${title.slice(0, 80)}：${summary.length > 120 ? `${summary.slice(0, 60)}…${summary.slice(-59)}` : summary}`,
    meta?.conflict && `冲突：${meta.conflict.slice(0, 40)}`,
    meta?.hookOrPayoff && `结果或悬念：${meta.hookOrPayoff.slice(-60)}`
  ]
    .filter(Boolean)
    .join("｜");
}

export function stitchBoundaryLines(
  segments: readonly ChronicleSegment[],
  includeMeta = true
) {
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
                `${side} unitId=${unitId} pointIndex=${pointIndex}｜第${point.startOrder}–${point.endOrder}章｜${boundaryEvidence(point, includeMeta)}`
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
  const batches: StitchBatch[] = [];
  const windows = reviewWindows(segments);
  const append = (start: number, end: number) => {
    const left = windows[start]!,
      right = windows[end]!;
    const needsWindow = windows.length !== segments.length;
    batches.push({
      startBoundary: left.segmentIndex,
      endBoundary: right.segmentIndex,
      ...(needsWindow
        ? { pointWindow: [left.offset, right.offset] as [number, number] }
        : {})
    });
  };
  const budget = decompositionEvidenceBudget(job.models.integration);
  const header = briefTokens(stitchBriefTitle) + 1;
  let used = header;
  let startBoundary = 0;
  const lines = stitchBoundaryLines(windows);
  for (const [index, line] of lines.entries()) {
    const cost = briefTokens(line) + 1;
    if (used + cost > budget && index > startBoundary) {
      append(startBoundary, index);
      startBoundary = index;
      used = header;
    }
    used += cost;
  }
  if (lines.length) append(startBoundary, lines.length);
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
    const usedKey = keys.find((key) => used.has(key));
    if (usedKey)
      throw new Error(
        `缝合决议不能重复引用同一剧情点：${usedKey} 已在另一组合并。请排除此点，剩余不足两点或不连续时取消该组合并；无其他合并可提交 merges: []。`
      );
    if (new Set(keys).size !== keys.length)
      throw new Error("缝合决议不能重复引用同一剧情点。");
    const remaining = new Set(keys);
    const queue = [keys[0]!];
    remaining.delete(queue[0]!);
    for (const key of queue)
      for (const neighbor of linked.get(key) ?? [])
        if (remaining.delete(neighbor)) queue.push(neighbor);
    if (remaining.size)
      throw new Error(
        "缝合只能连接相邻编年段交界处或段内待复核、章节连续的剧情点。"
      );
    keys.forEach((key) => used.add(key));
  }
}
