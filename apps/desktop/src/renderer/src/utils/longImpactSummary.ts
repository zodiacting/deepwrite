import type {
  LongWorkspaceImpactConfirmation,
  LongWorkspaceIndexSnapshot,
  LongWorkspaceEntityKind
} from "@maomaoxiezuo/contracts";
import { registerFeatureMessages } from "../i18n";
import zhCN from "../i18n/messages/workspace/longImpactSummary/zh-CN";
import enUS from "../i18n/messages/workspace/longImpactSummary/en-US";

const t = registerFeatureMessages("workspace.impact", {
  "zh-CN": zhCN,
  "en-US": enUS
});

type ImpactNameIndex = Pick<
  LongWorkspaceIndexSnapshot,
  "worldbuilding" | "characters" | "plot"
>;

function snapshotName(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const record = value as Record<string, unknown>;
  for (const key of ["title", "name", "label"]) {
    const candidate = record[key];
    if (typeof candidate === "string" && candidate.trim())
      return candidate.trim();
  }
  return undefined;
}

function buildImpactNameIndex(
  index?: ImpactNameIndex | null
): Map<string, string> {
  const names = new Map<string, string>();
  if (!index) return names;
  const add = (id: string, name: string) => names.set(id, name);
  for (const category of index.worldbuilding) {
    add(category.id, category.title);
    if (category.format === "list")
      for (const item of category.items) add(item.id, item.title);
  }
  for (const character of index.characters) add(character.id, character.name);
  for (const item of [
    ...index.plot.volumes,
    ...index.plot.arcs,
    ...index.plot.chapterCards,
    ...index.plot.storyEvents,
    ...index.plot.storyPlots
  ])
    add(item.id, item.title);
  for (const thread of index.plot.foreshadowing) {
    add(thread.id, thread.title);
    for (const beat of thread.beats)
      add(
        beat.id,
        t("foreshadowingBeatPosition", {
          thread: thread.title,
          order: beat.order
        })
      );
  }
  return names;
}

function affectedCount(
  edit: LongWorkspaceImpactConfirmation["ledgerRecordEdits"][number]
): number {
  return (
    edit.removePlacementIds.length +
    edit.removeForeshadowingBeatIds.length +
    edit.reconcileForeshadowingThreadIds.length +
    edit.removeSubjectIds.length +
    edit.removeKnowledgeAudienceIds.length +
    edit.removeFactIds.length +
    edit.removeFactKeys.length +
    edit.removeKnowledgeKeys.length +
    edit.removeOpenLoopIds.length +
    (edit.replaceHandoff ? 1 : 0)
  );
}

const entityKindLabels: Record<LongWorkspaceEntityKind, () => string> = {
  "worldbuilding-category": () => t("kindWorldbuildingCategory"),
  "worldbuilding-item": () => t("kindWorldbuildingItem"),
  "character-type": () => t("kindCharacterType"),
  character: () => t("kindCharacter"),
  volume: () => t("kindVolume"),
  arc: () => t("kindArc"),
  "chapter-card": () => t("kindChapterCard"),
  "story-event": () => t("kindStoryEvent"),
  "story-plot": () => t("kindStoryPlot"),
  "event-connection": () => t("kindEventConnection"),
  "narrative-placement": () => t("kindNarrativePlacement"),
  "foreshadowing-thread": () => t("kindForeshadowingThread"),
  "foreshadowing-beat": () => t("kindForeshadowingBeat")
};

