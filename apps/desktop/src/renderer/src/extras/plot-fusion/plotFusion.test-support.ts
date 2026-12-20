import {
  PlotFusionSessionSchema,
  type PlotFusionCommittedTurn,
  type PlotFusionSession,
  type PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import { addBlock } from "./plotFusionTree";
export const hash = "a".repeat(64);
export const raw = "这段原文不应该出现在气泡中".repeat(200);
export function block(blockId: string): PlotFusionBlock {
  return {
    blockId,
    sourceRef: {
      kind: "paste",
      pasteId: blockId,
      title: blockId,
      chapterLabel: "序章",
      text: raw
    },
    title: blockId,
    summary: "渡河",
    charCount: raw.length,
    estimatedTokens: raw.length
  };
}
export function session(id = "alpha", ids: string[] = []): PlotFusionSession {
  const now = "2026-12-18T10:00:00.000Z";
  const s = PlotFusionSessionSchema.parse({
    schemaVersion: 1,
    sessionId: id,
    title: id,
    createdAt: now,
    updatedAt: now,
    blocks: {},
    tree: [],
    treeVersion: 0,
    turns: [],
    corpusRootHash: null
  });
  for (const key of ids) Object.assign(s, addBlock(s, block(key)));
  return s;
}
export function turn(id = "alpha"): PlotFusionCommittedTurn {
  return {
    contextGeneration: 0,
    turnId: `t-${id}`,
    runId: `${id}-run`,
    createdAt: "2026-12-18T10:00:00.000Z",
    userDisplayText: "融合指令",
    wireTokens: raw.length * 2,
    assistantContent: "她划船去寻失踪的哥哥。",
    injectedBlocks: [],
    treeHash: hash,
    treeVersion: 2,
    corpusRootHash: hash,
    rebuiltContext: false,
    uiBadge: {
      blockCount: 2,
      rawTextBlockCount: 1,
      rawTextChars: raw.length,
      addedBlockIds: [],
      treeVersion: 2,
      treeChanged: true,
      rebuiltContext: false,
      profilePromptChanged: false,
      cacheRetention: "long"
    },
    usage: {
      cacheReadTokens: 42300,
      inputTokens: 1200,
      outputTokens: 1800,
      cacheWriteTokens: 0,
      requests: 1
    }
  };
}
