import {
  ATTACHED_CONTEXT_MAX_ITEMS,
  cloudSkillIdFromReference,
  type LinkedSkillIdsByKind,
  type SkillKind,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { getErrorDetail } from "../i18n/errors";

type AttachedSkill = NonNullable<
  WorkspaceRuntimeContext["attachedSkills"]
>[number];
type Warning = (message: string) => void;
const t = createScopedTranslator("workspace.cloudSkills");

/** Explicit book bindings and conversation choices share one authorized runtime. */
export function cloudSkillIdsForBook(
  links: LinkedSkillIdsByKind | undefined,
  conversationIds: readonly string[],
  allowedKinds: readonly SkillKind[] = ["general", "plot", "style", "other"]
): string[] {
  const bound = allowedKinds.flatMap((kind) =>
    (links?.[kind] ?? []).flatMap((reference) => {
      const id = cloudSkillIdFromReference(reference);
      return id ? [id] : [];
    })
  );
  return [...new Set([...bound, ...conversationIds])];
}

/** An explicit skill choice must not silently degrade into writing without it. */
export async function loadMaomaoCloudSkillAttachments(
  warning?: Warning,
  skillIds: readonly string[] = []
): Promise<AttachedSkill[]> {
  if (!skillIds.length) return [];
  try {
    const api =
      typeof window === "undefined"
        ? undefined
        : window.maomaoxiezuo?.maomaoCloudSkills;
    if (!api) throw new Error(t("serviceUnavailable"));
    const result = await api.loadRuntimeSkills({ skillIds: [...skillIds] });
    const selected = new Set(skillIds);
    const skills = result.skills.filter((skill) => selected.has(skill.skillId));
    if (
      [...selected].some(
        (id) => !skills.some((skill) => skill.id === `cloud:${id}`)
      )
    ) {
      throw new Error(t("selectionUnavailable"));
    }
    if (result.notices.length) {
      warning?.(
        t("loadingNotices", {
          count: result.notices.length,
          detail: result.notices[0]!
        })
      );
    }
    return skills.map((skill) => ({ ...skill, content: "" }));
  } catch (error) {
    throw new Error(
      t("requestFailed", { detail: getErrorDetail(error) || "" })
    );
  }
}

export function mergeCloudSkillAttachments(
  _localSkills: readonly AttachedSkill[] | undefined,
  cloudSkills: readonly AttachedSkill[],
  warning?: Warning
): AttachedSkill[] {
  const seen = new Set<string>();
  const skills = [...cloudSkills].filter((skill) => {
    if (seen.has(skill.id)) return false;
    seen.add(skill.id);
    return true;
  });
  if (skills.length > ATTACHED_CONTEXT_MAX_ITEMS) {
    warning?.(
      t("capacity", { count: skills.length - ATTACHED_CONTEXT_MAX_ITEMS })
    );
  }
  return skills.slice(0, ATTACHED_CONTEXT_MAX_ITEMS);
}
