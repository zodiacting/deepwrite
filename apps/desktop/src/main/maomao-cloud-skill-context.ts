import {
  ATTACHED_CONTEXT_MAX_ITEMS,
  isCloudSkillId,
  type CloudSkillPreparation,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";

/** Replace Renderer discovery placeholders with account-authorized private instructions. */
export async function prepareMaomaoCloudSkillContext(
  context: WorkspaceRuntimeContext | undefined,
  prepare = async (
    skillIds: readonly string[]
  ): Promise<CloudSkillPreparation> =>
    (
      await import("./services/maomaoCloudSkillService")
    ).maomaoCloudSkillService.readRuntimeSkills(skillIds)
): Promise<WorkspaceRuntimeContext | undefined> {
  if (!context) return context;
  const requested = (context.attachedSkills || []).filter((skill) =>
    isCloudSkillId(skill.id)
  );
  // The Renderer preflight handles account failures and notices. No public body is trusted.
  if (!requested.length) return { ...context, attachedSkills: [] };
  const selected = new Set(requested.map((skill) => skill.id.split(":")[1]!));
  try {
    const { skills } = await prepare([...selected]);
    return {
      ...context,
      attachedSkills: skills
        .filter((skill) => selected.has(skill.skillId))
        .slice(0, ATTACHED_CONTEXT_MAX_ITEMS)
    };
  } catch {
    return { ...context, attachedSkills: [] };
  }
}
