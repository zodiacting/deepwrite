import { createHash } from "node:crypto";
import {
  BookPlotFusionSourceBlockPageSchema,
  BookPlotFusionStateSchema,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult,
  type PlotFusionBlock
} from "@maomaoxiezuo/contracts";
import type { UtilityInternalCommandAuthorizationContext } from "../supervisor";
import type { MainInternalCommandActiveRun } from "../internal-command-authorizer";
import type { PlotFusionSourcePreview } from "../../extras/agents/plot-fusion/source-reader";

type ReadCommand = Extract<
  CommandEnvelope,
  { type: "bookPlotFusion.readRunSourceBlock" }
>;
type PreviewBlock = (
  block: PlotFusionBlock
) => Promise<PlotFusionSourcePreview>;
type CoreRequest = (command: CommandEnvelope) => Promise<CommandResult>;

function reject(
  command: ReadCommand,
  code: string,
  message: string
): CommandResult {
  return {
    status: "rejected",
    requestId: command.id,
    error: { code, message }
  };
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export async function handleBookPlotFusionRunSourceRead(
  context: UtilityInternalCommandAuthorizationContext,
  activeRuns: ReadonlyMap<string, MainInternalCommandActiveRun>,
  coreRequest: CoreRequest,
  previewBlock: PreviewBlock
): Promise<CommandResult | undefined> {
  const raw = context.message.command;
  if (raw.type !== "bookPlotFusion.readRunSourceBlock") return undefined;
  const command: ReadCommand = raw;
  const runId = command.context.runId;
  const run = runId ? activeRuns.get(runId) : undefined;
  const book = run?.bookPlotFusionBook;
  if (!run?.accepted || !book || run.sessionId !== command.context.sessionId) {
    return reject(
      command,
      "book_plot_fusion.run_not_authorized",
      "冷读只能在 Main 接受的当前作品融梗运行中执行。"
    );
  }
  const stateResult = await coreRequest(
    createEnvelope(
      "bookPlotFusion.getState",
      { book },
      {
        id: `${command.id}-state`,
        context: { sessionId: run.sessionId, runId, resourceId: book.projectId }
      }
    )
  );
  if (stateResult.status !== "accepted")
    return reject(command, stateResult.error.code, stateResult.error.message);
  const state = BookPlotFusionStateSchema.parse(stateResult.payload);
  const block = state.blocks[command.payload.blockId];
  if (!block) {
    return reject(
      command,
      "book_plot_fusion.block_not_in_book",
      "此剧情块尚未加入当前作品。"
    );
  }
  const preview = await previewBlock(block);
  if (sha256(preview.text) !== preview.contentHash) {
    return reject(
      command,
      "book_plot_fusion.source_hash_mismatch",
      "来源原文哈希核验失败，已拒绝冷读。"
    );
  }
  const codePoints = Array.from(preview.text);
  if (command.payload.startCodePoint > codePoints.length) {
    return reject(
      command,
      "book_plot_fusion.range_out_of_bounds",
      "原文读取起点超出剧情块范围。"
    );
  }
  const endCodePoint = Math.min(
    codePoints.length,
    command.payload.startCodePoint + command.payload.limitCodePoints
  );
  const page = BookPlotFusionSourceBlockPageSchema.parse({
    block: {
      blockId: block.blockId,
      title: block.title,
      summary: block.summary,
      charCount: block.charCount,
      estimatedTokens: block.estimatedTokens
    },
    text: codePoints
      .slice(command.payload.startCodePoint, endCodePoint)
      .join(""),
    contentHash: preview.contentHash,
    startCodePoint: command.payload.startCodePoint,
    endCodePoint,
    totalCodePoints: codePoints.length,
    hasMore: endCodePoint < codePoints.length
  });
  return {
    status: "accepted",
    requestId: command.id,
    payload: page
  };
}
