import {
  BookPlotFusionGetStateInputSchema,
  BookPlotFusionListLegacySessionsResultSchema,
  BookPlotFusionMigratedBookResultSchema,
  BookPlotFusionReadSourceBlockInputSchema,
  BookPlotFusionSourceBlockPageSchema,
  BookPlotFusionStateSchema,
  BookPlotFusionLinkTargetsInputSchema,
  BookPlotFusionMigrateLegacySessionInputSchema,
  BookPlotFusionUpdateStateInputSchema,
  createEnvelope,
  type BookPlotFusionApi,
  type BookPlotFusionGetStateInput,
  type BookPlotFusionLinkTargetsInput,
  type BookPlotFusionMigrateLegacySessionInput,
  type BookPlotFusionReadSourceBlockInput,
  type BookPlotFusionUpdateStateInput
} from "@maomaoxiezuo/contracts";
import { browserId, invokeCommand } from "./invoke";
import { plotFusion } from "./plot-fusion-api";

async function getState(input: BookPlotFusionGetStateInput) {
  const parsed = BookPlotFusionGetStateInputSchema.parse(input);
  const id = browserId("cmd_book_plot_fusion_get_state");
  return BookPlotFusionStateSchema.parse(
    await invokeCommand<unknown>(
      createEnvelope("bookPlotFusion.getState", parsed, {
        id,
        correlationId: id,
        context: { resourceId: parsed.book.projectId }
      })
    )
  );
}

async function updateState(input: BookPlotFusionUpdateStateInput) {
  const parsed = BookPlotFusionUpdateStateInputSchema.parse(input);
  const id = browserId("cmd_book_plot_fusion_update_state");
  return BookPlotFusionStateSchema.parse(
    await invokeCommand<unknown>(
      createEnvelope("bookPlotFusion.updateState", parsed, {
        id,
        correlationId: id,
        context: { resourceId: parsed.book.projectId }
      })
    )
  );
}

async function linkTargets(input: BookPlotFusionLinkTargetsInput) {
  const parsed = BookPlotFusionLinkTargetsInputSchema.parse(input);
  const id = browserId("cmd_book_plot_fusion_link_targets");
  return BookPlotFusionStateSchema.parse(
    await invokeCommand<unknown>(
      createEnvelope("bookPlotFusion.linkTargets", parsed, {
        id,
        correlationId: id,
        context: { resourceId: parsed.book.projectId }
      })
    )
  );
}

async function migrateLegacySession(
  input: BookPlotFusionMigrateLegacySessionInput
) {
  const parsed = BookPlotFusionMigrateLegacySessionInputSchema.parse(input);
  const id = browserId("cmd_book_plot_fusion_migrate_legacy_session");
  return BookPlotFusionMigratedBookResultSchema.parse(
    await invokeCommand<unknown>(
      createEnvelope("bookPlotFusion.migrateLegacySession", parsed, {
        id,
        correlationId: id
      })
    )
  );
}

async function listLegacySessions() {
  const id = browserId("cmd_book_plot_fusion_list_legacy_sessions");
  return BookPlotFusionListLegacySessionsResultSchema.parse(
    await invokeCommand<unknown>(
      createEnvelope(
        "bookPlotFusion.listLegacySessions",
        {},
        {
          id,
          correlationId: id
        }
      )
    )
  );
}

async function readSourceBlock(input: BookPlotFusionReadSourceBlockInput) {
  const parsed = BookPlotFusionReadSourceBlockInputSchema.parse(input);
  const state = await getState({ book: parsed.book });
  const block = state.blocks[parsed.blockId];
  if (!block) throw new Error("此剧情块尚未加入当前作品。");

  const preview = await plotFusion.previewBlock({
    sourceRef: block.sourceRef,
    title: block.title,
    summary: block.summary
  });
  const codePoints = Array.from(preview.text);
  if (parsed.startCodePoint > codePoints.length)
    throw new Error("原文读取起点超出剧情块范围。");
  const endCodePoint = Math.min(
    codePoints.length,
    parsed.startCodePoint + parsed.limitCodePoints
  );
  return BookPlotFusionSourceBlockPageSchema.parse({
    block: {
      blockId: block.blockId,
      title: block.title,
      summary: block.summary,
      charCount: block.charCount,
      estimatedTokens: block.estimatedTokens
    },
    text: codePoints.slice(parsed.startCodePoint, endCodePoint).join(""),
    contentHash: preview.contentHash,
    startCodePoint: parsed.startCodePoint,
    endCodePoint,
    totalCodePoints: codePoints.length,
    hasMore: endCodePoint < codePoints.length
  });
}

export const bookPlotFusion: BookPlotFusionApi = {
  getState,
  updateState,
  linkTargets,
  migrateLegacySession,
  listLegacySessions,
  readSourceBlock,
  listSources: (...args) => plotFusion.listSources(...args),
  refreshReferenceCatalog: (...args) =>
    plotFusion.refreshReferenceCatalog(...args),
  prefetchReferenceBlocks: (...args) =>
    plotFusion.prefetchReferenceBlocks(...args),
  listChapters: (...args) => plotFusion.listChapters(...args),
  listDecompositionBlocks: (...args) =>
    plotFusion.listDecompositionBlocks(...args),
  previewBlock: (...args) => plotFusion.previewBlock(...args),
  getSlices: (...args) => plotFusion.getSlices(...args),
  saveSlices: (...args) => plotFusion.saveSlices(...args)
};
