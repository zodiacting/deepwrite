import type { AgentTool } from "@earendil-works/pi-agent-core";
import { Type } from "@earendil-works/pi-ai";
import { defineTool, textResult } from "./long-agent-tools/shared";
import type { AgentRunInput } from "./runtime-types";

export function buildReadFusionSourceBlockTool(
  input: AgentRunInput
): AgentTool | undefined {
  if (!input.bookPlotFusionRun || !input.bookPlotFusionReadSourceBlock)
    return undefined;
  return defineTool({
    name: "read_fusion_source_block",
    label:
      input.promptLocale === "en-US" ? "Read source block" : "冷读剧情块原文",
    description:
      input.promptLocale === "en-US"
        ? "Read a source block already registered in the current fused workspace. Main verifies the active run, book membership, account authorization and source integrity. Read at most 12000 Unicode code points per call; use the returned next start offset when has_more is true."
        : "按需读取已加入当前作品融梗树的参考剧情块原文。Main 会校验当前运行、作品成员资格、账号授权和来源完整性。每次最多读取 12000 个 Unicode 码点；返回 has_more=true 时用 end_code_point 作为下一页 start_code_point。不得请求其他作品或未加入当前作品的块。",
    parameters: Type.Object(
      {
        block_id: Type.String({ minLength: 1, maxLength: 120 }),
        start_code_point: Type.Optional(Type.Integer({ minimum: 0 })),
        limit_code_points: Type.Optional(
          Type.Integer({ minimum: 1, maximum: 12_000 })
        )
      },
      { additionalProperties: false }
    ),
    execute: async (_toolCallId, params, signal) => {
      const page = await input.bookPlotFusionReadSourceBlock!(
        {
          blockId: params.block_id,
          ...(params.start_code_point !== undefined
            ? { startCodePoint: params.start_code_point }
            : {}),
          ...(params.limit_code_points !== undefined
            ? { limitCodePoints: params.limit_code_points }
            : {})
        },
        signal
      );
      return textResult(
        [
          `【${page.block.title} · ${page.block.blockId}】`,
          `梗概：${page.block.summary}`,
          `原文码点：${page.startCodePoint}–${page.endCodePoint}/${page.totalCodePoints}`,
          `content_hash=${page.contentHash}`,
          `has_more=${page.hasMore}`,
          "核验原文：",
          page.text
        ].join("\n")
      );
    }
  });
}
