import { shallowReactive } from "vue";

// A choice belongs to one conversation; a new conversation starts with none.
const selections = shallowReactive(new Map<string, readonly string[]>());

export function selectedCloudSkillIds(sessionId: string): readonly string[] {
  return selections.get(sessionId) ?? [];
}

export function selectCloudSkills(
  sessionId: string,
  skillIds: readonly string[]
): void {
  if (skillIds.length) selections.set(sessionId, [...new Set(skillIds)]);
  else selections.delete(sessionId);
}
