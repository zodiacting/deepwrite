import { prepareScriptAdaptationSource } from "../script-adaptation-run-context";
import { acquireConversationOperation } from "./conversation-operation-guard";
import { createId } from "@maomaoxiezuo/shared";
import {
  AgentTeamUnavailableError,
  resolveAgentTeamRuntime
} from "../agent-team-run-mode";
import { prepareLibraryManagementRunContext } from "../library-management-run-context";
import { prepareTeamManagementRunContext } from "../team-management-run-context";
import { prepareMaterialRunContext } from "../material-run-context";
import { prepareMaomaoCloudSkillContext } from "../maomao-cloud-skill-context";
import {
  CommandEnvelopeSchema,
  SessionPromptAcceptedPayloadSchema,
  createEnvelope,
  conversationPromptBudgetError,
  isCloudWebSearchAvailable,
  type AgentTeamCatalogSnapshot,
  type CommandEnvelope,
  type CommandResult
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
    const requestedTeamDispatchOnly = command.payload.teamDispatchOnly;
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
        const {
          subagentDefinitions,
          subagentRuntimeConfigs,
          parallelSubagents
        } = await resolveAgentTeamRuntime(
          command.payload.agentTeamMode,
          agentProfile
            ? {
                workspaceType: creativeWorkspaceType,
                parentAgentId: agentProfile.id,
                ...(creativeWorkspace ? { bookId: creativeWorkspace.id } : {})
              }
            : longAgentProfile
              ? {
                  workspaceType: "long",
                  parentAgentId: longAgentProfile.id,
                  ...(longWorkspace ? { bookId: longWorkspace.bookId } : {})
                }
              : undefined,
          {
            resolveDefinitions: (workspaceType, parentAgentId, bookId) =>
              ctx
                .requireAgentTeamConfigStore()
                .resolve(workspaceType, parentAgentId, bookId),
            resolveModel: (modelId) =>
              ctx.requireModelConfigStore().resolve(modelId),
            resolveParallelSubagents: (workspaceType, bookId) =>
              ctx
                .requireAgentTeamConfigStore()
                .parallelSubagentsEnabled(workspaceType, bookId)
          }
        );
        if (requestedTeamDispatchOnly && !subagentDefinitions?.length)
          throw new AgentTeamUnavailableError(
            "团队委派模式需要至少一名可用成员。"
          );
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
        const {
          agentTeamMode: _requestedAgentTeamMode,
          teamDispatchOnly: _requestedTeamDispatchOnly,
          thinkingLevel: _requestedThinkingLevel,
          temperature: _requestedTemperature,
          ...promptPayload
        } = command.payload;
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
          withCompactionUsageConfig(subagentRuntimeConfigs, compaction)
        );
        ctx.pendingUsageContexts.set(
          command.context.correlationId,
          usageContext
        );
        const coreRequest = (query: CommandEnvelope) =>
          ctx.supervisor.requestCommand("core", query, 60_000);
        const needsTeamSnapshotForManagement = Boolean(
          command.payload.workspaceContext?.longWorkspace ||
          command.payload.workspaceContext?.scriptWorkspace ||
          command.payload.workspaceContext?.shortWorkspace
        );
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
            coreRequest
          )
        ]);
        const [libraryManagement, teamManagement] = await Promise.all([
          prepareLibraryManagementRunContext(
            command.payload.workspaceContext,
            ctx.requireAgentTeamConfigStore(),
            coreRequest,
            teamSnapshot
          ),
          prepareTeamManagementRunContext(
            command.payload.workspaceContext,
            ctx.requireAgentTeamConfigStore(),
            teamSnapshot
          )
        ]);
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
        const internalCommand = CommandEnvelopeSchema.parse(
          createEnvelope(
            "agent.prompt",
            {
              ...promptPayload,
              promptLocale: nativeLocale(),
              ...(libraryManagement ? { libraryManagement } : {}),
              ...(teamManagement ? { teamManagement } : {}),
              ...(adaptationSource ? { adaptationSource } : {}),
              ...(workspaceContext ? { workspaceContext } : {}),
              ...(thinkingLevel ? { thinkingLevel } : {}),
              ...(temperature !== undefined ? { temperature } : {}),
              ...(runtimeConfig ? { runtimeConfig } : {}),
              ...compaction,
              teamOutputSettings: generalSettings.teamOutput,
              ...(agentProfile
                ? scriptWorkspace
                  ? { scriptAgentProfile: agentProfile }
                  : { agentProfile }
                : {}),
              ...(longAgentProfile ? { longAgentProfile } : {}),
              ...(subagentDefinitions ? { subagentDefinitions } : {}),
              ...(requestedTeamDispatchOnly
                ? {
                    agentTeamMode: "team" as const,
                    teamDispatchOnly: true as const
                  }
                : {}),
              ...(parallelSubagents ? { parallelSubagents } : {}),
              ...(Object.keys(subagentRuntimeConfigs).length > 0
                ? { subagentRuntimeConfigs }
                : {}),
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
              ...(teamManagement
                ? { teamManagementScope: teamManagement.scope }
                : {}),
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
                    adaptationSourceBookId: adaptationSource.bookId,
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
              ...(longWorkspace ? { resourceId: longWorkspace.bookId } : {})
            });
          }
          ctx.pendingUsageContexts.delete(command.context.correlationId);
          return {
            status: "accepted",
            requestId: command.id,
            payload: accepted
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
          code:
            requestedTeamDispatchOnly &&
            error instanceof AgentTeamUnavailableError
              ? "ipc.team_dispatch_unavailable"
              : "ipc.agent_command_failed",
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
