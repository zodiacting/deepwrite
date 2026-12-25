import { withPrivateStyleAnchor } from "../services/initialStyleAnchor";
import { prepareScriptAdaptationSource } from "../script-adaptation-run-context";
import { acquireConversationOperation } from "./conversation-operation-guard";
import { createId } from "@maomaoxiezuo/shared";
import { prepareLibraryManagementRunContext } from "../library-management-run-context";
import { prepareMaterialRunContext } from "../material-run-context";
import { prepareMaomaoCloudSkillContext } from "../maomao-cloud-skill-context";
import {
  CommandEnvelopeSchema,
  SessionPromptAcceptedPayloadSchema,
  SessionPromptCommandPayloadSchema,
  createEnvelope,
  conversationPromptBudgetError,
  isCloudWebSearchAvailable,
  type AgentTeamCatalogSnapshot,
  type CommandEnvelope,
  type CommandResult,
  LongWorkspaceIndexResultSchema
} from "@maomaoxiezuo/contracts";
import {
  resolveContextCompactionRun,
  withCompactionUsageConfig
} from "../context-compaction-run";
import { resolveModelRunSettings } from "../model-run-settings";
import { createUsageRunContext } from "../usage-observation";
import { usageModuleForPrompt } from "../usage-module";
import { nativeLocale } from "../native-i18n";
import { safeErrorDetails } from "./errors";
import type { IpcCommandContext } from "./command-types";
import { handleSessionRunControlCommands } from "./session-run-control-commands";
import {
  commitBookPlotFusionPromptPlan,
  prepareBookPlotFusionPrompt
} from "../book-plot-fusion/session-prefix";

