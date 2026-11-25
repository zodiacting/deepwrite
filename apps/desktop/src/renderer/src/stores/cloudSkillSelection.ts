import { shallowReactive, shallowRef } from "vue";
import {
  ATTACHED_CONTEXT_MAX_ITEMS,
  cloudSkillIdFromReference,
  type CloudSkillCatalogItem
} from "@maomaoxiezuo/contracts/renderer";
import type { ComposerReferenceOption } from "../types/conversation";

// A choice belongs to one conversation; a new conversation starts with none.
const selections = shallowReactive(new Map<string, readonly string[]>());
const noSelection: readonly string[] = Object.freeze([]);
// Discovery metadata only; skill instructions and authorization stay in Main.
const catalogReferences = shallowRef(
  new Map<string, ComposerReferenceOption>()
);

export function updateCloudSkillCatalog(
  items: readonly CloudSkillCatalogItem[]
): void {
  catalogReferences.value = new Map(
    items.map((item) => [
      item.skillId,
      {
        id: `cloud:${item.skillId}`,
        label: item.name,
        detail: item.summary || item.description || ""
      }
    ])
  );
}

export function cloudSkillReferences(
  skillIds: readonly string[]
): ComposerReferenceOption[] {
  return [...new Set(skillIds)]
    .slice(0, ATTACHED_CONTEXT_MAX_ITEMS)
    .flatMap((id) => {
      const reference = catalogReferences.value.get(id);
      return reference ? [reference] : [];
    });
}

export function selectedCloudSkillIds(sessionId: string): readonly string[] {
  return selections.get(sessionId) ?? noSelection;
}

export function parseSelectedCloudSkillIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.flatMap((id) => {
        const parsed =
          typeof id === "string"
            ? cloudSkillIdFromReference(`cloud:${id}`)
            : undefined;
        return parsed ? [parsed] : [];
      })
    )
  ].slice(0, ATTACHED_CONTEXT_MAX_ITEMS);
}

/** Restored IDs are choices only; every send still reauthorizes them in Main. */
export function restoreCloudSkillSelection(
  sessionId: string,
  value: unknown
): void {
  if (!selections.has(sessionId))
    selections.set(sessionId, parseSelectedCloudSkillIds(value));
}

export function selectCloudSkills(
  sessionId: string,
  skillIds: readonly string[]
): void {
  // Keep an explicit empty choice so late hydration cannot undo deselection.
  selections.set(sessionId, parseSelectedCloudSkillIds(skillIds));
}
