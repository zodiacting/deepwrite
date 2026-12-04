import type {
  AgentTeamCatalogSnapshot,
  TeamManagementRuntimeContext,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import type { AgentTeamConfigStore } from "./agent-team-config-store";

export async function prepareTeamManagementRunContext(
  workspace: WorkspaceRuntimeContext | undefined,
  teams: Pick<AgentTeamConfigStore, "list"> &
    Partial<Pick<AgentTeamConfigStore, "cloudOnly">>,
  teamSnapshot?: AgentTeamCatalogSnapshot
): Promise<TeamManagementRuntimeContext | undefined> {
  if (teams.cloudOnly) return undefined;
  const scope = workspace?.longWorkspace
    ? { bookType: "long" as const, bookId: workspace.longWorkspace.bookId }
    : workspace?.scriptWorkspace
      ? { bookType: "script" as const, bookId: workspace.scriptWorkspace.id }
      : workspace?.shortWorkspace
        ? { bookType: "short" as const, bookId: workspace.shortWorkspace.id }
        : undefined;
  if (!scope) return undefined;
  const { team } = (teamSnapshot ?? (await teams.list())).builtinSubagents;
  return team.enabled ? { scope, description: team.description } : undefined;
}
