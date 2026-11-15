import { createScopedTranslator } from "../i18n";
import {
  activeAgentTeams,
  agentTeamMemberParentId
} from "@maomaoxiezuo/contracts/renderer";
import type {
  AgentTeamCatalogView,
  AgentTeamWorkspaceType,
  AgentTeamMemberView
} from "@maomaoxiezuo/contracts";

const t = createScopedTranslator("workspace.agentTeamModeAvailability");

export interface AgentTeamModeAvailabilityInput {
  catalog: AgentTeamCatalogView | null;
  workspaceType: AgentTeamWorkspaceType;
  parentAgentId: string;
  bookId?: string | undefined;
  loaded: boolean;
  loading: boolean;
  loadError: string | null;
}

export interface AgentTeamModeAvailability {
  available: boolean;
  description: string;
}

/**
 * Members the main agent can delegate to: the enabled subagents of the teams
 * the book is bound to, or of the enabled team when it has no binding.
 */
export function enabledTeamMembers(
  catalog: AgentTeamCatalogView,
  workspaceType: AgentTeamWorkspaceType,
  parentAgentId: string,
  bookId?: string
): readonly AgentTeamMemberView[] {
  return activeAgentTeams(catalog, workspaceType, bookId).teams.flatMap(
    (team) =>
      team.settings.teams
        .find(
          (group) =>
            group.parentAgentId === agentTeamMemberParentId(team, parentAgentId)
        )
        ?.subagents.filter((member) => member.enabled) ?? []
  );
}

export function resolveAgentTeamModeAvailability(
  input: AgentTeamModeAvailabilityInput
): AgentTeamModeAvailability {
  if (input.loading) {
    return {
      available: false,
      description: t("loadingAgentTeamConfiguration")
    };
  }
  if (input.loadError) {
    return {
      available: false,
      description: t("failedToLoadAgentTeamsRetryFromTheAgent")
    };
  }
  if (!input.loaded || !input.catalog) {
    return {
      available: false,
      description: t("agentTeamConfigurationHasNotLoadedYet")
    };
  }
  const active = activeAgentTeams(
    input.catalog,
    input.workspaceType,
    input.bookId
  );
  const bound = active.source === "bound";
  if (
    enabledTeamMembers(
      input.catalog,
      input.workspaceType,
      input.parentAgentId,
      input.bookId
    ).length === 0
  ) {
    const screenplayTeam = input.catalog.teams.find(
      (team) =>
        team.workspaceType === "script" &&
        team.id === input.catalog!.enabledTeamIds.script
    );
    return {
      available: false,
      description: bound
        ? t("theTeamsBoundToThisBookHaveNoAvailableMembers")
        : input.workspaceType === "long" &&
            active.teams.length === 0 &&
            screenplayTeam
          ? t("enableTheScreenplayTeamForNovels", {
              name: screenplayTeam.name
            })
          : t("thisAgentHasNoEnabledTeamWithAvailableMembers")
    };
  }
  if (bound) {
    return {
      available: true,
      description: t("useTheTeamsBoundToThisBook", {
        names: active.teams.map((team) => team.name).join("、")
      })
    };
  }
  return {
    available: true,
    description:
      input.workspaceType === "long" &&
      active.teams[0]?.workspaceType === "script"
        ? t("useTheEnabledScreenplayTeamForNovels", {
            name: active.teams[0].name
          })
        : t("allowThisMainAgentToCallSubagentsInEnabled")
  };
}
