import { describe, expect, it } from "vitest";
import {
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
import { isTeamDispatchOnly } from "./teamDispatchOnly";

const preferences: DualModelWorkflowPreferences = {
  enabled: true,
  planning: { modelId: null },
  drafting: { modelId: null },
  onboardingDismissed: true
};

function workspaceContext(
  type: "short" | "script" | "long",
  bookId: string,
  parentAgentId: string
): WorkspaceRuntimeContext {
  if (type === "long")
    return {
      longWorkspace: {
        bookId,
        title: "Fixture book",
        activeRoot: "plot_design",
        activeAgentId: parentAgentId
      } as WorkspaceRuntimeContext["longWorkspace"]
    };
  const workspace = {
    id: bookId,
    title: "Fixture book",
    activeStageId: "draft",
    activeAgentId: parentAgentId
  };
  return type === "script"
    ? {
        scriptWorkspace: workspace as WorkspaceRuntimeContext["scriptWorkspace"]
      }
    : {
        shortWorkspace: workspace as WorkspaceRuntimeContext["shortWorkspace"]
      };
}

function catalog(
  type: "short" | "script" | "long",
  bookId: string,
  parentAgentId: string,
  withBindings = true,
  members = [
    { id: "writer", enabled: true },
    { id: "disabled", enabled: false }
  ]
): AgentTeamCatalogView {
  return {
    enabledTeamIds: { [type]: "writers" },
    builtinSubagents: {} as AgentTeamCatalogView["builtinSubagents"],
    teams: [
      {
        id: "writers",
        name: "Writers",
        workspaceType: type,
        settings: {
          parallelSubagents: false,
          teams: [
            {
              parentAgentId,
              subagents: members.map((member) => ({
                ...member,
                name: member.id,
                description: ""
              }))
            }
          ]
        }
      }
    ],
    memberModelBindings: withBindings
      ? [
          {
            teamId: "writers",
            parentAgentId,
            memberId: "writer",
            modelId: "writer-model"
          }
        ]
      : [],
    bookBindings: { [bookId]: ["writers"] }
  } as unknown as AgentTeamCatalogView;
}

describe("Team lead write guard eligibility", () => {
  it.each([
    ["short", "short_story", resolveShortWorkspaceAgentIdForStage("draft")],
    ["script", "script_story", resolveScriptWorkspaceAgentIdForStage("draft")],
    ["long", "long_story", resolveLongAgentIdForRoot("plot_design")]
  ] as const)(
    "checks the sending %s workspace and all enabled member bindings",
    (type, bookId, parentAgentId) => {
      const context = workspaceContext(type, bookId, parentAgentId);
      const teamCatalog = catalog(type, bookId, parentAgentId);
      const params = {
        agentTeamMode: "team" as AgentTeamRunMode,
        workspaceContext: context
      };
      expect(isTeamDispatchOnly(params, preferences, teamCatalog)).toBe(true);
      expect(
        isTeamDispatchOnly(
          { ...params, workspaceContext: {} },
          preferences,
          teamCatalog
        )
      ).toBe(false);
      expect(
        isTeamDispatchOnly(
          { ...params, agentTeamMode: "normal" },
          preferences,
          teamCatalog
        )
      ).toBe(false);
      expect(
        isTeamDispatchOnly(
          params,
          { ...preferences, enabled: false },
          teamCatalog
        )
      ).toBe(false);
      expect(
        isTeamDispatchOnly(
          params,
          preferences,
          catalog(type, bookId, parentAgentId, false)
        )
      ).toBe(false);
      expect(
        isTeamDispatchOnly(
          params,
          preferences,
          catalog(type, bookId, parentAgentId, true, [])
        )
      ).toBe(false);
      expect(
        isTeamDispatchOnly(
          params,
          preferences,
          catalog(type, bookId, parentAgentId, true, [
            { id: "writer", enabled: true },
            { id: "unbound-reviewer", enabled: true }
          ])
        )
      ).toBe(false);
    }
  );
});
