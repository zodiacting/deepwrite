import { createHash } from "node:crypto";
import type {
  BookPlotFusionBookRef,
  BookPlotFusionRunPayload,
  BookPlotFusionState,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts";
import {
  plotFusionSourceId,
  plotFusionSourceTitle,
  resolvePlotFusionMainSourceId
} from "@maomaoxiezuo/contracts";
import { safeFusionWireText } from "../../extras/agents/plot-fusion/wire";
import { uniqueSourceText } from "../../extras/agents/plot-fusion/wire-coverage";
import type { PlotFusionSourceReader } from "../../extras/agents/plot-fusion/source-reader";

type Preview = Awaited<ReturnType<PlotFusionSourceReader["previewBlock"]>>;
type SentBlock = {
  fingerprint: string;
  rawCharacters: number;
  rendered: string;
};

export interface SessionFusionPrefixState {
  generation: number;
  scopeKey: string;
  sentManifest: ReadonlyMap<string, SentBlock>;
  corpusRootHash: string;
  lastSentTreeHash?: string;
}

export interface PlanBookPlotFusionPrefixInput {
  book: BookPlotFusionBookRef;
  state: BookPlotFusionState;
  scopeKey: string;
  targetIds: ReadonlySet<string>;
  focusedNodeIds?: readonly string[];
  fusionView: boolean;
  budgetTokens: number;
  previous?: SessionFusionPrefixState;
  previewBlock(block: PlotFusionBlock): Promise<Preview>;
}

export interface PlannedBookPlotFusionPrefix {
  payload: BookPlotFusionRunPayload;
  nextState: SessionFusionPrefixState;
  sourceBlockIds: readonly string[];
}

function digest(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function descendants(
  nodes: BookPlotFusionState["tree"],
  roots: ReadonlySet<string>
): Set<string> {
  const result = new Set(roots);
  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      if (
        node.parentId &&
        result.has(node.parentId) &&
        !result.has(node.nodeId)
      ) {
        result.add(node.nodeId);
        changed = true;
      }
    }
  }
  return result;
}

function selectNodes(input: PlanBookPlotFusionPrefixInput) {
  const { state } = input;
  const enabled = state.tree.filter((node) => node.enabled);
  const anchors = enabled.filter((node) => node.styleAnchor);
  const validFocusIds = new Set(
    (input.focusedNodeIds ?? []).filter((id) =>
      enabled.some((node) => node.nodeId === id)
    )
  );
  const hasAnyBinding = enabled.some((node) => node.targetLinks.length > 0);
  const bound = enabled.filter((node) =>
    node.targetLinks.some((link) => input.targetIds.has(link.targetId))
  );
  const shortOrScript = input.book.projectType !== "long";
  const allRawEstimate = enabled.reduce((sum, node) => {
    const block = state.blocks[node.blockId];
    const rawEnabled =
      node.rawTextOverride === "force_on" ||
      (node.rawTextOverride === "inherit" && state.includeRawText);
    return sum + (rawEnabled && block ? block.estimatedTokens : 0);
  }, 0);
  const preferWholeBook =
    shortOrScript && allRawEstimate <= input.budgetTokens * 0.45;

  if (input.fusionView) {
    const activeIds = validFocusIds.size
      ? descendants(enabled, validFocusIds)
      : new Set(bound.map((node) => node.nodeId));
    const focusNodes = enabled.filter((node) => activeIds.has(node.nodeId));
    for (const node of focusNodes) {
      const siblings = enabled
        .filter((candidate) => candidate.parentId === node.parentId)
        .sort((left, right) => left.order - right.order);
      const index = siblings.findIndex(
        (candidate) => candidate.nodeId === node.nodeId
      );
      for (const neighbor of [siblings[index - 1], siblings[index + 1]])
        if (neighbor) activeIds.add(neighbor.nodeId);
    }
    for (const anchor of anchors) activeIds.add(anchor.nodeId);
    return enabled.filter((node) => activeIds.has(node.nodeId));
  }

  if (!hasAnyBinding || bound.length === 0 || preferWholeBook) {
    return enabled;
  }

  const activeIds = new Set(bound.map((node) => node.nodeId));
  for (const node of bound) {
    const siblings = enabled
      .filter((candidate) => candidate.parentId === node.parentId)
      .sort((left, right) => left.order - right.order);
    const index = siblings.findIndex(
      (candidate) => candidate.nodeId === node.nodeId
    );
    for (const neighbor of [siblings[index - 1], siblings[index + 1]]) {
      if (neighbor) activeIds.add(neighbor.nodeId);
    }
  }
  for (const anchor of anchors) activeIds.add(anchor.nodeId);
  return enabled.filter((node) => activeIds.has(node.nodeId));
}

