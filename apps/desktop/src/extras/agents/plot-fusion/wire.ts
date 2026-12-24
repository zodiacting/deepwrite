import { uniqueSourceText } from "./wire-coverage";
import {
  resolveEffectivePlotNodeIds,
  PlotFusionSourceRefSchema,
  type PlotFusionBlock,
  type PlotFusionCommittedTurn,
  type PlotFusionInjectedBlock,
  type PlotFusionSession,
  type PlotFusionUiBadge
} from "@maomaoxiezuo/contracts";
import { blockIdFor, digest } from "./block-identity";
import { deriveSentCorpusManifest } from "./session-store";
import type { PlotFusionSourceReader } from "./source-reader";

type SelectedBlock = { block: PlotFusionBlock; raw: boolean };
type ProfileCheck = {
  forceRebuild?: boolean;
  draftSummary?: string;
  draftTarget?: import("@maomaoxiezuo/contracts").PlotFusionDraftTarget;
  profilePromptChanged?: boolean;
  manualRebuild?: boolean;
};

function selection(session: PlotFusionSession) {
  const selected = new Map<string, SelectedBlock>();
  const effective = resolveEffectivePlotNodeIds(session.tree);
  const isEffective = (id: string) => effective.has(id);
  for (const node of session.tree) {
    if (!isEffective(node.nodeId)) continue;
    const block = session.blocks[node.blockId];
    if (!block) throw new Error("剧情树引用的剧情块不存在，请重新载入。");
    const parsed = PlotFusionSourceRefSchema.parse(block.sourceRef);
    if (blockIdFor(parsed) !== node.blockId)
      throw new Error("剧情块来源与标识不符，请重新预览并选取。");
    const raw =
      node.rawTextOverride === "force_on" ||
      (node.rawTextOverride === "inherit" && session.includeRawText);
    selected.set(node.blockId, {
      block,
      raw: raw || !!selected.get(node.blockId)?.raw
    });
  }
  return { selected, isEffective };
}

// Source passages must never close the protocol's trusted instruction tags.
export const safeFusionWireText = (text: string) =>
  text.replace(
    /<(?=\/?(?:fusion_source_corpus|corpus_append|plot_tree_state|user_instruction|draft_summary|draft_rewrite_target)\b)/gu,
    "&lt;"
  );
const safe = safeFusionWireText;

function contentHash(
  block: PlotFusionBlock,
  mode: "summary" | "fulltext",
  rawHash?: string
) {
  return digest(
    JSON.stringify([
      block.title,
      block.summary,
      mode,
      mode === "fulltext" ? rawHash : null
    ])
  );
}

