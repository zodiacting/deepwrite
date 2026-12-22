import { createHash } from "node:crypto";
import {
  estimateTextTokens,
  PlotFusionBlockSchema,
  type PlotFusionSourceRef
} from "@maomaoxiezuo/contracts";
export function digest(text: string) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
// Mutable display names, summaries, tree order and per-turn permissions never identify a source.
export function blockIdFor(ref: PlotFusionSourceRef) {
  let key: unknown[];
  switch (ref.kind) {
    case "saved":
      key = [
        ref.sourceId,
        ref.revision,
        ref.fingerprint,
        ref.startChapterIndex,
        ref.endChapterIndex,
        ref.chapterIds
      ];
      break;
    case "decomposition":
      key = [ref.jobId, ref.pointId, ref.unitId, ref.startOrder, ref.endOrder];
      break;
    case "long":
      key = [ref.bookId, ref.bookUpdatedAt, ref.chapterCardIds];
      break;
    case "story_block_pack":
      key = [
        ref.packId,
        ref.packRevision,
        ref.blockId,
        ref.blockRevision,
        ref.ranges.map(
          ({ chapterId, startCodePoint, endCodePoint, sha256 }) => [
            chapterId,
            startCodePoint,
            endCodePoint,
            sha256
          ]
        )
      ];
      break;
    case "reference":
      key = [
        ref.catalogBookId,
        ref.editionId,
        ref.ranges,
        ref.cardId,
        ref.blockRevision
      ];
      break;
    case "shelf":
      key = [ref.workId, ref.episodeKey];
      break;
    case "paste":
      key = [ref.pasteId, digest(ref.text)];
      break;
  }
  return digest(JSON.stringify([ref.kind, ...key]));
}
export function blockFor(
  sourceRef: PlotFusionSourceRef,
  title: string,
  summary: string,
  text: string
) {
  return PlotFusionBlockSchema.parse({
    blockId: blockIdFor(sourceRef),
    sourceRef,
    title,
    summary,
    charCount: Array.from(text).length,
    estimatedTokens: estimateTextTokens(text)
  });
}
