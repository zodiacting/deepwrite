import {
  type LongBookAnalysisSource,
  type PlotFusionRequest,
  type PlotFusionResponse,
  type PlotFusionSourceRef,
  type PlotFusionSliceTaskInput,
  type PlotFusionReferenceSourceRef,
  type PlotFusionPrefetchStatus,
  PlotFusionSliceResolvedInputSchema,
  PlotFusionReferenceCatalogLoadSchema,
  estimateTextTokens
} from "@maomaoxiezuo/contracts";
import { blockFor, digest } from "./block-identity";
import { FusionCore, type SourceContext } from "./source-core";
import { listPackBlocks, previewPackBlock } from "./story-block-pack";
import { decompositionBlocks } from "./decomposition";
import type { PlotFusionReferenceLibrary } from "./reference-library";

type Preview = PlotFusionRequest<"previewBlock">;
export type PlotFusionSourcePreview = PlotFusionResponse<"previewBlock"> & {
  sourceEdition?: readonly unknown[];
};

function referenceChapterLabel(orders: number[]) {
  const unique = [...new Set(orders)].sort((a, b) => a - b);
  const count = unique.length;
  const first = unique[0]!;
  const last = unique.at(-1)!;
  if (count === 1) return `第${first}章 · 共1章`;
  if (
    unique.every(
      (order, index) => index === 0 || order === unique[index - 1]! + 1
    )
  )
    return `第${first}–${last}章 · 共${count}章`;
  if (count <= 5) return `第${unique.join("、")}章 · 跨${count}章`;
  return `第${unique.slice(0, 4).join("、")}…${last}章 · 跨${count}章`;
}
// One instance per command/run. Reuse the same validated revision across multiple blocks.
function chapterSegment(chapterId: string, text: string) {
  return {
    chapterId,
    text,
    startCodePoint: 0,
    endCodePoint: Array.from(text).length
  };
}
export class PlotFusionSourceReader {
  private core: FusionCore;
  private snapshots = new Map<string, Promise<LongBookAnalysisSource>>();
  constructor(
    context: SourceContext,
    private readonly referenceLibrary?: PlotFusionReferenceLibrary
  ) {
    this.core = new FusionCore(context);
  }
  async listSources(excludeLongBookId?: string) {
    let reference: Awaited<
      ReturnType<PlotFusionReferenceLibrary["listSources"]>
    > = [];
    try {
      reference = (await this.referenceLibrary?.listSources()) ?? [];
    } catch {
      // An unavailable private cloud catalog must not hide local sources.
    }
    return [
      ...(await this.core.sources(excludeLongBookId)),
      ...reference,
      ...(await this.core.storyBlockPacks()).map((pack) => ({
        kind: "story_block_pack" as const,
        id: pack.packId,
        title: pack.title,
        chapterCount: pack.chapterCount
      }))
    ];
  }
  refreshReferenceCatalog(force = false) {
    return (
      this.referenceLibrary?.refreshCatalog(force) ??
      Promise.resolve(
        PlotFusionReferenceCatalogLoadSchema.parse({
          ready: false,
          message: "官方参考书库暂不可用。"
        })
      )
    );
  }
  async prefetchReferenceBlocks(
    blocks: readonly PlotFusionReferenceSourceRef[]
  ): Promise<PlotFusionPrefetchStatus> {
    if (!this.referenceLibrary)
      return { readyChapters: 0, totalChapters: 0, missingChapters: [] };
    return this.referenceLibrary.prefetch(blocks);
  }
  private source(id: string, revision?: number) {
    const key = `${id}:${revision}`;
    let read = this.snapshots.get(key);
    if (!read) {
      read = this.core.load(id, revision);
      this.snapshots.set(key, read);
    }
    return read;
  }
  async listChapters(
    ref: PlotFusionRequest<"listChapters">
  ): Promise<PlotFusionResponse<"listChapters">> {
    if (ref.kind === "story_block_pack")
      return listPackBlocks(this.core, ref.packId);
    if (ref.kind === "reference") {
      if (!this.referenceLibrary) throw new Error("官方参考书库暂不可用。");
      const index = await this.referenceLibrary.getBookIndex(
        ref.catalogBookId,
        ref.editionId
      );
      const seenChapterOrders = new Set<number>();
      for (const chapter of index.chapters) {
        if (!Number.isInteger(chapter.order) || chapter.order < 1)
          throw new Error("参考书章节序号必须是正整数。");
        if (seenChapterOrders.has(chapter.order))
          throw new Error("参考书章节序号不能重复。");
        seenChapterOrders.add(chapter.order);
      }
      const orderedChapters = [...index.chapters].sort(
        (a, b) => a.order - b.order
      );
      const chapterOrder = new Map(
        orderedChapters.map((chapter) => [chapter.chapterId, chapter.order])
      );
      const orderFor = (
        range: (typeof index.cards)[number]["ranges"][number]
      ) => chapterOrder.get(range.chapterId) ?? Number.MAX_SAFE_INTEGER;
      const firstKey = (card: (typeof index.cards)[number]) =>
        [...card.ranges]
          .map((range) => ({
            order: orderFor(range),
            start: range.startCodePoint
          }))
          .sort((a, b) => a.order - b.order || a.start - b.start)[0]!;
      const lastOrder = (card: (typeof index.cards)[number]) =>
        Math.max(...card.ranges.map(orderFor));
      const blocks = [...index.cards]
        .sort((a, b) => {
          const left = firstKey(a);
          const right = firstKey(b);
          return (
            left.order - right.order ||
            left.start - right.start ||
            lastOrder(a) - lastOrder(b)
          );
        })
        .map((card) => {
          const ranges = [...card.ranges].sort(
            (a, b) =>
              orderFor(a) - orderFor(b) || a.startCodePoint - b.startCodePoint
          );
          const orders = ranges.map((range) => {
            const order = orderFor(range);
            return orderedChapters[0]?.title === "正文前内容" && order > 1
              ? order - 1
              : order;
          });
          const chapterLabel = /(?:共|跨)\d+章/u.test(card.chapterLabel)
            ? card.chapterLabel
            : referenceChapterLabel(orders);
          const sourceRef: PlotFusionReferenceSourceRef = {
            kind: "reference",
            catalogBookId: index.catalogBookId,
            editionId: index.editionId,
            bookTitle: index.title,
            chapterLabel,
            ranges,
            cardId: card.blockId,
            blockRevision: card.blockRevision
          };
          return {
            blockId: blockFor(sourceRef, card.title, card.summary, "").blockId,
            sourceRef,
            title: card.title,
            summary: card.summary,
            charCount: card.charCount,
            estimatedTokens:
              estimateTextTokens(card.summary) + Math.ceil(card.charCount / 3)
          };
        });
      return {
        catalogBookId: index.catalogBookId,
        editionId: index.editionId,
        chapters: orderedChapters.map((chapter, position) => ({
          id: chapter.chapterId,
          index: position,
          title: chapter.title,
          charCount: chapter.charCount,
          codePointLength: chapter.codePointLength,
          textSha256: chapter.textSha256
        })),
        blocks
      };
    }
    if (ref.kind === "shelf")
      throw new Error(
        "旧版本地精选书架已停止提供；历史会话可继续查看已保存的短引。"
      );
    if (ref.kind === "long") {
      const { bookUpdatedAt, chapters } = await this.core.long(ref.bookId);
      return {
        bookUpdatedAt,
        chapters: chapters.map(({ id, title }, index) => ({
          id,
          title,
          index,
          charCount: 0
        }))
      };
    }
    const source = await this.source(ref.sourceId, ref.revision);
    return {
      revision: source.revision,
      fingerprint: source.fingerprint,
      chapters: source.chapters.map(({ id, title, charCount }, index) => ({
        id,
        title,
        index,
        charCount
      }))
    };
  }
  async listDecompositionBlocks(jobId: string) {
    const job = await this.core.job(jobId);
    if (!job.storyBlockPackId) return decompositionBlocks(this.core, job);
    // Use the same stitched ranges, revisions and block IDs as the library.
    const catalog = await listPackBlocks(this.core, job.storyBlockPackId, job);
    return catalog.blocks ?? [];
  }
  async sliceInput(input: PlotFusionSliceTaskInput) {
    const {
      sourceId,
      revision,
      startChapterIndex: start,
      endChapterIndex: end
    } = input;
    const source = await this.source(sourceId, revision);
    if (!source.chapters[end]) throw new Error("所选切片范围超出原书。");
    const chapters = source.chapters
      .slice(start, end + 1)
      .map(({ title, text, charCount }, i) => ({
        index: i + start,
        title,
        charCount,
        sample:
          text.length <= 1400
            ? text
            : `${text.slice(0, 700)}…${text.slice(-700)}`
      }));
    return PlotFusionSliceResolvedInputSchema.parse({
      ...input,
      jobId: input.jobId ?? sourceId,
      chapters
    });
  }
  private async saved(
    ref: Extract<PlotFusionSourceRef, { kind: "saved" | "decomposition" }>
  ) {
    if (ref.kind === "saved") {
      const source = await this.source(ref.sourceId, ref.revision);
      const start = ref.startChapterIndex,
        end = ref.endChapterIndex;
      if (
        source.fingerprint !== ref.fingerprint ||
        ref.chapterIds.some((id, i) => source.chapters[start + i]?.id !== id)
      )
        throw new Error("来源指纹或章节顺序不匹配。");
      return { source, start, end, min: 0, max: source.chapters.length - 1 };
    }
    const job = await this.core.job(ref.jobId);
    const point = (await decompositionBlocks(this.core, job, ref.unitId)).find(
      ({ sourceRef: r }) =>
        r.kind === "decomposition" &&
        (!ref.pointId || r.pointId === ref.pointId) &&
        r.startOrder === ref.startOrder &&
        r.endOrder === ref.endOrder
    );
    if (!point || (ref.sourceId && ref.sourceId !== job.source.sourceId))
      throw new Error("拆书情节点和来源不匹配。");
    const source = await this.source(
      job.source.sourceId,
      job.source.sourceRevision
    );
    if (
      source.fingerprint !== job.source.fingerprint ||
      !source.chapters[ref.endOrder - 1]
    )
      throw new Error("拆书原文与任务版次不一致。");
    return {
      source,
      start: ref.startOrder - 1,
      end: ref.endOrder - 1,
      min: job.source.range.start - 1,
      max: job.source.range.end - 1,
      job,
      point
    };
  }
  private async long(ref: Extract<PlotFusionSourceRef, { kind: "long" }>) {
    const { bookUpdatedAt, chapters } = await this.core.long(ref.bookId);
    const start = chapters.findIndex((c) => c.id === ref.chapterCardIds[0]);
    if (
      bookUpdatedAt !== ref.bookUpdatedAt ||
      start < 0 ||
      ref.chapterCardIds.some(
        (id, i) =>
          id !== chapters[start + i]?.id ||
          chapters[start + i]?.position !== chapters[start]!.position + i
      )
    )
      throw new Error("长篇版次或章节顺序已变化。");
    return { chapters, start, end: start + ref.chapterCardIds.length - 1 };
  }
  async previewBlock({
    sourceRef: ref,
    title,
    summary
  }: Preview): Promise<PlotFusionSourcePreview> {
    if (ref.kind === "story_block_pack")
      return previewPackBlock(this.core, ref, title, summary);
    let sourceEdition: readonly unknown[] | undefined;
    let text: string;
    let segments:
      | Array<{
          chapterId: string;
          startCodePoint: number;
          endCodePoint: number;
          text: string;
        }>
      | undefined;
    if (ref.kind === "reference") {
      if (!this.referenceLibrary) throw new Error("官方参考书库暂不可用。");
      const result = await this.referenceLibrary.readBlock(ref);
      text = result.text;
      title ??= ref.bookTitle;
      segments = result.segments;
    } else if (ref.kind === "paste") {
      text = ref.text;
      title ??= ref.title;
    } else if (ref.kind === "shelf") {
      // Legacy sessions stored the selected excerpt in sourceRef. Keep those
      // sessions readable without bundling or enumerating the old local shelf.
      title ??= ref.title;
      text = ref.passages.join("\n");
    } else if (ref.kind === "long") {
      const { chapters, start, end } = await this.long(ref);
      segments = [];
      for (const c of chapters.slice(start, end + 1)) {
        const body = await this.core.body(ref.bookId, c.body);
        segments.push(chapterSegment(c.id, body));
      }
      text = segments.map((c) => c.text).join("\n\n");
    } else {
      const selected = await this.saved(ref);
      if ("point" in selected) {
        title ??= selected.point.title;
        summary ??= selected.point.summary;
      }
      const chapters = selected.source.chapters.slice(
        selected.start,
        selected.end + 1
      );
      sourceEdition = [
        "saved",
        selected.source.id,
        selected.source.revision,
        selected.source.fingerprint
      ];
      segments = chapters.map((c) => chapterSegment(c.id, c.text));
      text = chapters.map((c) => c.text).join("\n\n");
    }
    if (!text.trim()) throw new Error("剧情块缺少可读原文。");
    return {
      block: blockFor(ref, title ?? ref.chapterLabel, summary ?? "", text),
      text,
      contentHash: digest(text),
      ...(sourceEdition ? { sourceEdition } : {}),
      ...(segments ? { segments } : {})
    };
  }
}
