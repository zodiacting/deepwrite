import { conversationHistoryJsonBytes } from "../conversation-history-json-size";
import { z } from "zod";
import { TemperatureSchema, ThinkingLevelSchema } from "../models";
import { ExtrasAgentProfileIdSchema } from "./ids";
import { PlotFusionReferenceRangeSchema } from "./plot-fusion-reference";

import {
  StoryBlockMetaSchema,
  StoryBlockPackIdSchema,
  StoryBlockScopeKindSchema
} from "../story-blocks/schema";

export const PlotFusionCacheRetentionSchema = z
  .enum(["long", "short"])
  .default("long");
const id = z.string().min(1).max(256);
export const PlotFusionKeySchema = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,120}$/u)
  .refine(
    (s) =>
      !/^(con|prn|aux|nul|com\d|lpt\d|constructor|prototype|__proto__)$/iu.test(
        s
      )
  );
const count = z.number().int().nonnegative();
const revision = z.number().int().positive();
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const title = z.string().trim().min(1).max(1024);
const chapterLabel = title;
const range = { startChapterIndex: count, endChapterIndex: count };
const source = { sourceId: PlotFusionKeySchema, revision };
export const PlotFusionReferenceSourceRefSchema = z.strictObject({
  kind: z.literal("reference"),
  catalogBookId: id,
  editionId: id,
  bookTitle: title,
  chapterLabel,
  ranges: z.array(PlotFusionReferenceRangeSchema).min(1).max(20000),
  cardId: id.optional(),
  blockRevision: z.number().int().nonnegative().optional()
});
export type PlotFusionReferenceSourceRef = z.infer<
  typeof PlotFusionReferenceSourceRefSchema
>;
export const PlotFusionStoryBlockPackSourceRefSchema = z.strictObject({
  kind: z.literal("story_block_pack"),
  packId: StoryBlockPackIdSchema,
  packRevision: revision,
  blockId: id,
  blockRevision: revision,
  packTitle: title,
  chapterLabel,
  scopeKind: StoryBlockScopeKindSchema,
  ranges: z.array(PlotFusionReferenceRangeSchema).min(1).max(20000)
});
export const PlotFusionSourceRefSchema = z.discriminatedUnion("kind", [
  z
    .strictObject({
      kind: z.literal("saved"),
      ...source,
      sourceName: title,
      fingerprint: hash,
      ...range,
      chapterIds: z.array(id).min(1).max(20000),
      chapterLabel
    })
    .refine(
      (r) => r.endChapterIndex - r.startChapterIndex + 1 === r.chapterIds.length
    ),
  z
    .strictObject({
      kind: z.literal("decomposition"),
      jobId: id,
      jobName: title,
      pointId: id.optional(),
      unitId: id.optional(),
      startOrder: revision,
      endOrder: revision,
      sourceId: PlotFusionKeySchema.optional(),
      chapterLabel
    })
    .refine((r) => !!(r.unitId || r.pointId) && r.startOrder <= r.endOrder),
  z
    .strictObject({
      kind: z.literal("long"),
      bookId: id,
      bookTitle: title,
      bookUpdatedAt: z.string().datetime(),
      chapterCardIds: z.array(id).min(1).max(20000),
      startChapterIndex: count.optional(),
      endChapterIndex: count.optional(),
      chapterLabel
    })
    .refine(
      (r) =>
        r.startChapterIndex === undefined ||
        r.endChapterIndex === undefined ||
        r.startChapterIndex <= r.endChapterIndex
    ),
  PlotFusionReferenceSourceRefSchema,
  PlotFusionStoryBlockPackSourceRefSchema,
  z.strictObject({
    kind: z.literal("shelf"),
    workId: id,
    episodeKey: id,
    title,
    chapterLabel,
    passages: z.array(z.string().max(8192)).max(200)
  }),
  z.strictObject({
    kind: z.literal("paste"),
    pasteId: id,
    title,
    chapterLabel,
    text: z.string().min(1).max(2000000)
  })
]);
export type PlotFusionSourceRef = z.infer<typeof PlotFusionSourceRefSchema>;
const blockId = PlotFusionKeySchema;
const summary = z.string().max(32000);
export const PlotFusionBlockSchema = z.strictObject({
  blockId,
  sourceRef: PlotFusionSourceRefSchema,
  title,
  summary,
  charCount: count,
  estimatedTokens: count,
  meta: StoryBlockMetaSchema.optional()
});
export type PlotFusionBlock = z.infer<typeof PlotFusionBlockSchema>;
export const PlotTreeRelationSchema = z.enum([
  "sequence",
  "sub_arc",
  "parallel_thread",
  "fusion_group",
  "alt_branch",
  "reference"
]);
export const PlotTreeNodeSchema = z.strictObject({
  nodeId: id,
  blockId,
  parentId: id.nullable(),
  order: count,
  relation: PlotTreeRelationSchema,
  enabled: z.boolean(),
  rawTextOverride: z.enum(["inherit", "force_on", "force_off"]),
  styleAnchor: z.boolean(),
  instruction: z.string().max(8000)
});
export type PlotTreeNode = z.infer<typeof PlotTreeNodeSchema>;
// Resolve in sibling display order. Unreachable nodes (including cycles) stay off.
export function resolveEffectivePlotNodeIds(nodes: readonly PlotTreeNode[]) {
  const children = new Map<string | null, PlotTreeNode[]>();
  for (const node of nodes) {
    if (!node.enabled) continue;
    const group = children.get(node.parentId) ?? [];
    group.push(node);
    children.set(node.parentId, group);
  }
  const effective = new Set<string>();
  const stack: (string | null)[] = [null];
  while (stack.length) {
    const group = children.get(stack.pop()!) ?? [];
    let hasBranch = false;
    for (const node of group.sort((a, b) => a.order - b.order)) {
      if (effective.has(node.nodeId)) continue;
      if (node.relation === "alt_branch") {
        if (hasBranch) continue;
        hasBranch = true;
      }
      effective.add(node.nodeId);
      stack.push(node.nodeId);
    }
  }
  return effective;
}
export const PlotFusionInjectedBlockSchema = z.object({
  blockId,
  corpusTag: z.string().regex(/^B[1-9]\d*$/u),
  mode: z.enum(["summary", "fulltext"]),
  contentHash: hash,
  rawTextChars: count.optional()
});
export type PlotFusionInjectedBlock = z.infer<
  typeof PlotFusionInjectedBlockSchema