function blockFingerprint(
  block: PlotFusionBlock,
  node: BookPlotFusionState["tree"][number],
  raw: boolean,
  rawContentHash?: string
): string {
  return digest(
    JSON.stringify([
      block.title,
      block.summary,
      node.relation,
      node.instruction,
      node.styleAnchor,
      raw,
      raw ? block.sourceRef : null,
      raw ? rawContentHash : null
    ])
  );
}

function treeMessage(state: BookPlotFusionState, generation: number): string {
  const tree = state.tree.map((node) => {
    const block = state.blocks[node.blockId];
    if (!block) throw new Error("剧情树引用的剧情块不存在，请重新载入。");
    const blockSourceId = plotFusionSourceId(block.sourceRef);
    const scopeLink = node.targetLinks.find(
      (link) => link.kind === "long_volume" || link.kind === "script_season"
    );
    const mainSourceId = resolvePlotFusionMainSourceId(
      state,
      scopeLink
        ? {
            kind: scopeLink.kind as "long_volume" | "script_season",
            id: scopeLink.targetId
          }
        : undefined
    );
    return {
      nodeId: node.nodeId,
      blockId: node.blockId,
      parentId: node.parentId,
      order: node.order,
      relation: node.relation,
      enabled: node.enabled,
      styleAnchor: node.styleAnchor,
      instruction: node.instruction,
      targetLinks: node.targetLinks,
      source: {
        sourceId: blockSourceId,
        title: plotFusionSourceTitle(block.sourceRef),
        chapterLabel: block.sourceRef.chapterLabel,
        role: mainSourceId === blockSourceId ? "main" : "supporting"
      }
    };
  });
  return `<plot_tree_state generation="${generation}">\n${safeFusionWireText(
    JSON.stringify(tree)
  )}\n</plot_tree_state>`;
}

