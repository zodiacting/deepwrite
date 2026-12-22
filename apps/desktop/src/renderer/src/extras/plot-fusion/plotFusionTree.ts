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
export type TreePlacement =
  | { targetNodeId: string; position: "before" | "child" | "after" }
  | { position: "root_end" };
export type TreeMove =
  | "up"
  | "down"
  | "indent"
  | "outdent"
  | "remove"
  | { target: string; position?: "before" | "child" | "after" };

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
    parentNumber?: string;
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
      ...(frame.prefix ? { parentNumber: frame.prefix.slice(0, -1) } : {}),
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
      const placement = action.position ?? "before";
      if (placement === "child") {
        parent = target.nodeId;
        position = groups.get(parent)?.length ?? 0;
      } else {
        parent = target.parentId;
        position =
          groups.get(parent)!.indexOf(target) + (placement === "after" ? 1 : 0);
      }
    }
    siblings.splice(index, 1);
    if (!groups.has(parent)) groups.set(parent, []);
    // Recompute same-parent target index after removing the dragged node.
    if (typeof action === "object" && action.position !== "child") {
      const target = groups
        .get(parent)!
        .findIndex((row) => row.nodeId === action.target);
      position = target + (action.position === "after" ? 1 : 0);
    }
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
export function addBlock(
  s: PlotFusionSession,
  block: PlotFusionBlock,
  placement?: TreePlacement
) {
  if (s.tree.length >= 2048) throw new Error(t("treeLimit"));
  const target =
    placement && "targetNodeId" in placement
      ? s.tree.find((n) => n.nodeId === placement.targetNodeId)
      : undefined;
  const parentId =
    placement?.position === "root_end"
      ? null
      : placement && "targetNodeId" in placement && target
        ? placement.position === "child"
          ? target.nodeId
          : target.parentId
        : null;
  const siblings = s.tree
    .filter((n) => n.parentId === parentId)
    .sort((a, b) => a.order - b.order);
  const targetIndex =
    placement && "targetNodeId" in placement
      ? siblings.findIndex((n) => n.nodeId === placement.targetNodeId)
      : -1;
  const insertAt =
    placement?.position === "root_end" ||
    !target ||
    !placement ||
    !("targetNodeId" in placement)
      ? siblings.length
      : placement.position === "child"
        ? siblings.length
        : targetIndex + (placement.position === "after" ? 1 : 0);
  const node: PlotTreeNode = {
    nodeId: crypto.randomUUID(),
    blockId: block.blockId,
    parentId,
    order: Math.max(0, insertAt),
    relation:
      placement && "targetNodeId" in placement && placement.position === "child"
        ? target?.relation === "fusion_group"
          ? "fusion_group"
          : "sub_arc"
        : "sequence",
    enabled: true,
    // Official reference cards are event cards, not chapter labels. Their
    // ranges already carry the verified event evidence (including every
    // chapter of a cross-chapter event), so adding one must opt that evidence
    // into the next model context by default. The tree still lets the author
    // switch an individual event back to summary-only.
    rawTextOverride:
      block.sourceRef.kind === "reference" ||
      block.sourceRef.kind === "story_block_pack"
        ? "force_on"
        : "inherit",
    styleAnchor: false,
    instruction: ""
  };
  const tree = [...s.tree];
  const shifted = tree.map((existing) =>
    existing.parentId === parentId && existing.order >= node.order
      ? { ...existing, order: existing.order + 1 }
      : existing
  );
  shifted.push(node);
  return {
    tree: shifted,
    blocks: { ...s.blocks, [block.blockId]: s.blocks[block.blockId] ?? block }
  };
}

export function describeBlockChapters(
  block:
    | PlotFusionBlock
    | {
        sourceRef?: PlotFusionBlock["sourceRef"];
        chapterLabel?: string;
        charCount?: number;
      }
) {
  const source = "sourceRef" in block ? block.sourceRef : undefined;
  const rangeFor = (start: number, end: number) =>
    start === end ? `第${start}章` : `第${start}–${end}章`;
  let count = 0;
  let range = "自选片段";
  if (source?.kind === "saved") {
    count = source.endChapterIndex - source.startChapterIndex + 1;
    range = rangeFor(source.startChapterIndex + 1, source.endChapterIndex + 1);
  } else if (source?.kind === "long") {
    count =
      source.endChapterIndex !== undefined &&
      source.startChapterIndex !== undefined
        ? source.endChapterIndex - source.startChapterIndex + 1
        : source.chapterCardIds.length;
    if (
      source.startChapterIndex !== undefined &&
      source.endChapterIndex !== undefined
    )
      range = rangeFor(
        source.startChapterIndex + 1,
        source.endChapterIndex + 1
      );
    else {
      const start = source.chapterLabel.match(/^第(\d+)/u)?.[1];
      range = start
        ? rangeFor(Number(start), Number(start) + count - 1)
        : source.chapterLabel;
    }
  } else if (source?.kind === "decomposition") {
    count = source.endOrder - source.startOrder + 1;
    range = rangeFor(source.startOrder, source.endOrder);
  } else if (source?.kind === "story_block_pack") {
    count = new Set(source.ranges.map((item) => item.chapterId)).size;
    range = source.chapterLabel;
  } else if (source?.kind === "reference") {
    count = new Set(source.ranges.map((item) => item.chapterId)).size;
    range = source.chapterLabel;
    if (!/(?:共|跨)\d+章/u.test(range) && count) range += ` · 共${count}章`;
  } else if (source?.kind === "shelf") {
    count = source.passages.length;
    range = source.chapterLabel;
  } else if (source?.kind === "paste") {
    count = 1;
    range = "自定义片段";
  } else if ("chapterLabel" in block && block.chapterLabel) {
    range = block.chapterLabel;
  }
  const type =
    source?.kind === "story_block_pack"
      ? t(
          source.scopeKind === "single_chapter_full" ||
            source.scopeKind === "cross_chapter_full"
            ? "packFullChapter"
            : source.scopeKind === "excerpt"
              ? "packExcerpt"
              : "packEvent"
        )
      : source?.kind === "paste"
        ? t("blockTypePaste")
        : source?.kind === "shelf"
          ? t("blockTypeShelf")
          : source?.kind === "reference" && source.cardId
            ? t("blockTypeReference")
            : source?.kind === "decomposition"
              ? t("blockTypeDecomposition")
              : count > 1
                ? t("blockTypeSourceRange")
                : t("blockTypeSourceChapter");
  return {
    count,
    chapterCount: count,
    range,
    type,
    chars: block.charCount ?? 0,
    badge:
      source?.kind === "paste" ||
      source?.kind === "reference" ||
      source?.kind === "shelf"
        ? range
        : count
          ? `${range} · 共${count}章`
          : range
  };
}
export function isExcerptBlock(block: Pick<PlotFusionBlock, "sourceRef">) {
  const source = block.sourceRef;
  return (
    source.kind === "shelf" ||
    (source.kind === "story_block_pack" && source.scopeKind === "excerpt") ||
    (source.kind === "reference" &&
      Boolean(source.cardId) &&
      !source.chapterLabel.endsWith(" · 事件原文") &&
      !source.chapterLabel.endsWith(" · 整章全文"))
  );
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
            : r.kind === "story_block_pack"
              ? r.packTitle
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
