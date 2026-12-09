import {
  applyWritingContextPolicy,
  type WritingContextRole
} from "./writing-context-policy";
import { adaptationSourceRequirements } from "./script-adaptation-tools";
import { promptLocaleOf } from "./prompt-locale";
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
  const currentInput = (role?: WritingContextRole): AgentRunInput =>
    applyWritingContextPolicy(
      {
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
      },
      role
    );
  const standard = scriptWorkspace
    ? scriptRuntimeSystemRequirements
    : shortRuntimeSystemRequirements;
  const readOnly = scriptWorkspace
    ? scriptReadOnlyRuntimeSystemRequirements
    : shortReadOnlyRuntimeSystemRequirements;
  const workspaceType = scriptWorkspace ? "script" : "short";
  const agentsMd = (role?: WritingContextRole) =>
    (
      currentInput(role).workspaceContext?.scriptWorkspace ??
      currentInput(role).workspaceContext?.shortWorkspace
    )?.agentsMd?.trim();
  const english = promptLocaleOf(input) === "en-US";
  const agentsMdBlock = (role?: WritingContextRole) =>
    agentsMd(role)
      ? [
          english
            ? "[Work context (AGENTS.md)]"
            : `【${workspaceType === "script" ? "剧本" : "短篇"}上下文（AGENTS.md）】`,
          agentsMd(role)
        ].join("\n")
      : "";
  return {
    systemPromptRequirements: (toolNames, role) =>
      [
        agentsMdBlock(role),
        standard(currentInput(role), toolNames),
        adaptationSourceRequirements(input),
        ...(input.webSearchEnabled
          ? [renderCloudWebSearchCapabilityPrompt()]
          : [])
      ]
        .filter(Boolean)
        .join("\n\n"),
    pureReadSystemPromptRequirements: (toolNames, role) =>
      [
        agentsMdBlock(role),
        readOnly(currentInput(role), toolNames),
        adaptationSourceRequirements(input)
      ]
        .filter(Boolean)
        .join("\n\n")
  };
}
