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
  // Recheck in Main: a Renderer preflight is not authorization for this send.
  if (!requested.length) return { ...context, attachedSkills: [] };
  const selected = new Set(requested.map((skill) => skill.id.split(":")[1]!));
  try {
    const { skills } = await prepare([...selected]);
    const authorized = skills
      .filter((skill) => selected.has(skill.skillId))
      .slice(0, ATTACHED_CONTEXT_MAX_ITEMS);
    if (
      [...selected].some(
        (id) =>
          !authorized.some(
            (skill) => skill.id === `cloud:${id}` && skill.content.trim()
          )
      )
    )
      throw new Error("Selected skill unavailable");
    return {
      ...context,
      attachedSkills: authorized
    };
  } catch {
    throw new Error(
      "所选云端技能未能全部加载或授权已失效，本轮已停止。请检查技能选择或登录状态后重试。"
    );
  }
}
