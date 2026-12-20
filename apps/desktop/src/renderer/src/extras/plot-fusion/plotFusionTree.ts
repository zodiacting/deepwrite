import {
  resolveEffectivePlotNodeIds,
  FUSION_IDEA_LIMITS as limits,
  type PlotFusionBlock,
  type PlotFusionSession,
  type PlotTreeNode
} from "@maomaoxiezuo/contracts/renderer";
import type { IncubatorSeed } from "../../composables/fusionIncubatorContext";
import { t } from "./messages";

type Tree = PlotTreeNode[];
type Parent = string | null;
export type TreeMove =
  "up" | "down" | "indent" | "outdent" | "remove" | { target: string };

function childrenByParent(tree: Tree) {
  const groups = new Map<Parent, Tree>();
  for (const n of tree) {
    if (!groups.has(n.parentId)) groups.set(n.parentId, []);
    groups.get(n.parentId)!.push(n);
  }
  for (const group of groups.values()) group.sort((a, b) => a.order - b.order);
  return groups;
}

// Iterative traversal also handles the schema's deepest (2,048-node) chain.
function flatten(groups: Map<Parent, Tree>) {
  const rows: {
    node: PlotTreeNode;
    number: string;
    depth: number;
    first: boolean;
    last: boolean;
  }[] = [];
  const stack = [{ parent: null as Parent, prefix: "", depth: 0, index: 0 }];
  while (stack.length) {
    const frame = stack.at(-1)!;
    const siblings = groups.get(frame.parent);
    const node = siblings?.[frame.index];
    if (!node) {
      stack.pop();
      continue;
    }
    const number = `${frame.prefix}${++frame.index}`;
    rows.push({
      node,
      number,
      depth: frame.depth,
      first: frame.index === 1,
      last: frame.index === siblings!.length
    });
    stack.push({
      parent: node.nodeId,
      prefix: `${number}.`,
      depth: frame.depth + 1,
      index: 0
    });
  }
  return rows;
}
export const treeRows = (tree: Tree) => flatten(childrenByParent(tree));

export function moveNode(tree: Tree, id: string, action: TreeMove): Tree {
  const groups = childrenByParent(tree);
  const node = tree.find((n) => n.nodeId === id);
  if (!node) return tree;
  const siblings = groups.get(node.parentId)!;
  const index = siblings.indexOf(node);
  let parent = node.parentId;
  let position = index;
  if (action === "remove") {
    // Remove only the chosen node, promoting its children in place.
    siblings.splice(index, 1, ...(groups.get(id) ?? []));
    groups.delete(id);
  } else {
    if (action === "up" || action === "down") {
      position += action === "up" ? -1 : 1;
      if (!siblings[position]) return tree;
    } else if (action === "indent") {
      const previous = siblings[index - 1];
      if (!previous) return tree;
      parent = previous.nodeId;
      position = groups.get(parent)?.length ?? 0;
    } else if (action === "outdent") {
      const ancestor = tree.find((n) => n.nodeId === parent);
      if (!ancestor) return tree;
      parent = ancestor.parentId;
      position = groups.get(parent)!.indexOf(ancestor) + 1;
    } else {
      const byId = new Map(tree.map((n) => [n.nodeId, n]));
      const target = byId.get(action.target);
      if (!target) return tree;
      for (
        let cursor: PlotTreeNode | undefined = target;
        cursor;
        cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined
      )
        if (cursor.nodeId === id) return tree;
      parent = target.parentId;
      position = groups.get(parent)!.indexOf(target);
    }
    siblings.splice(index, 1);
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent)!.splice(position, 0, node);
  }
  for (const [parentId, group] of groups)
    groups.set(
      parentId,
      group.map((n, order) => ({ ...n, parentId, order }))
    );
  return flatten(groups).map((row) => row.node);
}

export function editNode(
  tree: Tree,
  id: string,
  patch: Partial<
    Omit<PlotTreeNode, "nodeId" | "parentId" | "blockId" | "order">
  >
): Tree {
  const selected = tree.find((n) => n.nodeId === id);
  const exclusive =
    selected &&
    (patch.enabled === true || patch.relation === "alt_branch") &&
    (patch.enabled ?? selected.enabled) &&
    (patch.relation ?? selected.relation) === "alt_branch";
  return tree.map((n) =>
    n.nodeId === id
      ? { ...n, ...patch }
      : exclusive &&
          n.parentId === selected.parentId &&
          n.relation === "alt_branch"
        ? {
            ...n,
            enabled: false,
            ...(patch.styleAnchor ? { styleAnchor: false } : {})
          }
        : patch.styleAnchor && n.styleAnchor
          ? { ...n, styleAnchor: false }
          : n
  );
}
export function addBlock(s: PlotFusionSession, block: PlotFusionBlock) {
  if (s.tree.length >= 2048) throw new Error(t("treeLimit"));
  const node: PlotTreeNode = {
    nodeId: crypto.randomUUID(),
    blockId: block.blockId,
    parentId: null,
    order: s.tree.reduce(
      (next, n) => (n.parentId === null ? Math.max(next, n.order + 1) : next),
      0
    ),
    relation: "sequence",
    enabled: true,
    rawTextOverride: "inherit",
    styleAnchor: false,
    instruction: ""
  };
  return {
    tree: [...s.tree, node],
    blocks: { ...s.blocks, [block.blockId]: s.blocks[block.blockId] ?? block }
  };
}
export function sourceLabel({ sourceRef: r }: PlotFusionBlock) {
  const book =
    r.kind === "saved"
      ? r.sourceName
      : r.kind === "long"
        ? r.bookTitle
        : r.kind === "decomposition"
          ? r.jobName
          : r.kind === "reference"
            ? r.bookTitle
            : r.title;
  return `${book} · ${r.chapterLabel}`;
}
export function incubatorSeed(
  s: PlotFusionSession,
  reply: string
): IncubatorSeed {
  const effective = resolveEffectivePlotNodeIds(s.tree);
  const elements = treeRows(s.tree)
    .filter(({ node }) => effective.has(node.nodeId))
    .map(({ node, number }) => {
      const block = s.blocks[node.blockId]!;
      return `${number} ${t(node.relation)} · ${block.title}${node.instruction ? `：${node.instruction}` : ""}`;
    })
    .join("\n");
  // The incubator has bounded fields; never lose the end of a draft silently.
  if (
    reply.length > limits.arc ||
    elements.length > limits.elements ||
    s.title.length > limits.title
  )
    throw new Error(t("seedLimit"));
  return {
    title: s.title,
    elements,
    ...(reply.length <= limits.synopsis ? { synopsis: reply } : { arc: reply })
  };
}
