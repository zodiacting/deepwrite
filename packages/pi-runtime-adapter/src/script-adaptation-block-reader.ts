import {
  createEnvelope,
  StoryBlockPackSchema,
  StoryBlockReadResultSchema
} from "@maomaoxiezuo/contracts";
import type { AgentRunInput } from "./runtime-types";

export function createAdaptationBlockReader(input: AgentRunInput) {
  let sequence = 0;
  const blockRevisions = new Map<
    string,
    { packRevision: number; blockRevision: number }
  >();
  return async (
    params: {
      mode: "blocks" | "read_block";
      id?: string;
      query?: string;
      offset?: number;
      max_characters?: number;
    },
    signal?: AbortSignal
  ) => {
    const packId = input.adaptationSource?.storyBlockPackId;
    if (!packId)
      return { message: "当前改编未绑定剧情块集，请使用 chapters/list/read。" };
    const resourceId = input.workspaceContext?.scriptWorkspace?.id;
    const execute = input.adaptationBlockExecutor;
    if (!resourceId || !execute)
      throw new Error("当前运行不能读取关联剧情块。");
    const options = {
      id: `adaptation-pack:${input.runId}:${++sequence}`,
      context: { sessionId: input.sessionId, runId: input.runId, resourceId }
    };
    const offset = params.offset ?? 0;
    if (params.mode === "blocks") {
      const result = await execute(
        createEnvelope("storyBlockLibrary.getPack", { packId }, options),
        signal
      );
      if (result.status === "rejected") throw new Error(result.error.message);
      const pack = StoryBlockPackSchema.parse(result.payload);
      if (pack.packId !== packId)
        throw new Error("读取结果与当前剧情块集不符。");
      const term = params.query?.trim().toLowerCase() ?? "";
      const blocks = pack.blocks
        .filter(({ title, summary, meta }) =>
          [
            title,
            summary,
            meta.turnSummary ?? "",
            ...meta.characters,
            ...meta.tags
          ].some((value) => value.toLowerCase().includes(term))
        )
        .sort((a, b) => a.order - b.order);
      return {
        packId,
        packRevision: pack.revision,
        title: pack.title,
        total: blocks.length,
        offset,
        blocks: blocks
          .slice(offset, offset + 30)
          .map(
            ({
              blockId,
              order,
              title,
              chapterLabel,
              scopeKind,
              charCount,
              summary,
              meta
            }) => ({
              blockId,
              order,
              title,
              chapterLabel,
              scopeKind,
              charCount,
              summary,
              meta
            })
          ),
        nextOffset: offset + 30 < blocks.length ? offset + 30 : null
      };
    }
    const blockId = params.id?.trim();
    if (!blockId) throw new Error("读取剧情块需要 blocks 返回的 blockId。");
    const result = await execute(
      createEnvelope(
        "storyBlockLibrary.readBlockText",
        { packId, blockId },
        options
      ),
      signal
    );
    if (result.status === "rejected") throw new Error(result.error.message);
    return paginateStoryBlockText(
      result.payload,
      packId,
      blockId,
      offset,
      params.max_characters,
      blockRevisions
    );
  };
}

export function paginateStoryBlockText(
  payload: unknown,
  packId: string,
  blockId: string,
  offset: number,
  maxCharacters: number | undefined,
  blockRevisions: Map<string, { packRevision: number; blockRevision: number }>
) {
  const page = StoryBlockReadResultSchema.parse(payload);
  if (page.packId !== packId || page.block.blockId !== blockId)
    throw new Error("读取结果与当前剧情块不符。");
  const knownRevision = blockRevisions.get(blockId);
  if (
    offset > 0 &&
    knownRevision &&
    (knownRevision.packRevision !== page.packRevision ||
      knownRevision.blockRevision !== page.block.revision)
  )
    throw new Error("剧情块在分页读取期间已更新，请从第一页重新读取。");
  blockRevisions.set(blockId, {
    packRevision: page.packRevision,
    blockRevision: page.block.revision
  });
  const chars = Array.from(page.text);
  if (offset > chars.length) throw new Error("读取偏移超过剧情块原文长度。");
  const end = Math.min(chars.length, offset + (maxCharacters ?? 12000));
  return {
    packId,
    packRevision: page.packRevision,
    blockRevision: page.block.revision,
    block: page.block,
    content: chars.slice(offset, end).join(""),
    offset,
    totalCharacters: chars.length,
    nextOffset: end < chars.length ? end : null
  };
}