>;
export const PlotFusionTurnUsageSchema = z.object({
  inputTokens: count,
  outputTokens: count,
  cacheReadTokens: count,
  cacheWriteTokens: count,
  requests: count
});
export type PlotFusionTurnUsage = z.infer<typeof PlotFusionTurnUsageSchema>;
export const PlotFusionUiBadgeSchema = z.object({
  blockCount: count,
  rawTextBlockCount: count,
  rawTextChars: count,
  addedBlockIds: z.array(blockId),
  treeVersion: count,
  treeChanged: z.boolean(),
  rebuiltContext: z.boolean(),
  profilePromptChanged: z.boolean().default(false),
  rebuildReason: z
    .enum(["manual", "authorization", "content", "profile"])
    .optional(),
  cacheRetention: PlotFusionCacheRetentionSchema,
  styleAnchorTitle: title.optional()
});
export type PlotFusionUiBadge = z.infer<typeof PlotFusionUiBadgeSchema>;
const createdAt = z.string().datetime();
const wireBlocks = z.array(z.string().min(1).max(2_000_000)).min(1).max(2);
export const PlotFusionCommittedTurnSchema = z.object({
  contextGeneration: count.default(0),
  turnId: id,
  runId: id,
  createdAt,
  userDisplayText: z.string().min(1),
  uiBadge: PlotFusionUiBadgeSchema,
  wireTokens: count.optional(),
  draftTargetSnapshot: z
    .strictObject({
      sessionId: PlotFusionKeySchema,
      draftId: id,
      version: revision,
      start: count,
      end: count,
      targetHash: hash,
      turnId: id
    })
    .optional(),
  assistantContent: z
    .string()
    .max(2_000_000)
    .refine((s) => !!s.trim()),
  injectedBlocks: z.array(PlotFusionInjectedBlockSchema),
  treeHash: hash,
  treeVersion: count,
  corpusRootHash: hash,
  usage: PlotFusionTurnUsageSchema.optional(),
  rebuiltContext: z.boolean()
});
export type PlotFusionCommittedTurn = z.infer<
  typeof PlotFusionCommittedTurnSchema
>;
const sessionId = PlotFusionKeySchema;
const metadata = {
  title,
  modelId: id.optional(),
  thinkingLevel: ThinkingLevelSchema.optional(),
  temperature: TemperatureSchema.optional(),
  cacheRetention: PlotFusionCacheRetentionSchema
};
const timestamps = { sessionId, createdAt, updatedAt: createdAt };
export const PlotFusionSessionSummarySchema = z.object({
  ...timestamps,
  ...metadata,
  turnCount: count,
  blockCount: count
});
export type PlotFusionSessionSummary = z.infer<
  typeof PlotFusionSessionSummarySchema