export async function planBookPlotFusionPrefix(
  input: PlanBookPlotFusionPrefixInput
): Promise<PlannedBookPlotFusionPrefix> {
  const selectedNodes = selectNodes(input);
  const focus = new Set(input.focusedNodeIds);
  const linkNodeIds = selectedNodes
    .filter((node) =>
      focus.size
        ? focus.has(node.nodeId)
        : node.targetLinks.some(
            (link) =>
              link.relation !== "style" &&
              link.relation !== "contrast" &&
              input.targetIds.has(link.targetId)
          )
    )
    .map((node) => node.nodeId);
  const selected = selectedNodes.flatMap((node) => {
    const block = input.state.blocks[node.blockId];
    if (!block) throw new Error("剧情树引用的剧情块不存在，请重新载入。");
    return [{ node, block }];
  });
  const rawWanted = (node: (typeof selected)[number]["node"]) =>
    node.rawTextOverride === "force_on" ||
    (node.rawTextOverride === "inherit" && input.state.includeRawText);
  const priorityOrder = [...selected].sort(
    (left, right) =>
      Number(right.node.styleAnchor) - Number(left.node.styleAnchor) ||
      Number(right.node.relation === "fusion_group") -
        Number(left.node.relation === "fusion_group") ||
      left.node.order - right.node.order
  );
  let remainingRawTokens = Math.max(0, Math.floor(input.budgetTokens * 0.7));
  const rawIds = new Set<string>();
  let downgraded = false;
  for (const { node, block } of priorityOrder) {
    if (!rawWanted(node)) continue;
    const rawTokens = Math.max(1, Math.ceil(block.charCount / 3));
    if (rawTokens <= remainingRawTokens) {
      rawIds.add(node.nodeId);
      remainingRawTokens -= rawTokens;
    } else {
      downgraded = true;
    }
  }

  const renderedByNode = new Map<string, SentBlock>();
  const coverage = new Map<string, [number, number][]>();
  for (const { node, block } of selected) {
    const raw = rawIds.has(node.nodeId);
    let uniqueText = "";
    let rawCharacters = 0;
    let rawContentHash: string | undefined;
    if (raw) {
      const preview = await input.previewBlock(block);
      const unique = uniqueSourceText(block, preview, coverage);
      uniqueText = unique.text;
      rawCharacters = unique.charCount;
      rawContentHash = preview.contentHash;
    }
    const scopeLink = node.targetLinks.find(
      (link) => link.kind === "long_volume" || link.kind === "script_season"
    );
    const mainSourceId = resolvePlotFusionMainSourceId(
      input.state,
      scopeLink
        ? {
            kind: scopeLink.kind as "long_volume" | "script_season",
            id: scopeLink.targetId
          }
        : undefined
    );
    const sourceRole =
      mainSourceId === plotFusionSourceId(block.sourceRef) ? "主书" : "配书";
    const content = [
      `【${safeFusionWireText(block.title)} · ${block.blockId}】`,
      `来源：${safeFusionWireText(plotFusionSourceTitle(block.sourceRef))} · ${safeFusionWireText(block.sourceRef.chapterLabel)}`,
      `来源角色：${sourceRole}`,
      `梗概：${safeFusionWireText(block.summary)}`,
      node.instruction
        ? `编排指示：${safeFusionWireText(node.instruction)}`
        : "",
      node.styleAnchor ? "文风基准：是" : "",
      raw ? `核验原文：\n${safeFusionWireText(uniqueText)}` : "原文策略：仅梗概"
    ]
      .filter(Boolean)
      .join("\n");
    renderedByNode.set(node.nodeId, {
      fingerprint: blockFingerprint(block, node, raw, rawContentHash),
      rawCharacters,
      rendered: content
    });
  }

  const previous = input.previous;
  const nextSelection = new Map<string, SentBlock>();
  for (const { node } of selected) {
    const rendered = renderedByNode.get(node.nodeId);
    if (rendered) nextSelection.set(node.blockId, rendered);
  }
  const scopeChanged =
    previous !== undefined && previous.scopeKey !== input.scopeKey;
  const changedExisting = [...nextSelection].some(([id, next]) => {
    const sent = previous?.sentManifest.get(id);
    return sent !== undefined && sent.fingerprint !== next.fingerprint;
  });
  const staleCharacters = [...(previous?.sentManifest ?? [])].reduce(
    (sum, [id, sent]) => sum + (nextSelection.has(id) ? 0 : sent.rawCharacters),
    0
  );
  const oldCharacters = [...(previous?.sentManifest.values() ?? [])].reduce(
    (sum, sent) => sum + sent.rawCharacters,
    0
  );
  const staleRatio = oldCharacters === 0 ? 0 : staleCharacters / oldCharacters;
  const rotate =
    previous === undefined ||
    scopeChanged ||
    changedExisting ||
    staleRatio > 0.35;
  const generation = previous ? previous.generation + Number(rotate) : 0;
  const sentManifest = rotate
    ? new Map(nextSelection)
    : new Map(previous!.sentManifest);
  if (!rotate) {
    for (const [id, block] of nextSelection) {
      if (!sentManifest.has(id)) sentManifest.set(id, block);
    }
  }
  const appended = rotate
    ? [...sentManifest.values()]
    : [...nextSelection].flatMap(([id, block]) =>
        previous?.sentManifest.has(id) ? [] : [block]
      );
  const renderedCorpus = appended.map(({ rendered }) => rendered).join("\n\n");
  const corpusRootHash = rotate
    ? digest(renderedCorpus || JSON.stringify([input.scopeKey, generation]))
    : previous!.corpusRootHash;
  const corpusMode: BookPlotFusionRunPayload["corpusMode"] = rotate
    ? "base"
    : appended.length
      ? "append"
      : "none";
  const corpusMessage =
    corpusMode === "base"
      ? `<fusion_source_corpus generation="${generation}" pack_hash="${corpusRootHash}">\n${renderedCorpus || "（本代次没有启用的热原文；此前代次语料已失效。）"}\n</fusion_source_corpus>`
      : appended.length
        ? `<corpus_append generation="${generation}" pack_hash="${corpusRootHash}">\n${renderedCorpus}\n</corpus_append>`
        : undefined;
  const tree = treeMessage(input.state, generation);
  const treeHash = digest(tree);
  const treeChanged = rotate || previous?.lastSentTreeHash !== treeHash;
  const warning = downgraded
    ? "部分原文超过当前热前缀预算，已保留完整梗概并降级为按需冷读；可通过 read_fusion_source_block 读取核验原文。"
    : undefined;
  const payload: BookPlotFusionRunPayload = {
    book: input.book,
    generation,
    scopeKey: input.scopeKey,
    activeNodeIds: selectedNodes.map(({ nodeId }) => nodeId),
    linkNodeIds,
    corpusRootHash,
    corpusMode,
    ...(corpusMessage ? { corpusMessage } : {}),
    treeHash,
    ...(treeChanged ? { treeMessage: tree } : {}),
    ...(warning ? { warning } : {}),
    cacheRetention: input.state.cacheRetention
  };
  return {
    payload,
    nextState: {
      generation,
      scopeKey: input.scopeKey,
      sentManifest,
      corpusRootHash,
      lastSentTreeHash: treeHash
    },
    sourceBlockIds: Object.keys(input.state.blocks)
  };
}