/** Only list destructive outcomes; ordinary relationship updates stay out. */
export function longDestructiveImpactDetails(
  confirmation: LongWorkspaceImpactConfirmation,
  index?: ImpactNameIndex | null,
  limit = 8
): string[] {
  const names = buildImpactNameIndex(index);
  const details: string[] = [];
  for (const change of confirmation.entityChanges) {
    if (change.action !== "delete") continue;
    const name = snapshotName(change.before) ?? names.get(change.id);
    details.push(
      t("deleteNamedEntity", {
        kind: entityKindLabels[change.kind](),
        name: name ?? t("unnamedEntity")
      })
    );
  }
  for (const change of confirmation.relationshipChanges) {
    if (change.action !== "delete") continue;
    const before = change.before as Record<string, unknown>;
    const source =
      typeof before.sourceId === "string"
        ? names.get(before.sourceId)
        : undefined;
    const target =
      typeof before.targetId === "string"
        ? names.get(before.targetId)
        : undefined;
    details.push(
      source && target
        ? t("removeNamedRelationship", { source, target })
        : t("removeRelationship")
    );
  }
  for (const intent of confirmation.fileIntents) {
    if (intent.action === "delete")
      details.push(t("deleteFilePath", { path: intent.file.path }));
  }
  for (const edit of confirmation.ledgerRecordEdits)
    details.push(
      t("updateLedgerAtPath", {
        path: edit.recordFile.path,
        count: affectedCount(edit)
      })
    );
  if (details.length <= limit) return details;
  return [
    ...details.slice(0, limit),
    t("additionalDestructiveItems", { count: details.length - limit })
  ];
}

/** Presentation only: exact ids and snapshots remain in the approval payload. */
export function longImpactSummary(
  confirmation: LongWorkspaceImpactConfirmation,
  workspace?: {
    plot: {
      arcs: readonly Pick<
        LongWorkspaceIndexSnapshot["plot"]["arcs"][number],
        "id" | "title"
      >[];
    };
  } | null
): string {
  const chapters = confirmation.entityChanges.filter(
    (change) =>
      change.kind === "chapter-card" &&
      change.action === "update" &&
      change.before.volumeId === change.after.volumeId &&
      change.before.narrativeOrder === change.after.narrativeOrder &&
      change.before.primaryArcId !== change.after.primaryArcId
  );
  const bindingOnly =
    chapters.length > 0 &&
    confirmation.entityChanges.every(
      ({ kind }) => kind === "chapter-card" || kind === "foreshadowing-beat"
    ) &&
    confirmation.relationshipChanges.every(
      ({ kind }) =>
        kind === "chapter-primary-arc" || kind === "foreshadowing-beat-arc"
    ) &&
    confirmation.fileIntents.length === 0 &&
    confirmation.ledgerRecordEdits.length === 0;
  if (bindingOnly) {
    const descriptions = chapters.map(({ before, after }) => {
      const chapter =
        typeof after?.title === "string" ? after.title : t("currentChapter");
      const oldArc = workspace?.plot.arcs.find(
        ({ id }) => id === before?.primaryArcId
      )?.title;
      const nextArc = workspace?.plot.arcs.find(
        ({ id }) => id === after?.primaryArcId
      )?.title;
      if (after?.primaryArcId === null) {
        return oldArc
          ? t("unbindFrom", { chapter, arc: oldArc })
          : t("unbind", { chapter });
      }
      if (nextArc) {
        return oldArc
          ? t("rebind", { chapter, before: oldArc, after: nextArc })
          : t("bind", { chapter, arc: nextArc });
      }
      return t("changeBinding", { chapter });
    });
    const beats = confirmation.entityChanges.filter(
      ({ kind }) => kind === "foreshadowing-beat"
    ).length;
    return t("sentence", {
      description:
        descriptions.join(t("separator")) +
        (beats ? t("adjustBeats", { count: beats }) : "")
    });
  }
  const counts = [
    ["create", "add"],
    ["update", "update"],
    ["delete", "delete"]
  ] as const;
  const parts = counts.flatMap(([action, key]) => {
    const count = confirmation.entityChanges.filter(
      (change) => change.action === action
    ).length;
    return count ? [t(key, { count })] : [];
  });
  const links = confirmation.relationshipChanges.length;
  const createdFiles = confirmation.fileIntents.filter(
    ({ action }) => action === "create"
  ).length;
  const deletedFiles = confirmation.fileIntents.filter(
    ({ action }) => action === "delete"
  ).length;
  const records = confirmation.ledgerRecordEdits.length;
  if (links) parts.push(t("links", { count: links }));
  if (createdFiles) parts.push(t("createFiles", { count: createdFiles }));
  if (deletedFiles) parts.push(t("deleteFiles", { count: deletedFiles }));
  if (records) parts.push(t("records", { count: records }));
  return parts.length
    ? t("sentence", { description: parts.join(t("separator")) })
    : t("contentOnly");
}
