import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { CommandEnvelope, CommandResult } from "@maomaoxiezuo/contracts";
import type { AgentRunInput, AgentUserInputRequester } from "./runtime-types";

/** Legacy bridge type retained for callers; cloud teams expose no local tools. */
export type TeamManagementCommand = Extract<
  CommandEnvelope,
  {
    type:
      | "agentTeams.listActivePrompts"
      | "agentTeams.readActivePrompt"
      | "agentTeams.applyActivePrompt";
  }
>;
export type TeamManagementCommandExecutor = (
  command: TeamManagementCommand,
  signal?: AbortSignal
) => Promise<CommandResult>;

export function teamManagementParentPrompt(_input: AgentRunInput): string {
  return "";
}

export function createTeamManagementRuntime(
  _input: AgentRunInput,
  _requestUserInput: AgentUserInputRequester
): { tools: AgentTool[] } {
  return { tools: [] };
}
