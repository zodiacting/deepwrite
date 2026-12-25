import {
  createEnvelope,
  CatalogReadDocumentResultSchema,
  TeamResultReadResultSchema,
  BookPlotFusionSourceBlockPageSchema
} from "@maomaoxiezuo/contracts";
import type {
  AgentPromptCommandPayload,
  CommandResult,
  CommandEnvelope
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
import type {
  AgentRunInput,
  LongCommandExecutor,
  LibraryManagementCommandExecutor,
  MaterialCommandExecutor,
  TeamManagementCommandExecutor
} from "@maomaoxiezuo/pi-runtime-adapter";
import type { UtilityCommandHandlerContext } from "./runtime";

function abortedError(): Error {
  const error = new Error("Long workspace Core request was aborted.");
  error.name = "AbortError";
  return error;
}

/** Agent -> Core query bridge; Main authorizes each command per run. */
export function createCoreCommandExecutor(
  context: UtilityCommandHandlerContext
): (
  command:
    | Extract<
        CommandEnvelope,
        {
          type:
            | "catalog.readWritingWorkspace"
            | "catalog.readLibraryAgentLibrary"
            | "catalog.readDocument"
            | "catalog.previewLibraryStructure"
            | "rendererState.history.teamResult"
            | "storyBlockLibrary.getPack"
            | "storyBlockLibrary.readBlockText"
            | "bookPlotFusion.readRunSourceBlock";
        }
      >
    | Parameters<LongCommandExecutor>[0]
    | Parameters<MaterialCommandExecutor>[0]
    | Parameters<LibraryManagementCommandExecutor>[0]
    | Parameters<TeamManagementCommandExecutor>[0],
  signal?: AbortSignal
) => Promise<CommandResult> {
  return (command, signal) => {
    if (signal?.aborted) return Promise.reject(abortedError());
    const request = context.requestInternalCommand("core", command, {
      timeoutMs: 60_000
    });
    if (!signal) return request;
    return new Promise((resolve, reject) => {
      const onAbort = (): void => {
        signal.removeEventListener("abort", onAbort);
        reject(abortedError());
      };
      signal.addEventListener("abort", onAbort, { once: true });
      void request.then(
        (result) => {
          signal.removeEventListener("abort", onAbort);
          if (signal.aborted) reject(abortedError());
          else resolve(result);
        },
        (error: unknown) => {
          signal.removeEventListener("abort", onAbort);
          reject(error);
        }
      );
    });
  };
}

export function createAgentRunInput(
  payload: AgentPromptCommandPayload,
  runId: string,
  signal: AbortSignal,
  context?: UtilityCommandHandlerContext
): AgentRunInput {
  let adaptationPlanQuerySequence = 0;
  const fusionRun = payload.bookPlotFusionRun;
  return {
    runId,
    sessionId: payload.sessionId,
    prompt: payload.message,
    ...(payload.conversationRole
      ? { conversationRole: payload.conversationRole }
      : {}),
    ...(payload.writingHandoffHistory?.length
      ? { writingHandoffHistory: payload.writingHandoffHistory }
      : {}),
    ...(payload.conversationHistory?.length
      ? { conversationHistory: payload.conversationHistory }
      : {}),
    ...(payload.conversationHistoryMode
      ? { conversationHistoryMode: payload.conversationHistoryMode }
      : {}),
    ...(payload.conversationCheckpoint
      ? { conversationCheckpoint: payload.conversationCheckpoint }
      : {}),
    ...(payload.contextCompaction
      ? { contextCompaction: payload.contextCompaction }
      : {}),
    ...(payload.contextCompactionSettings
      ? { contextCompactionSettings: payload.contextCompactionSettings }
      : {}),
    ...(payload.compactionRuntimeConfig
      ? { compactionRuntimeConfig: payload.compactionRuntimeConfig }
      : {}),
    ...(payload.attachments?.length
      ? { attachments: payload.attachments }
      : {}),
    ...(payload.promptLocale ? { promptLocale: payload.promptLocale } : {}),
    ...(payload.writeApprovalMode
      ? { writeApprovalMode: payload.writeApprovalMode }
      : {}),
    ...(payload.proposalSettlements
      ? { proposalSettlements: payload.proposalSettlements }
      : {}),
    ...(payload.autoApproveCrossStageOperations !== undefined
      ? {
          autoApproveCrossStageOperations:
            payload.autoApproveCrossStageOperations
        }
      : {}),
    ...(payload.thinkingLevel ? { thinkingLevel: payload.thinkingLevel } : {}),
    ...(payload.temperature !== undefined
      ? { temperature: payload.temperature }
      : {}),
    ...(payload.runtimeConfig ? { runtimeConfig: payload.runtimeConfig } : {}),
    ...(payload.webSearchEnabled === true ? { webSearchEnabled: true } : {}),
    ...(payload.agentProfile ? { agentProfile: payload.agentProfile } : {}),
    ...(payload.scriptAgentProfile
      ? { scriptAgentProfile: payload.scriptAgentProfile }
      : {}),
    ...(payload.longAgentProfile
      ? { longAgentProfile: payload.longAgentProfile }
      : {}),
    ...((payload.workspaceContext?.shortWorkspace ||
      payload.workspaceContext?.scriptWorkspace) &&
    context
      ? { writingCommandExecutor: createCoreCommandExecutor(context) }
      : {}),
    ...(payload.adaptationSource
      ? { adaptationSource: payload.adaptationSource }
      : {}),
    ...(payload.adaptationSource?.storyBlockPackId && context
      ? { adaptationBlockExecutor: createCoreCommandExecutor(context) }
      : {}),
    ...(payload.workspaceContext?.longWorkspace?.rewriteSource && context
      ? { rewriteSourceBlockExecutor: createCoreCommandExecutor(context) }
      : {}),
    ...(fusionRun && context
      ? {
          bookPlotFusionRun: fusionRun,
          bookPlotFusionReadSourceBlock: async (request, querySignal) => {
            const book = fusionRun.book;
            const result = await createCoreCommandExecutor(context)(
              createEnvelope(
                "bookPlotFusion.readRunSourceBlock",
                {
                  blockId: request.blockId,
                  startCodePoint: request.startCodePoint ?? 0,
                  limitCodePoints: request.limitCodePoints ?? 12_000
                },
                {
                  id: createId("fusion_cold_read"),
                  context: {
                    sessionId: payload.sessionId,
                    runId,
                    resourceId: book.projectId
                  }
                }
              ),
              querySignal ? AbortSignal.any([signal, querySignal]) : signal
            );
            if (result.status !== "accepted")
              throw new Error(`${result.error.code}: ${result.error.message}`);
            return BookPlotFusionSourceBlockPageSchema.parse(result.payload);
          }
        }
      : {}),
    ...(payload.adaptationSource &&
    payload.workspaceContext?.scriptWorkspace &&
    context
      ? {
          readAdaptationPlan: async (
            querySignal?: AbortSignal,
            documentId = "outline"
          ) => {
            const projectId = payload.workspaceContext!.scriptWorkspace!.id;
            const result = await createCoreCommandExecutor(context)(
              createEnvelope(
                "catalog.readDocument",
                {
                  projectId,
                  target: "document" as const,
                  documentId
                },
                {
                  id: `adaptation-plan-${runId}-${++adaptationPlanQuerySequence}`,
                  context: {
                    sessionId: payload.sessionId,
                    runId,
                    resourceId: projectId
                  }
                }
              ),
              querySignal ? AbortSignal.any([signal, querySignal]) : signal
            );
            if (result.status === "rejected")
              throw new Error(result.error.message);
            return CatalogReadDocumentResultSchema.parse(result.payload);
          }
        }
      : {}),
    ...((payload.longAgentProfile || payload.adaptationSource) && context
      ? { longCommandExecutor: createCoreCommandExecutor(context) }
      : {}),
    ...(payload.workspaceContext?.materialCatalog && context
      ? { materialCommandExecutor: createCoreCommandExecutor(context) }
      : {}),
    ...(payload.subagentDefinitions
      ? { subagentDefinitions: payload.subagentDefinitions }
      : {}),
    ...(payload.subagentRuntimeConfigs
      ? { subagentRuntimeConfigs: payload.subagentRuntimeConfigs }
      : {}),
    ...(payload.parallelSubagents ? { parallelSubagents: true } : {}),
    ...(payload.teamDispatchOnly ? { teamDispatchOnly: true } : {}),
    ...(payload.teamOutputSettings
      ? { teamOutputSettings: payload.teamOutputSettings }
      : {}),
    ...(context
      ? {
          readTeamResult: async (query, querySignal) => {
            const command = createEnvelope(
              "rendererState.history.teamResult",
              query,
              {
                id: `team-result-${Date.now()}-${Math.random()}`,
                context: { sessionId: payload.sessionId, runId }
              }
            );
            const result = await createCoreCommandExecutor(context)(
              command,
              querySignal ? AbortSignal.any([signal, querySignal]) : signal
            );
            if (result.status === "rejected")
              throw new Error(result.error.message);
            return TeamResultReadResultSchema.parse(result.payload);
          }
        }
      : {}),
    ...(payload.libraryManagement && context
      ? {
          libraryManagement: payload.libraryManagement,
          libraryManagementCommandExecutor: createCoreCommandExecutor(context)
        }
      : {}),
    ...(payload.teamManagement && context
      ? {
          teamManagement: payload.teamManagement,
          teamManagementCommandExecutor: createCoreCommandExecutor(context)
        }
      : {}),
    ...(payload.libraryAgentProfile
      ? {
          libraryAgentProfile: payload.libraryAgentProfile,
          ...(context
            ? {
                libraryAgentCommandExecutor: createCoreCommandExecutor(context)
              }
            : {})
        }
      : {}),
    ...(payload.workspaceContext
      ? { workspaceContext: payload.workspaceContext }
      : {}),
    signal
  };
}
