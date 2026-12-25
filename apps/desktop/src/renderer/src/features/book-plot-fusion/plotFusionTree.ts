import type {
  BookPlotFusionNode,
  BookPlotFusionState,
  BookPlotFusionTargetLink,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import { plotFusionSourceId } from "@maomaoxiezuo/contracts/renderer";

export interface FusionDropTarget {
  parentId: string | null;
  anchorId?: string | undefined;
  placement: "before" | "child" | "after" | "root_end";
}

export function outlineRows(tree: BookPlotFusionNode[]) {
  const children = new Map<string | null, BookPlotFusionNode[]>();
  for (const node of tree) {
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node);
    children.set(node.parentId, siblings);
  }
  const rows: { node: BookPlotFusionNode; depth: number; number: string }[] =
    [];
  function visit(parentId: string | null, prefix: string, depth: number) {
    const siblings = children.get(parentId);
    if (!siblings) return;
    siblings
      .sort((a, b) => a.order - b.order)
      .forEach((node, index) => {
        const number = prefix
          ? `${prefix}.${index + 1}`
          : String(index + 1).padStart(2, "0");
        rows.push({ node, number, depth });
        visit(node.nodeId, number, depth + 1);
      });
  }
  visit(null, "", 0);
  return rows;
}

export function makeNode(
  blockId: string,
  order: number,
  link?: BookPlotFusionTargetLink
): BookPlotFusionNode {
  return {
    nodeId: `fusion_${crypto.randomUUID().replaceAll("-", "")}`,
    blockId,
    parentId: null,
    order,
    relation: "sequence",
    enabled: true,
    rawTextOverride: "inherit",
    styleAnchor: false,
    instruction: "",
    targetLinks: link ? [link] : []
  };
}

export function placeNode(
  tree: BookPlotFusionNode[],
  moving: BookPlotFusionNode,
  target: FusionDropTarget
) {
  const { placement, anchorId } = target;
  const parentId = placement === "root_end" ? null : target.parentId;
  const id = moving.nodeId;
  if (anchorId === id || (placement === "child" && !parentId)) return null;
  const parents = new Map(tree.map((node) => [node.nodeId, node.parentId]));
  const seen = new Set([id]);
  for (let parent = parentId; parent; parent = parents.get(parent) ?? null) {
    if (!parents.has(parent) || seen.has(parent)) return null;
    seen.add(parent);
  }
  const siblings = (parent: string | null) =>
    tree
      .filter((n) => n.parentId === parent && n.nodeId !== id)
      .sort((a, b) => a.order - b.order);
  const next = siblings(parentId);
  let index = next.length;
  if (placement === "before" || placement === "after") {
    const anchor = next.findIndex((n) => n.nodeId === anchorId);
    if (anchor < 0) return null;
    index = anchor + Number(placement === "after");
  }
  // A second drop at the same visual position only locates the node, even after a removal left order gaps.
  if (
    parents.get(id) === parentId &&
    next.filter((node) => node.order < moving.order).length === index
  )
    return null;
  next.splice(index, 0, moving);
  const order = new Map(next.map((n, i) => [n.nodeId, i]));
  if (moving.parentId !== parentId && parents.has(id))
    siblings(moving.parentId).forEach((n, i) => order.set(n.nodeId, i));
  const nodes = parents.has(id) ? tree : [...tree, moving];
  return nodes.map((node) =>
    node.nodeId === id
      ? { ...node, parentId, order: index }
      : order.has(node.nodeId)
        ? { ...node, order: order.get(node.nodeId)! }
        : node
  );
}

// A local author note uses the same immutable text snapshot as a paste.
// This marker only affects display and the initial skeleton, never access.
export const authorEventPrefix = "author_event_";
export function isAuthorEvent(block: PlotFusionBlock) {
  return (
    block.sourceRef.kind === "paste" &&
    block.sourceRef.pasteId.startsWith(authorEventPrefix)
  );
}

export function appendBlocks(
  current: BookPlotFusionState,
  input: readonly PlotFusionBlock[],
  link?: BookPlotFusionTargetLink
) {
  const blocks = { ...current.blocks };
  const tree = [...current.tree];
  const used = new Set(tree.map((n) => n.blockId));
  let mainSourceId = current.mainSourceId;
  let next = tree.reduce(
    (max, node) =>
      node.parentId === null ? Math.max(max, node.order + 1) : max,
    0
  );
  for (const block of input) {
    if (used.has(block.blockId)) continue;
    used.add(block.blockId);
    if (mainSourceId === undefined)
      mainSourceId = isAuthorEvent(block)
        ? null
        : plotFusionSourceId(block.sourceRef);
    blocks[block.blockId] = block;
    tree.push(makeNode(block.blockId, next++, link));
  }
  return tree.length === current.tree.length
    ? null
    : { blocks, tree, mainSourceId };
}

export function withoutBranch(current: BookPlotFusionState, id: string) {
  const removed = new Set([id]);
  for (const { node } of outlineRows(current.tree)) {
    if (node.parentId && removed.has(node.parentId)) removed.add(node.nodeId);
  }
  const tree = current.tree.filter((node) => !removed.has(node.nodeId));
  if (tree.length === current.tree.length) return null;
  const used = new Set(tree.map((node) => node.blockId));
  const blocks = Object.fromEntries(
    Object.entries(current.blocks).filter(([key]) => used.has(key))
  );
  return { tree, blocks };
}
