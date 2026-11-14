import type { CommandEnvelope, CommandResult } from "@maomaoxiezuo/contracts";

/** Local creative documents remain intact; new skill packages cannot be installed. */
export function rejectLocalSkillCommand(
  command: CommandEnvelope
): CommandResult | undefined {
  const payload = command.payload as Record<string, unknown>;
  const isLocalSkillOperation =
    command.type === "catalog.installMarketplaceSkillContent" ||
    (command.type === "session.prompt" &&
      command.payload.workspaceContext?.libraryWorkspace?.domain === "skill") ||
    (command.type.startsWith("catalog.") &&
      payload.domain === "skill" &&
      ![
        "catalog.readDocument",
        "catalog.unregisterProject",
        "catalog.deleteProject"
      ].includes(command.type));
  if (!isLocalSkillOperation) return undefined;
  return {
    status: "rejected",
    requestId: command.id,
    error: {
      code: "skills.cloud_only",
      message: "技能仅从云端读取使用，不支持本地安装、导入、导出或创建技能库。"
    }
  };
}