>;
export const PlotFusionDraftRevisionSchema = z.strictObject({
  draftId: id,
  parentDraftId: id.nullable(),
  version: z.number().int().positive(),
  title,
  content: z.string().max(2_000_000),
  createdAt,
  sourceTurnId: id.optional(),
  treeVersion: count
});
export type PlotFusionDraftRevision = z.infer<
  typeof PlotFusionDraftRevisionSchema
>;
const selection = {
  blocks: z
    .record(blockId, PlotFusionBlockSchema)
    .refine(
      (blocks) => Object.keys(blocks).length <= 256,
      "剧情块最多 256 个。"
    ),
  tree: z.array(PlotTreeNodeSchema).max(2048),
  includeRawText: z.boolean().default(false)
};
export const MAX_PLOT_FUSION_TURNS = 400;
export const MAX_PLOT_FUSION_SESSION_BYTES = 24 * 1024 * 1024;
export const MAX_PLOT_FUSION_SLICE_BYTES = 8 * 1024 * 1024;
// Bound aggregate input before Zod clones arrays of individually valid large records.
function withinBytes(limit: number, message: string) {
  return z
    .unknown()
    .refine(
      (value) => conversationHistoryJsonBytes(value, limit) <= limit,
      message
    );
}
export const PlotFusionPatchSchema = withinBytes(
  MAX_PLOT_FUSION_SESSION_BYTES,
  "融梗修改超过 24 MiB。"
).pipe(
  z
    .strictObject({
      ...metadata,
      ...selection,
      drafts: z.array(PlotFusionDraftRevisionSchema).max(60),
      activeDraftId: id.nullable(),
      cacheRetention: PlotFusionCacheRetentionSchema.removeDefault(),
      includeRawText: z.boolean()
    })
    .partial()
);
export type PlotFusionPatch = z.infer<typeof PlotFusionPatchSchema>;
export const PlotFusionDraftTargetSchema = z
  .strictObject({
    draftId: id,
    start: count,
    end: count,
    text: z.string().min(1).max(200000),
    before: z.string().max(200000),
    after: z.string().max(200000)
  })
  .refine((target) => target.start <= target.end);
export type PlotFusionDraftTarget = z.infer<typeof PlotFusionDraftTargetSchema>;

export const PlotFusionSessionSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    ...timestamps,
    ...metadata,
    ...selection,
    corpusRootHash: hash.nullable(),
    treeVersion: count,
    turns: z
      .unknown()
      .refine(
        (v) => Array.isArray(v) && v.length <= MAX_PLOT_FUSION_TURNS,
        "融梗会话历史最多 400 轮。"
      )
      .pipe(z.array(PlotFusionCommittedTurnSchema)),
    contextGeneration: count.default(0),
    profilePromptHash: hash.nullable().default(null),
    draftSummary: summary.optional(),
    drafts: z.array(PlotFusionDraftRevisionSchema).max(60).default([]),
    activeDraftId: id.nullable().default(null),
    styleAnchorNodeId: id.nullable().default(null)
  })
  .refine((s) => {
    const nodes = new Map(s.tree.map((n) => [n.nodeId, n]));
    if (
      nodes.size !== s.tree.length ||
      s.tree.filter((n) => n.styleAnchor).length > 1 ||
      Object.entries(s.blocks).some(([key, b]) => key !== b.blockId)
    )
      return false;
    const done = new Set<string>();
    for (const node of s.tree) {
      if (!Object.hasOwn(s.blocks, node.blockId)) return false;
      let cursor: string | null = node.nodeId;
      const path = new Set<string>();
      while (cursor !== null && !done.has(cursor)) {
        const parent = nodes.get(cursor);
        if (!parent || path.has(cursor)) return false;
        path.add(cursor);
        cursor = parent.parentId;
      }
      for (const key of path) done.add(key);
    }
    const pasteChars = Object.values(s.blocks).reduce(
      (total, block) =>
        total +
        (block.sourceRef.kind === "paste" ? block.sourceRef.text.length : 0),
      0
    );
    if (pasteChars > 2_000_000) return false;
    const draftIds = new Set(s.drafts.map((draft) => draft.draftId));
    if (draftIds.size !== s.drafts.length) return false;
    if (s.activeDraftId && !draftIds.has(s.activeDraftId)) return false;
    const bytes = conversationHistoryJsonBytes(
      s,
      MAX_PLOT_FUSION_SESSION_BYTES
    );
    return bytes <= MAX_PLOT_FUSION_SESSION_BYTES;
  }, "融梗会话内容超出限制（粘贴总计 2,000,000 字符、历史 400 轮、持久化 24 MiB）；请删减后重试。");
