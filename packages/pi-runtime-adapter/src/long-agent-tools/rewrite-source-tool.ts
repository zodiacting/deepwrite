import { StringEnum, Type } from "@earendil-works/pi-ai";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { createEnvelope, StoryBlockPackSchema } from "@maomaoxiezuo/contracts";
import type {
  LongWorkspaceRuntimeContext,
  CommandEnvelope,
  CommandResult
} from "@maomaoxiezuo/contracts";
import { paginateStoryBlockText } from "../script-adaptation-block-reader";
import { defineTool, textResult } from "./shared";

export function buildRewriteSourceTool(input: {
  workspace: LongWorkspaceRuntimeContext;
  sessionId: string;
  runId: string;
  executor?: (
    command: Extract<
      CommandEnvelope,
      { type: "storyBlockLibrary.getPack" | "storyBlockLibrary.readBlockText" }
    >,
    signal?: AbortSignal
  ) => Promise<CommandResult>;
}): AgentTool | null {
  const source = input.workspace.rewriteSource;
  const execute = input.executor;
  if (!source || !execute) return null;
  const { packId } = source;
  const context = {
    sessionId: input.sessionId,
    runId: input.runId,
    resourceId: input.workspace.bookId
  };
  const parameters = Type.Object(
    {
      mode: StringEnum(["blocks", "read_block"]),
      query: Type.Optional(Type.String({ maxLength: 256 })),
      status: Type.Optional(StringEnum(["pending", "used", "skipped"])),
      id: Type.Optional(Type.String({ maxLength: 256 })),
      offset: Type.Optional(Type.Integer({ minimum: 0 })),
      max_characters: Type.Optional(
        Type.Integer({ minimum: 1, maximum: 12000 })
      )
    },
    { additionalProperties: false }
  );
  const revisions = new Map<
    string,
    { packRevision: number; blockRevision: number }
  >();
  let sequence = 0;
  return defineTool({
    name: "read_rewrite_source",
    label: "读取参考剧情块",
    description: `只读挂载的参考剧情块集《${source.packTitle}》。blocks 支持状态和关键词筛选，每页30块，read_block 按 Unicode 字符分页读取原文。`,
    parameters,
    execute: async (_id, params, signal) => {
      const options = {
        id: `rewrite-pack:${input.runId}:${++sequence}`,
        context
      };
      const offset = params.offset ?? 0;
      if (params.mode === "read_block") {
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
        return textResult(
          JSON.stringify(
            paginateStoryBlockText(
              result.payload,
              packId,
              blockId,
              offset,
              params.max_characters,
              revisions
            )
          )
        );
      }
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
            meta,
            status: source.blockStatuses[blockId] ?? "pending",
            note: source.blockNotes[blockId] ?? ""
          })
        )
        .filter(
          ({ blockId, title, summary, chapterLabel, status, note, meta }) =>
            (!params.status || status === params.status) &&
            [
              blockId,
              title,
              summary,
              chapterLabel,
              note,
              meta.turnSummary ?? "",
              ...meta.characters,
              ...meta.tags
            ].some((value) => value.toLowerCase().includes(term))
        )
        .sort((a, b) => a.order - b.order);
      const next = offset + 30;
      return textResult(
        JSON.stringify({
          packId,
          packRevision: pack.revision,
          total: blocks.length,
          offset,
          blocks: blocks.slice(offset, next),
          nextOffset: next < blocks.length ? next : null
        })
      );
    }
  });
}
