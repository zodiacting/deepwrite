import type { CreateScriptBookInput } from "@maomaoxiezuo/contracts";
import type { LongWorkspaceService } from "./long-workspace-service";
import { readAdaptationStoryBlockPack, type AdaptationStoryBlockReader } from "./script-adaptation-story-blocks";

/** Validate the source before Core creates any destination files. */
export async function prepareScriptAdaptationCreation(
  input: CreateScriptBookInput,
  longs: Pick<LongWorkspaceService, "getWorkspaceIndex">,
  storyBlocks?: AdaptationStoryBlockReader
): Promise<CreateScriptBookInput> {
  if (!input.adaptation) return input;
  const {
    preparedAt: _preparedAt,
    preparedSourceUpdatedAt: _preparedSourceUpdatedAt,
    preparedPackRevision: _preparedPackRevision,
    ...source
  } = input.adaptation.source;
  if (source.storyBlockPackId) {
    const pack = await readAdaptationStoryBlockPack(source.storyBlockPackId, storyBlocks);
    source.title = pack.title.slice(0, 300);
    if (!source.bookId && pack.source.supplementaryLongBookId) {
      const bookId = pack.source.supplementaryLongBookId;
      const supplementary = await longs.getWorkspaceIndex({ bookId }).catch(() => undefined);
      if (supplementary?.metadata) source.bookId = bookId;
    }
    if (pack.blocks.length === 0 && !source.bookId)
      throw new Error("空剧情块集没有可改编事件，也未关联可用长篇。");
  } else {
    if (!source.bookId) throw new Error("改编来源必须绑定剧情块集或关联原长篇。");
    const result = await longs.getWorkspaceIndex({ bookId: source.bookId });
    if (!result.metadata) throw new Error("改编原书不可用，请重新打开原长篇。");
    source.title = result.metadata.title;
  }
  return { ...input, adaptation: { ...input.adaptation, source } };
}
