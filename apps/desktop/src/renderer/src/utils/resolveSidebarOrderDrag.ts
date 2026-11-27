import {
  buildSiblingResolution,
  isNoOpMove,
  locateSidebarNode,
  longVolumeIdOf,
  violatesRecordedOrder,
  type SidebarOrderDragOptions,
  type SidebarOrderDragResolution
} from "./sidebarOrderDragResolution";
export type {
  SidebarOrderDragOptions,
  SidebarOrderDragResolution
} from "./sidebarOrderDragResolution";

export function resolveSidebarOrderDrag(
  id: string,
  options: SidebarOrderDragOptions
): SidebarOrderDragResolution | undefined {
  const located = locateSidebarNode(id, options);
  if (!located) return undefined;
  const { node, siblings, parent, domain, bookId, isPinnedRoot } = located;
  if (isPinnedRoot || node.unavailable || node.missing) return undefined;

  if (domain === "material" || domain === "skill") {
    if (
      node.catalogNodeType !== "library" &&
      node.catalogNodeType !== "group"
    ) {
      return undefined;
    }
    const eligible = siblings.filter(
      (item) =>
        !item.unavailable &&
        !item.missing &&
        (item.catalogNodeType === "library" || item.catalogNodeType === "group")
    );
    if (eligible.length < 2) return undefined;
    const eligibleIds = new Set(eligible.map((item) => item.id));
    return {
      findTarget: (targetId) =>
        targetId !== node.id && eligibleIds.has(targetId)
          ? eligible.find((item) => item.id === targetId)
          : undefined,
      canDrop: (target, position) =>
        !isNoOpMove(siblings, node.id, target.id, position),
      drop: (target, position) => {
        options.onReorderLibrary({
          domain,
          action: "reorder-library",
          node,
          anchorId:
            target.catalogNodeType === "group"
              ? target.groupId!
              : target.libraryId!,
          position
        });
      }
    };
  }

  if (domain !== "creation" || !bookId) return undefined;

  // Short / Script
  if (node.plotStageId) {
    const stageId = node.plotStageId;
    const eligible = siblings.filter(
      (item) => Boolean(item.plotStageId) && !item.unavailable
    );
    return buildSiblingResolution(
      located,
      eligible,
      (target, position) => ({
        kind: "short-plot-stage",
        bookId,
        stageId,
        anchorId: target.plotStageId!,
        position
      }),
      options.onReorderCreationNode
    );
  }

  if (node.characterItemId) {
    const itemId = node.characterItemId;
    const eligible = siblings.filter(
      (item) => Boolean(item.characterItemId) && !item.unavailable
    );
    return buildSiblingResolution(
      located,
      eligible,
      (target, position) => ({
        kind: "short-character-item",
        bookId,
        itemId,
        anchorId: target.characterItemId!,
        position
      }),
      options.onReorderCreationNode
    );
  }

  if (node.expertSectionId) {
    const sectionId = node.expertSectionId;
    const eligible = siblings.filter(
      (item) => Boolean(item.expertSectionId) && !item.unavailable
    );
    return buildSiblingResolution(
      located,
      eligible,
      (target, position) => ({
        kind: "short-draft-section",
        bookId,
        sectionId,
        anchorSectionId: target.expertSectionId!,
        position
      }),
      options.onReorderCreationNode
    );
  }

  // Long
  if (node.workspaceType === "long") {
    if (options.longTreeActionsDisabled) return undefined;

    if (node.longWorldbuildingCategoryId && !node.readOnly) {
      const categoryId = node.longWorldbuildingCategoryId;
      const eligible = siblings.filter(
        (item) =>
          Boolean(item.longWorldbuildingCategoryId) &&
          !item.readOnly &&
          !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-worldbuilding-category",
          bookId,
          categoryId,
          anchorId: target.longWorldbuildingCategoryId!,
          position
        }),
        options.onReorderCreationNode,
        undefined,
        eligible
      );
    }

    if (
      node.longTreeItem?.kind === "worldbuilding-item" &&
      !node.readOnly &&
      node.longTreeItem.parentId
    ) {
      const { id: itemId, parentId: categoryId } = node.longTreeItem;
      const eligible = siblings.filter(
        (item) =>
          item.longTreeItem?.kind === "worldbuilding-item" &&
          !item.readOnly &&
          !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-worldbuilding-item",
          bookId,
          categoryId,
          itemId,
          anchorId: target.longTreeItem!.id,
          position
        }),
        options.onReorderCreationNode
      );
    }

    if (node.longCharacterGroup) {
      const groupId = node.longCharacterGroup;
      const eligible = siblings.filter(
        (item) => Boolean(item.longCharacterGroup) && !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-character-group",
          bookId,
          groupId,
          anchorId: target.longCharacterGroup!,
          position
        }),
        options.onReorderCreationNode
      );
    }

    if (node.longTreeItem?.kind === "character" && node.longTreeItem.parentId) {
      const { id: characterId, parentId: groupId } = node.longTreeItem;
      const eligible = siblings.filter(
        (item) => item.longTreeItem?.kind === "character" && !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-character",
          bookId,
          groupId,
          characterId,
          anchorId: target.longTreeItem!.id,
          position
        }),
        options.onReorderCreationNode
      );
    }

    const volumeId = longVolumeIdOf(node);
    if (volumeId) {
      if (node.longVolumeHasRecordedChapters) return undefined;
      const eligible = siblings.filter(
        (item) => Boolean(longVolumeIdOf(item)) && !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-volume",
          bookId,
          volumeId,
          anchorId: longVolumeIdOf(target)!,
          position
        }),
        options.onReorderCreationNode,
        (target, position) =>
          !violatesRecordedOrder(
            eligible,
            node.id,
            target.id,
            position,
            (item) => Boolean(item.longVolumeHasRecordedChapters)
          )
      );
    }

    if (
      node.longTreeItem?.kind === "plot-point" &&
      node.longTreeItem.parentId
    ) {
      const { id: plotPointId, parentId: volumeId } = node.longTreeItem;
      const eligible = siblings.filter(
        (item) => item.longTreeItem?.kind === "plot-point" && !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-plot-point",
          bookId,
          volumeId,
          plotPointId,
          anchorId: target.longTreeItem!.id,
          position
        }),
        options.onReorderCreationNode
      );
    }

    if (
      node.longWorkspaceSelection?.root === "draft" &&
      node.longWorkspaceSelection.chapterCardId &&
      parent?.longDraftVolumeId
    ) {
      if (node.longDraftChapterRecorded) return undefined;
      const chapterCardId = node.longWorkspaceSelection.chapterCardId;
      const volumeId = parent.longDraftVolumeId;
      const eligible = siblings.filter(
        (item) =>
          item.longWorkspaceSelection?.root === "draft" &&
          Boolean(item.longWorkspaceSelection.chapterCardId) &&
          !item.unavailable
      );
      return buildSiblingResolution(
        located,
        eligible,
        (target, position) => ({
          kind: "long-draft-chapter",
          bookId,
          volumeId,
          chapterCardId,
          anchorId: target.longWorkspaceSelection!.chapterCardId!,
          position
        }),
        options.onReorderCreationNode,
        (target, position) =>
          !violatesRecordedOrder(
            eligible,
            node.id,
            target.id,
            position,
            (item) => Boolean(item.longDraftChapterRecorded)
          )
      );
    }

    return undefined;
  }

  return undefined;
}
