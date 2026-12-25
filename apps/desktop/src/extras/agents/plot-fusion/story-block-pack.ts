import type {
  LongBookDecompositionJob,
  PlotFusionReferenceRange,
  PlotFusionResponse,
  PlotFusionSourceRef,
  StoryBlock
} from "@maomaoxiezuo/contracts";
import { blockFor, blockIdFor, digest } from "./block-identity";
import type { FusionCore } from "./source-core";

type PackRef = Extract<PlotFusionSourceRef, { kind: "story_block_pack" }>;

function rangeOf({
  chapterId,
  startCodePoint,
  endCodePoint,
  sha256
}: PlotFusionReferenceRange): PlotFusionReferenceRange {
  return { chapterId, startCodePoint, endCodePoint, sha256 };
}

export async function listPackBlocks(
  core: FusionCore,
  packId: string,
  job?: LongBookDecompositionJob
): Promise<PlotFusionResponse<"listChapters">> {
  const pack = await core.storyBlockPack(packId);
  if (pack.packId !== packId) throw new Error("剧情块集标识不匹配。");
  if (
    job &&
    (pack.source.decompositionJobId !== job.id ||
      pack.source.fingerprint !== job.source.fingerprint ||
      pack.source.sourceRevision !== job.source.sourceRevision ||
      pack.source.sourceId !== job.source.sourceId ||
      pack.source.range.start !== job.source.range.start ||
      pack.source.range.end !== job.source.range.end)
  )
    throw new Error("拆书关联的剧情块集已更换来源，请从剧情块库选择当前版本。");
  return {
    chapters: pack.chapters.map((chapter, index) => ({
      id: chapter.chapterId,
      index,
      title: chapter.title,
      charCount: chapter.charCount
    })),
    revision: pack.revision,
    blocks: [...pack.blocks]
      .sort((a, b) => a.order - b.order)
      .map((block) => {
        const sourceRef: PackRef = {
          kind: "story_block_pack",
          packId,
          packRevision: pack.revision,
          packTitle: pack.title,
          blockId: block.blockId,
          blockRevision: block.revision,
          chapterLabel: block.chapterLabel,
          scopeKind: block.scopeKind,
          ranges: block.ranges.map(rangeOf)
        };
        return {
          blockId: blockIdFor(sourceRef),
          sourceRef,
          title: block.title,
          summary: block.summary,
          charCount: block.charCount,
          estimatedTokens: block.estimatedTokens,
          meta: block.meta
        };
      })
  };
}

function matchingRanges(
  expected: PackRef["ranges"],
  actual: StoryBlock["ranges"] | PlotFusionReferenceRange[]
) {
  return (
    expected.length === actual.length &&
    actual.every((range, index) => {
      const other = expected[index]!;
      return (
        range.chapterId === other.chapterId &&
        range.startCodePoint === other.startCodePoint &&
        range.endCodePoint === other.endCodePoint &&
        range.sha256 === other.sha256
      );
    })
  );
}

export async function previewPackBlock(
  core: FusionCore,
  ref: PackRef,
  title?: string,
  summary?: string
) {
  const result = await core.storyBlockText(ref.packId, ref.blockId);
  const { block, text, contentHash } = result;
  if (
    result.packId !== ref.packId ||
    result.packRevision !== ref.packRevision ||
    block.blockId !== ref.blockId ||
    block.revision !== ref.blockRevision ||
    block.scopeKind !== ref.scopeKind ||
    !matchingRanges(ref.ranges, block.ranges) ||
    !matchingRanges(ref.ranges, result.segments)
  )
    throw new Error("剧情块集版次或原文范围已变更，请重新选材。");

  const segments = result.segments.map(
    ({ chapterId, startCodePoint, endCodePoint, sha256, text }) => {
      if (
        Array.from(text).length !== endCodePoint - startCodePoint ||
        digest(text) !== sha256
      )
        throw new Error("剧情块原文完整性校验失败。");
      return { chapterId, startCodePoint, endCodePoint, text };
    }
  );
  if (
    !text.trim() ||
    text !== segments.map((segment) => segment.text).join("\n") ||
    digest(text) !== contentHash
  )
    throw new Error("剧情块正文完整性校验失败。");

  const pack = await core.storyBlockPack(ref.packId);
  if (pack.packId !== ref.packId || pack.revision !== ref.packRevision)
    throw new Error("剧情块集版次已变更，请重新选材。");
  const source = pack.source;
  const sourceEdition =
    source.kind === "analysis_source" &&
    source.sourceId &&
    source.sourceRevision &&
    source.fingerprint
      ? ([
          "saved",
          source.sourceId,
          source.sourceRevision,
          source.fingerprint
        ] as const)
      : ([ref.kind, ref.packId, ref.packRevision] as const);

  return {
    block: {
      ...blockFor(ref, title ?? block.title, summary ?? block.summary, text),
      meta: block.meta
    },
    text,
    contentHash,
    segments,
    sourceEdition
  };
}