export async function buildFusionWire(
  session: PlotFusionSession,
  message: string,
  reader: Pick<PlotFusionSourceReader, "previewBlock">,
  check: ProfileCheck = {}
) {
  const { selected, isEffective } = selection(session);
  const previous = deriveSentCorpusManifest(
    session.turns,
    session.contextGeneration
  );
  const previews = new Map<
    string,
    Awaited<ReturnType<PlotFusionSourceReader["previewBlock"]>>
  >();
  const candidateHashes = new Map<string, string>();
  let removed = [...previous.sentManifest.keys()].some(
    (blockId) => !selected.has(blockId)
  );
  for (const [blockId, item] of selected) {
    const prior = previous.sentManifest.get(blockId);
    const mode = item.raw ? "fulltext" : "summary";
    if (prior?.mode === "fulltext" && mode === "summary") removed = true;
    const { sourceRef } = item.block;
    // A paste's identity includes the exact text digest (verified in selection).
    // A reference summary must still work if the chapter is unavailable.
    let rawHash: string | undefined;
    if (prior && sourceRef.kind === "paste") {
      const text = sourceRef.text;
      rawHash = digest(text);
      previews.set(blockId, {
        block: { ...item.block, charCount: Array.from(text).length },
        text,
        contentHash: rawHash
      });
    } else if (item.raw || (!prior && sourceRef.kind !== "reference")) {
      const preview = await reader.previewBlock({ sourceRef });
      if (preview.block.blockId !== blockId)
        throw new Error("剧情块来源已变化，请重新选取。");
      previews.set(blockId, preview);
      rawHash = preview.contentHash;
    }
    candidateHashes.set(blockId, contentHash(item.block, mode, rawHash));
    // Compare what was actually sent, not a newly granted fulltext scope.
    if (
      prior &&
      prior.contentHash !== contentHash(item.block, prior.mode, rawHash)
    )
      removed = true;
  }
  const autoRebuild = !!check.forceRebuild || removed;
  const contextGeneration = session.contextGeneration + Number(autoRebuild);
  const sentManifest = autoRebuild
    ? new Map<string, PlotFusionInjectedBlock>()
    : new Map(previous.sentManifest);
  const injectedBlocks: PlotFusionInjectedBlock[] = [];
  const additions: string[] = [];
  let rawTextBlockCount = 0;
  let rawTextChars = 0;
  let upgrades = 0;
  const referenceCoverage = new Map<string, [number, number][]>();
  // Reconstruct ranges already injected in this generation before considering
  // new blocks, so a later overlapping source cannot be billed twice.
  for (const blockId of [...selected.keys()].sort()) {
    const { block, raw } = selected.get(blockId)!;
    const prior = sentManifest.get(blockId);
    if (!raw) continue;
    rawTextBlockCount++;
    const preview = previews.get(blockId)!;
    if (prior?.mode === "fulltext")
      rawTextChars += uniqueSourceText(
        block,
        preview,
        referenceCoverage
      ).charCount;
  }
  const establishingCorpusBase = sentManifest.size === 0;
  for (const blockId of [...selected.keys()].sort()) {
    const { block, raw } = selected.get(blockId)!;
    const preview = previews.get(blockId)!;
    const prior = sentManifest.get(blockId);
    if (prior && (!raw || prior.mode === "fulltext")) continue;
    const mode = raw ? "fulltext" : "summary";
    const rawResult = raw
      ? uniqueSourceText(block, preview, referenceCoverage)
      : undefined;
    const rawText = raw ? rawResult!.text : "";
    if (rawResult) rawTextChars += rawResult.charCount;
    if (prior) upgrades++;
    const corpusTag = prior?.corpusTag ?? `B${sentManifest.size + 1}`;
    const body = safe(
      [
        `[BLOCK ${corpusTag}] ${block.title}`,
        `blockId=${blockId}`,
        `梗概：${block.summary}`,
        ...(raw ? [`原文：\n${rawText}`] : [])
      ].join("\n")
    );
    const injected = {
      blockId,
      corpusTag,
      mode,
      contentHash: candidateHashes.get(blockId)!,
      ...(raw ? { rawTextChars: rawResult!.charCount } : {})
    } satisfies PlotFusionInjectedBlock;
    additions.push(body);
    injectedBlocks.push(injected);
    sentManifest.set(blockId, injected);
  }
  const corpus = additions.join("\n\n");
  const corpusRootHash =
    !autoRebuild && session.corpusRootHash && previous.sentManifest.size
      ? session.corpusRootHash
      : digest(JSON.stringify([contextGeneration, corpus]));
  const tree = session.tree.map((node) => {
    const active = isEffective(node.nodeId);
    return {
      nodeId: node.nodeId,
      blockId: node.blockId,
      corpusTag: sentManifest.get(node.blockId)?.corpusTag,
      parentId: node.parentId,
      order: node.order,
      relation: node.relation,
      enabled: active,
      rawTextOverride: node.rawTextOverride,
      mode:
        node.rawTextOverride === "force_on" ||
        (node.rawTextOverride === "inherit" && session.includeRawText)
          ? "fulltext"
          : "summary",
      styleAnchor: active && node.styleAnchor,
      instruction: active ? node.instruction : ""
    };
  });
  const state = safe(JSON.stringify(tree));
  const treeHash = digest(state);
  // A standalone rebuildContext RPC has already advanced the generation.
  // Its first committed turn replaces history without incrementing again.
  const freshGeneration =
    contextGeneration > 0 && previous.lastSentTreeHash === undefined;
  const rebuiltContext = autoRebuild || freshGeneration;
  const treeChanged = rebuiltContext || treeHash !== previous.lastSentTreeHash;
  const treeVersion = session.treeVersion + Number(treeChanged);
  const draftSummary = check.draftSummary ?? session.draftSummary;
  const userWireBlocks: string[] = [];
  const delta: string[] = [];
  if (corpus && establishingCorpusBase)
    userWireBlocks.push(
      `<fusion_source_corpus pack_hash="${corpusRootHash}">\n${corpus}\n</fusion_source_corpus>`
    );
  else if (corpus)
    delta.push(
      `<corpus_append${upgrades === additions.length ? ' mode="fulltext_upgrade"' : ""}>\n${corpus}\n</corpus_append>`
    );
  if (
    (rebuiltContext || previous.lastSentTreeHash === undefined) &&
    draftSummary
  )
    delta.push(`<draft_summary>\n${safe(draftSummary)}\n</draft_summary>`);
  if (check.draftTarget)
    delta.push(
      `<draft_rewrite_target>\n${safe(
        JSON.stringify(check.draftTarget)
      )}\n</draft_rewrite_target>`
    );
  if (treeChanged)
    delta.push(
      `<plot_tree_state version="${treeVersion}">\n${state}\n</plot_tree_state>`
    );
  delta.push(`<user_instruction>\n${safe(message)}\n</user_instruction>`);
  userWireBlocks.push(delta.join("\n\n"));
  const style = session.tree.find(
    (node) => isEffective(node.nodeId) && node.styleAnchor
  );
  const rebuildReason: PlotFusionUiBadge["rebuildReason"] =
    check.manualRebuild || (freshGeneration && !autoRebuild)
      ? "manual"
      : check.profilePromptChanged
        ? "profile"
        : removed
          ? "authorization"
          : undefined;
  return {
    selected,
    autoRebuild,
    fields: {
      contextGeneration,
      corpusRootHash,
      treeVersion,
      treeHash,
      userDisplayText: message,
      userWireBlocks,
      injectedBlocks,
      rebuiltContext,
      hasCorpus: sentManifest.size > 0,
      uiBadge: {
        blockCount: selected.size,
        rawTextBlockCount,
        rawTextChars,
        addedBlockIds: injectedBlocks.map((block) => block.blockId),
        treeVersion,
        treeChanged,
        rebuiltContext,
        profilePromptChanged: !!check.profilePromptChanged,
        ...(rebuildReason ? { rebuildReason } : {}),
        cacheRetention: session.cacheRetention,
        ...(style && session.blocks[style.blockId]
          ? { styleAnchorTitle: session.blocks[style.blockId]!.title }
          : {})
      }
    }
  };
}

export function wireHistory(
  turns: readonly (PlotFusionCommittedTurn & { userWireBlocks: string[] })[],
  contextGeneration = 0
) {
  return turns
    .filter((turn) => turn.contextGeneration === contextGeneration)
    .flatMap((turn) => [
      {
        createdAt: turn.createdAt,
        runId: turn.runId,
        role: "user" as const,
        blocks: turn.userWireBlocks
      },
      {
        createdAt: turn.createdAt,
        runId: turn.runId,
        role: "assistant" as const,
        content: turn.assistantContent
      }
    ]);
}
