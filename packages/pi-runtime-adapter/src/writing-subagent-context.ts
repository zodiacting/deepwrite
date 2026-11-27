import { adaptationSourceRequirements } from "./script-adaptation-tools";
import {
  scriptRuntimeSystemRequirements,
  shortRuntimeSystemRequirements
} from "./prompts-writing";
import {
  scriptReadOnlyRuntimeSystemRequirements,
  shortReadOnlyRuntimeSystemRequirements
} from "./prompts-writing-readonly";
import type { AgentRunInput } from "./runtime-types";
import type { ShortWorkspaceToolSharedState } from "./short-agent-tools";
import type { BuildSpawnSubagentToolInput } from "./subagent-types";
import { currentWritingWorkspaceNavigation } from "./writing-workspace-directory";
import { renderCloudWebSearchCapabilityPrompt } from "./maomao-web-search-tool";

/** Resolve after preceding children finish, rather than when tools are built. */
export function writingSubagentContext(
  input: AgentRunInput,
  state: ShortWorkspaceToolSharedState | undefined
): Pick<
  BuildSpawnSubagentToolInput,
  "systemPromptRequirements" | "pureReadSystemPromptRequirements"
> {
  const { scriptWorkspace, shortWorkspace } = input.workspaceContext ?? {};
  const currentInput = (): AgentRunInput => ({
    ...input,
    workspaceContext: {
      ...input.workspaceContext,
      ...(scriptWorkspace && state
        ? {
            scriptWorkspace: currentWritingWorkspaceNavigation(
              scriptWorkspace,
              state
            )
          }
        : shortWorkspace && state
          ? {
              shortWorkspace: currentWritingWorkspaceNavigation(
                shortWorkspace,
                state
              )
            }
          : {})
    }
  });
  const standard = scriptWorkspace
    ? scriptRuntimeSystemRequirements
    : shortRuntimeSystemRequirements;
  const readOnly = scriptWorkspace
    ? scriptReadOnlyRuntimeSystemRequirements
    : shortReadOnlyRuntimeSystemRequirements;
  return {
    systemPromptRequirements: (toolNames) =>
      [
        standard(currentInput(), toolNames),
        adaptationSourceRequirements(input),
        ...(input.webSearchEnabled
          ? [renderCloudWebSearchCapabilityPrompt()]
          : [])
      ].join("\n\n"),
    pureReadSystemPromptRequirements: (toolNames) =>
      [readOnly(currentInput(), toolNames), adaptationSourceRequirements(input)]
        .filter(Boolean)
        .join("\n\n")
  };
}
