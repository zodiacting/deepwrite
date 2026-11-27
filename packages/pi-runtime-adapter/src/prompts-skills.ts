import { isCloudSkillId } from "@maomaoxiezuo/contracts";
import type { AgentRunInput } from "./runtime-types";

/** Discovery only: bodies still pass through the authorized load_skill path. */
export function buildSkillContextLines(input: AgentRunInput): string[] {
  const kinds =
    input.longAgentProfile?.readAccess.skillKinds ??
    input.scriptAgentProfile?.readAccess.skill ??
    input.agentProfile?.readAccess.skill ??
    [];
  const skills = (input.workspaceContext?.attachedSkills ?? []).filter(
    (skill) =>
      isCloudSkillId(skill.id) ||
      (skill.kind !== undefined && kinds.includes(skill.kind))
  );
  if (!skills.length) return [];
  const english = input.promptLocale === "en-US";
  return [
    english ? "Available skills and references:" : "可按需加载的技能与参考：",
    ...skills.map(
      (skill) =>
        `- ${skill.title} (${skill.id})${skill.description ? ": " + skill.description : ""}`
    ),
    english
      ? "Use load_skill with an authorized id or title to read the full text."
      : "需要正文时调用 load_skill；name 可用已授权 id 或标题。"
  ];
}
