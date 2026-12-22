import type {
  LongPreloadApi,
  StoryBlockPackSummary
} from "@maomaoxiezuo/contracts/renderer";

export async function mountRewriteStoryBlockPack(
  api: Pick<LongPreloadApi, "create" | "bindRewriteSource" | "delete">,
  pack: Pick<StoryBlockPackSummary, "packId" | "title">,
  input: { mode: "new" | "existing"; title?: string; bookId?: string }
) {
  let createdBookId: string | undefined;
  if (input.mode === "new") {
    const created = await api.create({
      title: input.title ?? pack.title,
      genre: "其他"
    });
    if (!created) return null;
    createdBookId = created.book.id;
  }
  const bookId = createdBookId ?? input.bookId;
  if (!bookId) throw new Error("请选择要挂载剧情块集的长篇。");
  try {
    return await api.bindRewriteSource({ bookId, packId: pack.packId });
  } catch (error) {
    if (createdBookId) {
      try {
        const result = await api.delete({ bookId: createdBookId });
        if (!result.removed) throw new Error("删除未确认。");
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          "挂载失败，无法确认新建长篇已清理，请查看作品目录。",
          { cause: error }
        );
      }
    }
    throw error;
  }
}
