import {
  PlotFusionResponses,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import { acquireConversationOperation } from "../../../main/ipc/conversation-operation-guard";
import type { ExtrasAgentCommandContext } from "../index";
import type { PlotFusionSessionStore } from "./session-store";
import { PlotFusionSourceReader } from "./source-reader";
import type { PlotFusionReferenceLibrary } from "./reference-library";

export async function handlePlotFusionCommands(
  context: ExtrasAgentCommandContext,
  store: PlotFusionSessionStore,
  command: CommandEnvelope,
  referenceLibrary?: PlotFusionReferenceLibrary
): Promise<CommandResult | undefined> {
  if (!command.type.startsWith("plotFusion.")) return;
  const reader = new PlotFusionSourceReader(context, referenceLibrary);
  let release: (() => void) | undefined;
  try {
    if (
      command.type === "plotFusion.deleteSession" ||
      command.type === "plotFusion.rebuildContext"
    ) {
      release = acquireConversationOperation(
        context.activeRuns,
        command.payload.sessionId,
        "management"
      );
      if (!release) throw new Error("请先等待本轮完成或停止生成。");
    }
    let payload: unknown;
    switch (command.type) {
      case "plotFusion.listSessions":
        payload = await store.listSessions();
        break;
      case "plotFusion.getSession":
        payload = await store.getSession(command.payload.sessionId);
        break;
      case "plotFusion.createSession":
        payload = await store.createSession(command.payload);
        break;
      case "plotFusion.updateSession":
        payload = await store.updateSession(
          command.payload.sessionId,
          command.payload.patch
        );
        break;
      case "plotFusion.deleteSession":
        payload = await store.deleteSession(command.payload.sessionId);
        break;
      case "plotFusion.rebuildContext":
        payload = await store.rebuildContext(
          command.payload.sessionId,
          command.payload.draftSummary
        );
        break;
      case "plotFusion.listSources":
        payload = await reader.listSources(command.payload.excludeLongBookId);
        break;
      case "plotFusion.refreshReferenceCatalog":
        payload = await reader.refreshReferenceCatalog(command.payload.force);
        break;
      case "plotFusion.prefetchReferenceBlocks":
        payload = await reader.prefetchReferenceBlocks(command.payload.blocks);
        break;
      case "plotFusion.listChapters":
        payload = await reader.listChapters(command.payload);
        break;
      case "plotFusion.listDecompositionBlocks":
        payload = await reader.listDecompositionBlocks(command.payload.jobId);
        break;
      case "plotFusion.previewBlock":
        payload = await reader.previewBlock(command.payload);
        break;
      case "plotFusion.getSlices":
        payload = await store.getSlices(
          command.payload.sourceId,
          command.payload.revision,
          command.payload.startChapterIndex,
          command.payload.endChapterIndex
        );
        break;
      case "plotFusion.saveSlices":
        payload = await store.saveSlices(command.payload);
        break;
      default:
        return;
    }
    const method = command.type.slice(
      "plotFusion.".length
    ) as keyof typeof PlotFusionResponses;
    return {
      requestId: command.id,
      status: "accepted",
      payload: PlotFusionResponses[method].parse(payload)
    };
  } catch (error) {
    return {
      status: "rejected",
      requestId: command.id,
      error: {
        code: "plot_fusion.command_failed",
        message: error instanceof Error ? error.message : "融梗操作失败。"
      }
    };
  } finally {
    release?.();
  }
}