export type PlotFusionSession = z.infer<typeof PlotFusionSessionSchema>;
export const PlotFusionSliceItemSchema = z
  .strictObject({
    title,
    summary: summary.min(1),
    ...range,
    chapterLabel,
    charCount: count
  })
  .refine((r) => r.startChapterIndex <= r.endChapterIndex);
export type PlotFusionSliceItem = z.infer<typeof PlotFusionSliceItemSchema>;
export const PlotFusionSliceKeySchema = z
  .strictObject({ ...source, ...range })
  .refine((r) => r.startChapterIndex <= r.endChapterIndex);
export const PlotFusionSliceCatalogSchema = withinBytes(
  MAX_PLOT_FUSION_SLICE_BYTES,
  "切片文件超过大小限制。"
).pipe(
  z
    .strictObject({
      ...source,
      startChapterIndex: count,
      endChapterIndex: count,
      items: z.array(PlotFusionSliceItemSchema).max(20000),
      rawText: z.string().max(2_000_000).optional(),
      truncated: z.boolean().optional()
    })
    .refine(
      (catalog) =>
        catalog.startChapterIndex <= catalog.endChapterIndex &&
        catalog.items.every(
          (item) =>
            item.startChapterIndex >= catalog.startChapterIndex &&
            item.endChapterIndex <= catalog.endChapterIndex
        ),
      "切片章节范围无效或超出请求区间。"
    )
);
export type PlotFusionSliceCatalog = z.infer<
  typeof PlotFusionSliceCatalogSchema
>;
export const PlotFusionProfileSchema = z.object({
  id: ExtrasAgentProfileIdSchema,
  name: title,
  description: title,
  builtin: z.boolean().optional(),
  systemPrompt: z.string().trim().min(1).max(8000)
});
export const PlotFusionSliceProfileSchema = PlotFusionProfileSchema.clone();
export const PlotFusionTaskInputSchema = z.strictObject({
  sessionId,
  ...selection,
  cacheRetention: PlotFusionCacheRetentionSchema,
  rebuildContext: z.boolean().optional(),
  draftSummary: summary.optional(),
  draftTarget: PlotFusionDraftTargetSchema.optional()
});
export type PlotFusionTaskInput = z.infer<typeof PlotFusionTaskInputSchema>;
const wireIdentity = { createdAt, runId: id.optional() };
export const PlotFusionResolvedInputSchema = z.strictObject({
  sessionId,
  contextGeneration: count,
  historyMode: z.enum(["append", "replace"]),
  profilePromptHash: hash.optional(),
  profilePromptChanged: z.boolean().default(false),
  draftTarget: PlotFusionDraftTargetSchema.optional(),
  cacheRetention: PlotFusionCacheRetentionSchema,
  corpusRootHash: hash,
  userWireBlocks: wireBlocks,
  wireHistory: z.array(
    z.discriminatedUnion("role", [
      z.object({
        ...wireIdentity,
        role: z.literal("user"),
        blocks: wireBlocks
      }),
      z.object({
        ...wireIdentity,
        role: z.literal("assistant"),
        content: z.string()
      })
    ])
  )
});
export type PlotFusionResolvedInput = z.infer<
  typeof PlotFusionResolvedInputSchema
>;
export const PlotFusionSliceTaskInputSchema = z
  .strictObject({ ...source, ...range, jobId: id.max(120).optional() })
  .refine((r) => r.startChapterIndex <= r.endChapterIndex);
export const PlotFusionSliceResolvedInputSchema =
  PlotFusionSliceTaskInputSchema.safeExtend({
    jobId: id.max(120),
    chapters: z
      .array(
        z.object({
          index: count,
          title,
          charCount: count,
          sample: z.string().max(1600)
        })
      )
      .min(1)
      .max(20000)
  });
export type PlotFusionSliceTaskInput = z.infer<
  typeof PlotFusionSliceTaskInputSchema
>;
export type PlotFusionSliceResolvedInput = z.infer<
  typeof PlotFusionSliceResolvedInputSchema
>;
