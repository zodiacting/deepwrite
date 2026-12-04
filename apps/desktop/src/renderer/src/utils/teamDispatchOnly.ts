import {
  activeAgentTeams,
  agentTeamMemberModelKey,
  agentTeamMemberParentId,
  resolveLongAgentIdForRoot,
  resolveScriptWorkspaceAgentIdForStage,
  resolveShortWorkspaceAgentIdForStage
} from "@maomaoxiezuo/contracts/renderer";
import type {
  AgentTeamCatalogView,
  AgentTeamRunMode,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts/renderer";
import type { DualModelWorkflowPreferences } from "./dualModelWorkflowPreferences";

type TeamMember = Parameters<typeof agentTeamMemberModelKey>[0];

export function allTeamMembersHaveModelBindings(
  members: readonly TeamMember[],
  catalog: AgentTeamCatalogView | null | undefined
): boolean {
  const bound = new Set(
    (catalog?.memberModelBindings ?? []).map(agentTeamMemberModelKey)
  );
  return (
    members.length > 0 &&
    members.every((member) => bound.has(agentTeamMemberModelKey(member)))
  );
}

function teamScope(context: WorkspaceRuntimeContext) {
  const { longWorkspace, scriptWorkspace, shortWorkspace } = context;
  if (longWorkspace)
    return {
      type: "long" as const,
      bookId: longWorkspace.bookId,
      agentId:
        longWorkspace.activeAgentId ??
        resolveLongAgentIdForRoot(longWorkspace.activeRoot)
    };
  if (scriptWorkspace)
    return {
      type: "script" as const,
      bookId: scriptWorkspace.id,
      agentId:
        scriptWorkspace.activeAgentId ??
        resolveScriptWorkspaceAgentIdForStage(scriptWorkspace.activeStageId)
    };
  if (shortWorkspace)
    return {
      type: "short" as const,
      bookId: shortWorkspace.id,
      agentId:
        shortWorkspace.activeAgentId ??
        resolveShortWorkspaceAgentIdForStage(shortWorkspace.activeStageId)
    };
}

export function isTeamDispatchOnly(
  params: {
    agentTeamMode: AgentTeamRunMode;
    workspaceContext?: WorkspaceRuntimeContext;
  },
  preferences: DualModelWorkflowPreferences,
  catalog: AgentTeamCatalogView | null | undefined
): boolean {
  if (
    params.agentTeamMode !== "team" ||
    preferences.enabled !== true ||
    !params.workspaceContext ||
    !catalog
  )
    return false;
  const scope = teamScope(params.workspaceContext);
  if (!scope) return false;
  const members = activeAgentTeams(
    catalog,
    scope.type,
    scope.bookId
  ).teams.flatMap((team) => {
    const parentAgentId = agentTeamMemberParentId(team, scope.agentId);
    const group = team.settings.teams.find(
      (candidate) => candidate.parentAgentId === parentAgentId
    );
    return (group?.subagents ?? [])
      .filter((member) => member.enabled)
      .map((member) => ({
        teamId: team.id,
        parentAgentId,
        memberId: member.id
      }));
  });
  return allTeamMembersHaveModelBindings(members, catalog);
}