export async function handleSessionCommands(
  ctx: Pick<
    IpcCommandContext,
    | "activeRuns"
    | "supervisor"
    | "pendingUsageContexts"
    | "terminalRuns"
    | "requireModelConfigStore"
    | "requireWorkspaceAgentConfigStore"
    | "requireLongAgentConfigStore"
    | "requireAgentTeamConfigStore"
    | "requireLibraryAgentConfigStore"
    | "requireGeneralSettingsStore"
    | "requireWorkspaceDirectoryStore"
    | "previewBookPlotFusionBlock"
  >,
  command: CommandEnvelope
): Promise<CommandResult | undefined> {
  const runControl = await handleSessionRunControlCommands(ctx, command);
  if (runControl) return runControl;

  if (command.type === "session.prompt") {
    const ownerId = createId("prompt");
    const release = acquireConversationOperation(
      ctx.activeRuns,
      command.payload.sessionId,
      "prompt",
      ownerId
    );
    if (!release)
      return {
        status: "rejected",
        requestId: command.id,
        error: {
          code: "agent.session_busy",
          message: "此对话仍在运行或管理历史，请稍后重试。"
        }
      };
    let keepOwnership = false;
    try {
      const shortWorkspace = command.payload.workspaceContext?.shortWorkspace;
      const scriptWorkspace = command.payload.workspaceContext?.scriptWorkspace;
      const longWorkspace = command.payload.workspaceContext?.longWorkspace;
      const libraryWorkspace =
        command.payload.workspaceContext?.libraryWorkspace;
      const creativeWorkspace = shortWorkspace ?? scriptWorkspace;
      const creativeWorkspaceType = scriptWorkspace ? "script" : "short";
      const [
        runtimeConfig,
        agentProfile,
        longAgentProfile,
        rawLibraryAgentProfile
      ] = await Promise.all([
        ctx.requireModelConfigStore().resolve(command.payload.modelId),
        creativeWorkspace
          ? ctx
              .requireWorkspaceAgentConfigStore()
              .resolveForWorkspace(creativeWorkspace, creativeWorkspaceType)
          : undefined,
        longWorkspace
          ? ctx
              .requireLongAgentConfigStore()
              .resolve(longWorkspace.activeAgentId)
          : undefined,
        libraryWorkspace
          ? ctx
              .requireLibraryAgentConfigStore()
              .resolve(libraryWorkspace.domain)
          : undefined
      ]);
      if (
        command.payload.webSearchEnabled === true &&
        (!runtimeConfig || !isCloudWebSearchAvailable(runtimeConfig))
      ) {
        throw new Error(
          "当前模型不支持联网搜索；请使用毛毛云端模型，或符合条件的 DeepSeek 模型。"
        );
      }
      const teamStore = ctx.requireAgentTeamConfigStore?.();
      const withSharedTeamList = <T>(work: () => Promise<T>): Promise<T> =>
        teamStore && typeof teamStore.runWithSharedListCache === "function"
          ? teamStore.runWithSharedListCache(work)
          : work();
      let memoizedTeamSnapshot:
        Promise<AgentTeamCatalogSnapshot | undefined> | undefined;
      const getTeamSnapshot = () => {
        if (!teamStore || typeof teamStore.list !== "function")
          return Promise.resolve(undefined);
        memoizedTeamSnapshot ??= teamStore.list();
        return memoizedTeamSnapshot;
      };
      return await withSharedTeamList(async () => {
        let libraryAgentProfile = rawLibraryAgentProfile;
        if (libraryAgentProfile && ctx.requireAgentTeamConfigStore().cloudOnly)
          libraryAgentProfile = {
            ...libraryAgentProfile,
            readAccess: { ...libraryAgentProfile.readAccess, skills: [] }
          };
        const { thinkingLevel, temperature } = resolveModelRunSettings(
          runtimeConfig,
          {
            thinkingLevel: command.payload.thinkingLevel,
            temperature: command.payload.temperature
          }
        );
        // Older clients may still send team flags. Workspace runs use one agent.
        const {
          agentTeamMode: _requestedAgentTeamMode,
          teamDispatchOnly: _requestedTeamDispatchOnly,
          thinkingLevel: _requestedThinkingLevel,
          temperature: _requestedTemperature,
          ...promptPayload
        } = SessionPromptCommandPayloadSchema.parse(command.payload);
        const generalSettings = (await ctx.requireGeneralSettingsStore().list())
          .settings;
        const compaction = await resolveContextCompactionRun(
          async () => generalSettings,
          (modelId) => ctx.requireModelConfigStore().resolve(modelId),
          runtimeConfig?.id
        );
        const promptError = conversationPromptBudgetError(
          command.payload,
          compaction.contextCompactionSettings.budgetTokens
        );
        if (promptError)
          return {
            status: "rejected",
            requestId: command.id,
            error: promptError
          };
        const usageContext = createUsageRunContext(
          usageModuleForPrompt(command.payload),
          runtimeConfig,
          withCompactionUsageConfig({}, compaction)
        );
        ctx.pendingUsageContexts.set(
          command.context.correlationId,
          usageContext
        );
        const coreRequest = (query: CommandEnvelope) =>
          ctx.supervisor.requestCommand("core", query, 60_000);
        const sourceWorkspaceDirectory =
          scriptWorkspace || longWorkspace
            ? (await ctx.requireWorkspaceDirectoryStore().list()).path
            : undefined;
        const needsTeamSnapshotForManagement = Boolean(
          command.payload.workspaceContext?.longWorkspace ||
          command.payload.workspaceContext?.scriptWorkspace ||
          command.payload.workspaceContext?.shortWorkspace
        );
        let scriptProduction:import("@maomaoxiezuo/contracts").AdaptationProduction|undefined;
        const [
          teamSnapshot,
          materialWorkspaceContext,
          cloudSkillWorkspaceContext,
          adaptationSource
        ] = await Promise.all([
          needsTeamSnapshotForManagement ? getTeamSnapshot() : undefined,
          prepareMaterialRunContext(
            {
              workspaceContext: command.payload.workspaceContext,
              ...(agentProfile ? { agentProfile } : {}),
              ...(longAgentProfile ? { longAgentProfile } : {}),
              snapshotMode:
                process.env.MAOMAOXIEZUO_MATERIAL_SNAPSHOT_MODE === "1"
            },
            coreRequest
          ),
          prepareMaomaoCloudSkillContext(command.payload.workspaceContext),
          prepareScriptAdaptationSource(
            command.payload.workspaceContext,
            coreRequest,(value)=>{scriptProduction=value;}
          )
        ]);
        const libraryManagement = await prepareLibraryManagementRunContext(
          command.payload.workspaceContext,
          ctx.requireAgentTeamConfigStore(),
          coreRequest,
          teamSnapshot
        );
        const bookPlotFusionPlan = ctx.previewBookPlotFusionBlock
          ? await prepareBookPlotFusionPrompt({
              prepareHandoff:
                command.payload.conversationRole === "planning" ||
                command.payload.conversationRole === "drafting",
              replaceHistory:
                command.payload.conversationHistoryMode === "replace",
              sessionId: command.payload.sessionId,
              budgetTokens: compaction.contextCompactionSettings.budgetTokens,
              coreRequest,
              previewBlock: ctx.previewBookPlotFusionBlock,
              ...(command.payload.workspaceContext
                ? { workspaceContext: command.payload.workspaceContext }
                : {})
            })
          : undefined;
        const baseWorkspaceContext =
          materialWorkspaceContext || command.payload.workspaceContext;
        const workspaceContext =
          baseWorkspaceContext && cloudSkillWorkspaceContext
            ? {
                ...baseWorkspaceContext,
                ...(cloudSkillWorkspaceContext.attachedSkills !== undefined
                  ? {
                      attachedSkills: cloudSkillWorkspaceContext.attachedSkills
                    }
                  : {})
              }
            : (baseWorkspaceContext ?? cloudSkillWorkspaceContext);
        let authoritativeWorkspaceContext = workspaceContext?.scriptWorkspace ? {...workspaceContext,scriptProduction} : workspaceContext;
        if (authoritativeWorkspaceContext?.longWorkspace) {
          const indexResult = await coreRequest(
            createEnvelope(
              "long.getWorkspaceIndex",
              { bookId: authoritativeWorkspaceContext.longWorkspace.bookId },
              {
                id: `${ownerId}-rewrite-source`,
                context: {
                  sessionId: command.payload.sessionId,
                  resourceId: authoritativeWorkspaceContext.longWorkspace.bookId
                }
              }
            )
          );
          if (indexResult.status === "rejected")
            throw new Error(indexResult.error.message);
          const index = LongWorkspaceIndexResultSchema.parse(
            indexResult.payload
          );
          if (
            index.bookId !== authoritativeWorkspaceContext.longWorkspace.bookId
          )
            throw new Error("长篇工作区索引与当前作品不符。");
          authoritativeWorkspaceContext = {
            ...authoritativeWorkspaceContext,
            longWorkspace: {
              ...authoritativeWorkspaceContext.longWorkspace,
              rewriteSource: sourceWorkspaceDirectory
                ? index.workspaceIndex.rewriteSource
                : undefined
            }
          };
        }
        const internalCommand = CommandEnvelopeSchema.parse(
          createEnvelope(
            "agent.prompt",
            {
              ...promptPayload,
              promptLocale: nativeLocale(),
              ...(libraryManagement ? { libraryManagement } : {}),
              ...(adaptationSource ? { adaptationSource } : {}),
              ...(bookPlotFusionPlan
                ? { bookPlotFusionRun: bookPlotFusionPlan.payload }
                : {}),
              ...(workspaceContext
                ? {
                    workspaceContext: await withPrivateStyleAnchor(
                      authoritativeWorkspaceContext
                    )
                  }
                : {}),
              ...(thinkingLevel ? { thinkingLevel } : {}),
              ...(temperature !== undefined ? { temperature } : {}),
              ...(runtimeConfig ? { runtimeConfig } : {}),
              ...compaction,
              ...(agentProfile
                ? scriptWorkspace
                  ? { scriptAgentProfile: agentProfile }
                  : { agentProfile }
                : {}),
              ...(longAgentProfile ? { longAgentProfile } : {}),
              ...(libraryAgentProfile ? { libraryAgentProfile } : {})
            },
            { id: ownerId, context: command.context }
          )
        );
        // Once sent, a transport failure cannot prove that Agent did not start.
        keepOwnership = true;
        const result = await ctx.supervisor.requestCommand(
          "agent",
          internalCommand,
          10_000
        );
        if (result.status === "accepted") {
          const accepted = SessionPromptAcceptedPayloadSchema.parse(
            result.payload
          );
          if (accepted.sessionId !== command.payload.sessionId) {
            return {
              status: "rejected",
              requestId: command.id,
              error: {
                code: "ipc.invalid_agent_acceptance",
                message:
                  "Agent acceptance sessionId does not match the prompt command."
              }
            };
          }
          const provisional = [...ctx.activeRuns.entries()].find(
            ([, run]) => run.correlationId === command.context.correlationId
          );
          if (provisional && provisional[0] !== accepted.runId) {
            return {
              status: "rejected",
              requestId: command.id,
              error: {
                code: "ipc.invalid_agent_acceptance",
                message:
                  "Agent acceptance runId does not match the provisional event stream."
              }
            };
          }
          if (!ctx.terminalRuns.has(accepted.runId)) {
            ctx.activeRuns.set(accepted.runId, {
              sessionId: accepted.sessionId,
              externalResourceIds: [
                ...(creativeWorkspace ? [creativeWorkspace.id] : []),
                ...(longWorkspace ? [longWorkspace.bookId] : []),
                ...(libraryWorkspace
                  ? [
                      `library-domain:${libraryWorkspace.domain}`,
                      ...(
                        libraryWorkspace.readableLibraries ?? [libraryWorkspace]
                      )
                        .filter((library) => !library.readOnly)
                        .map((library) => library.libraryId)
                    ]
                  : []),
                ...(libraryManagement?.libraries
                  .filter((library) => !library.readOnly)
                  .map((library) => library.libraryId) ?? [])
              ],
              correlationId: command.context.correlationId,
              runtime: accepted.runtime,
              accepted: true,
              ...(bookPlotFusionPlan
                ? { bookPlotFusionBook: bookPlotFusionPlan.payload.book }
                : {}),
              ...(libraryWorkspace
                ? { libraryAgentScope: { domain: libraryWorkspace.domain } }
                : {}),
              ...(creativeWorkspace
                ? {
                    writingScope: {
                      bookId: creativeWorkspace.id,
                      bookType: creativeWorkspaceType
                    }
                  }
                : {}),
              promptRequestId: internalCommand.id,
              ...(libraryManagement
                ? {
                    libraryManagementScope: {
                      ...libraryManagement.scope,
                      domains: libraryManagement.managers.map(
                        ({ domain }) => domain
                      )
                    }
                  }
                : {}),
              ...(materialWorkspaceContext?.materialCatalog
                ? {
                    materialScope:
                      materialWorkspaceContext.materialCatalog.scope
                  }
                : {}),
              usageContext,
              ...(adaptationSource
                ? {
                    ...(adaptationSource.bookId
                      ? { adaptationSourceBookId: adaptationSource.bookId }
                      : {}),
                    ...(adaptationSource.storyBlockPackId
                      ? {
                          adaptationSourceStoryBlockPackId:
                            adaptationSource.storyBlockPackId
                        }
                      : {}),
                    ...(adaptationSource.storyBlockPackId &&
                    sourceWorkspaceDirectory
                      ? {
                          adaptationSourceWorkspaceDirectory:
                            sourceWorkspaceDirectory
                        }
                      : {}),
                    adaptationTargetBookId: scriptWorkspace!.id,
                    ...(adaptationSource.sessionIds
                      ? {
                          adaptationSourceSessionIds:
                            adaptationSource.sessionIds
                        }
                      : {}),
                    ...(adaptationSource.sessionId
                      ? {
                          adaptationSourceSessionId: adaptationSource.sessionId
                        }
                      : {})
                  }
                : {}),
              ...(longWorkspace ? { resourceId: longWorkspace.bookId } : {}),
              ...(authoritativeWorkspaceContext?.longWorkspace?.rewriteSource
                ? {
                    rewriteSourceStoryBlockPackId:
                      authoritativeWorkspaceContext.longWorkspace.rewriteSource
                        .packId,
                    ...(sourceWorkspaceDirectory
                      ? {
                          rewriteSourceWorkspaceDirectory:
                            sourceWorkspaceDirectory
                        }
                      : {})
                  }
                : {})
            });
            if (bookPlotFusionPlan)
              commitBookPlotFusionPromptPlan(
                command.payload.sessionId,
                bookPlotFusionPlan
              );
          }
          ctx.pendingUsageContexts.delete(command.context.correlationId);
          return {
            status: "accepted",
            requestId: command.id,
            payload: {
              ...accepted,
              ...(bookPlotFusionPlan
                ? {
                    bookPlotFusionBook: bookPlotFusionPlan.payload.book,
                    bookPlotFusionWarning:
                      bookPlotFusionPlan.payload.warning ?? null
                  }
                : {})
            }
          };
        }
        ctx.pendingUsageContexts.delete(command.context.correlationId);
        keepOwnership = false;
        return { ...result, requestId: command.id };
      });
    } catch (error: unknown) {
      ctx.pendingUsageContexts.delete(command.context.correlationId);
      return {
        status: "rejected",
        requestId: command.id,
        error: {
          code: "ipc.agent_command_failed",
          message:
            error instanceof Error ? error.message : "Agent command failed.",
          details: safeErrorDetails(error)
        }
      };
    } finally {
      if (!keepOwnership) release();
    }
  }
  return undefined;
}
