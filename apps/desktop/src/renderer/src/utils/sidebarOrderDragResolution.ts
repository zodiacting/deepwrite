import type {
  CatalogResourceNodeActionPayload,
  CreationTreeReorderPayload,
  ResourceDomain,
  ResourceTreeNode,
  ResourceTreeSection
} from "../types/workspace";

export interface SidebarOrderDragResolution {
  findTarget: (id: string) => ResourceTreeNode | undefined;
  canDrop: (target: ResourceTreeNode, position: "before" | "after") => boolean;
  drop: (target: ResourceTreeNode, position: "before" | "after") => void;
}

export interface SidebarOrderDragOptions {
  sections: readonly ResourceTreeSection[];
  pinnedNodes?: readonly ResourceTreeNode[] | undefined;
  domainForPinnedNode?:
    ((node: ResourceTreeNode) => ResourceDomain) | undefined;
  longTreeActionsDisabled?: boolean | undefined;
  onReorderLibrary: (payload: CatalogResourceNodeActionPayload) => void;
  onReorderCreationNode: (payload: CreationTreeReorderPayload) => void;
}

interface LocatedSidebarNode {
  node: ResourceTreeNode;
  siblings: readonly ResourceTreeNode[];
  parent?: ResourceTreeNode | undefined;
  domain: ResourceDomain;
  bookId?: string | undefined;
  isPinnedRoot: boolean;
}

function owningBookId(node: ResourceTreeNode): string | undefined {
  if (node.catalogNodeType === "book") return node.id;
  if (node.catalogNodeType === "long-book") return node.longBookId;
  return undefined;
}

function findInTree(
  nodes: readonly ResourceTreeNode[],
  targetId: string,
  domainForNode: (
    node: ResourceTreeNode,
    topRoot: ResourceTreeNode
  ) => ResourceDomain,
  parent?: ResourceTreeNode,
  inheritedBookId?: string,
  topRoot?: ResourceTreeNode,
  pinnedRootLayer = false
): LocatedSidebarNode | undefined {
  for (const node of nodes) {
    const root = topRoot ?? node;
    const bookId = owningBookId(node) ?? inheritedBookId;
    const domain = domainForNode(node, root);
    if (node.id === targetId) {
      return {
        node,
        siblings: nodes,
        parent,
        domain,
        bookId,
        isPinnedRoot: pinnedRootLayer
      };
    }
    if (node.children?.length) {
      const found = findInTree(
        node.children,
        targetId,
        domainForNode,
        node,
        bookId,
        root,
        false
      );
      if (found) return found;
    }
  }
  return undefined;
}

export function locateSidebarNode(
  id: string,
  options: SidebarOrderDragOptions
): LocatedSidebarNode | undefined {
  if (options.pinnedNodes?.length) {
    const pinnedMatch = findInTree(
      options.pinnedNodes,
      id,
      (node, topRoot) =>
        options.domainForPinnedNode?.(topRoot) ??
        options.domainForPinnedNode?.(node) ??
        "creation",
      undefined,
      undefined,
      undefined,
      true
    );
    if (pinnedMatch) return pinnedMatch;
  }
  for (const section of options.sections) {
    const match = findInTree(
      section.nodes,
      id,
      () => section.id,
      undefined,
      undefined,
      undefined,
      false
    );
    if (match) return match;
  }
  return undefined;
}

export function isNoOpMove(
  list: readonly ResourceTreeNode[],
  sourceId: string,
  targetId: string,
  position: "before" | "after"
): boolean {
  const sourceIndex = list.findIndex((item) => item.id === sourceId);
  const targetIndex = list.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
    return true;
  }
  return (
    (position === "before" && sourceIndex + 1 === targetIndex) ||
    (position === "after" && targetIndex + 1 === sourceIndex)
  );
}

function recordedSlots(
  list: readonly ResourceTreeNode[],
  isRecorded: (node: ResourceTreeNode) => boolean
): Map<string, string> {
  const slots = new Map<string, string>();
  let gap = 0;
  list.forEach((item, index) => {
    if (isRecorded(item)) {
      gap += 1;
      slots.set(item.id, `recorded:${index}`);
    } else {
      slots.set(item.id, `gap:${gap}`);
    }
  });
  return slots;
}

export function violatesRecordedOrder(
  list: readonly ResourceTreeNode[],
  sourceId: string,
  targetId: string,
  position: "before" | "after",
  isRecorded: (node: ResourceTreeNode) => boolean
): boolean {
  if (!list.some(isRecorded)) return false;
  const sourceIndex = list.findIndex((item) => item.id === sourceId);
  if (sourceIndex < 0) return true;
  const reordered = list.filter((item) => item.id !== sourceId);
  const anchorIndex = reordered.findIndex((item) => item.id === targetId);
  if (anchorIndex < 0) return true;
  reordered.splice(
    anchorIndex + (position === "after" ? 1 : 0),
    0,
    list[sourceIndex]!
  );
  const before = recordedSlots(list, isRecorded);
  const after = recordedSlots(reordered, isRecorded);
  return [...before].some(([id, slot]) => after.get(id) !== slot);
}

export function longVolumeIdOf(node: ResourceTreeNode): string | undefined {
  if (node.longTreeItem?.kind === "volume") return node.longTreeItem.id;
  if (node.longDraftVolumeId) return node.longDraftVolumeId;
  if (node.longWorkspaceSelection?.plotPointVolumeId && !node.longTreeItem) {
    return node.longWorkspaceSelection.plotPointVolumeId;
  }
  return undefined;
}

export function buildSiblingResolution(
  located: LocatedSidebarNode,
  eligible: readonly ResourceTreeNode[],
  buildPayload: (
    target: ResourceTreeNode,
    position: "before" | "after"
  ) => CreationTreeReorderPayload,
  onDrop: (payload: CreationTreeReorderPayload) => void,
  extraCanDrop?: (
    target: ResourceTreeNode,
    position: "before" | "after"
  ) => boolean,
  noOpReference: readonly ResourceTreeNode[] = located.siblings
): SidebarOrderDragResolution | undefined {
  if (eligible.length < 2) return undefined;
  const eligibleIds = new Set(eligible.map((item) => item.id));
  if (!eligibleIds.has(located.node.id)) return undefined;
  return {
    findTarget: (id) =>
      id !== located.node.id && eligibleIds.has(id)
        ? eligible.find((item) => item.id === id)
        : undefined,
    canDrop: (target, position) =>
      !isNoOpMove(noOpReference, located.node.id, target.id, position) &&
      (extraCanDrop ? extraCanDrop(target, position) : true),
    drop: (target, position) => {
      onDrop(buildPayload(target, position));
    }
  };
}
