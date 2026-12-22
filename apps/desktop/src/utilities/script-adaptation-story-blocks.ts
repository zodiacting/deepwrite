import type { StoryBlockPack } from "@maomaoxiezuo/contracts";
import type { StoryBlockLibraryService } from "./story-block-library/service";

export type AdaptationStoryBlockReader = Pick<
  StoryBlockLibraryService,
  "getPack"
>;

export async function readAdaptationStoryBlockPack(
  packId: string,
  reader?: AdaptationStoryBlockReader
): Promise<StoryBlockPack> {
  if (!reader) throw new Error("请打开剧情块集所在的工作目录后再承接。");
  return reader.getPack(packId);
}

const scopes: Record<StoryBlockPack["blocks"][number]["scopeKind"], string> = {
  cross_chapter_full: "跨章全文",
  single_chapter_full: "整章",
  single_chapter_segment: "单章片段",
  excerpt: "摘句"
};

export function adaptationStoryBlockOverview(pack: StoryBlockPack): string {
  const cell = (value: string | number | undefined) =>
    String(value ?? "—")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll("|", "&#124;")
      .replace(/\r?\n/gu, " ");
  return [
    "## 剧情块事件总览",
    `《${pack.title}》 · ${pack.packId} · 修订 ${pack.revision} · ${pack.blocks.length} 个事件`,
    [
      "| 编号 | 标题 | 章段 | 范围 | 事件摘要 | 起承转合 | 人物 | 核心冲突 | 钩子 / 爽点 | 标签 |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...[...pack.blocks]
        .sort((a, b) => a.order - b.order)
        .map(
          (block) =>
            "| " +
            [
              block.order,
              block.title,
              block.chapterLabel,
              scopes[block.scopeKind],
              block.summary,
              block.meta.turnSummary,
              block.meta.characters.join("、"),
              block.meta.conflict,
              block.meta.hookOrPayoff,
              block.meta.tags.join("、")
            ]
              .map(cell)
              .join(" | ") +
            " |"
        )
    ].join("\n")
  ].join("\n\n");
}
