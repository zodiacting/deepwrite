import { z } from "zod";
import {
  PlotFusionDraftRevisionSchema,
  PlotFusionBlockSchema,
  PlotFusionCacheRetentionSchema,
  PlotTreeRelationSchema
} from "../extras-agent/plot-fusion";
import { CatalogIdSchema } from "../catalog/kinds";

export const BookPlotFusionBookRefSchema = z.strictObject({
  projectType: z.enum(["short", "script", "long"]),
  projectId: CatalogIdSchema
});
export type BookPlotFusionBookRef = z.infer<typeof BookPlotFusionBookRefSchema>;

export const BookPlotFusionTargetLinkSchema = z.strictObject({
  kind: z.enum([
    "long_outline",
    "long_volume",
    "long_arc",
    "long_chapter_card",
    "long_character",
    "script_season",
    "catalog_plot_card",
    "catalog_character",
    "catalog_stage_doc",
    "catalog_draft_section"
  ]),
  targetId: CatalogIdSchema,
  relation: z.enum(["source", "style", "contrast"]).optional()
});
export type BookPlotFusionTargetLink = z.infer<
  typeof BookPlotFusionTargetLinkSchema
>;

export const BookPlotFusionNodeSchema = z.strictObject({
  nodeId: z.string().trim().min(1).max(256),
  blockId: z.string().trim().min(1).max(120),
  parentId: z.string().trim().min(1).max(256).nullable(),
  order: z.number().int().nonnegative(),
  relation: PlotTreeRelationSchema,
  enabled: z.boolean(),
  rawTextOverride: z.enum(["inherit", "force_on", "force_off"]),
  styleAnchor: z.boolean(),
  instruction: z.string().max(8000),
  targetLinks: z.array(BookPlotFusionTargetLinkSchema).max(256).default([])
});
export type BookPlotFusionNode = z.infer<typeof BookPlotFusionNodeSchema>;

export const PlotFusionMainSourceOverrideSchema = z.strictObject({
  scopeKind: z.enum(["long_volume", "script_season"]),
  scopeId: CatalogIdSchema,
  sourceId: z.string().trim().min(1).max(512).nullable()
});
export type PlotFusionMainSourceOverride = z.infer<
  typeof PlotFusionMainSourceOverrideSchema
>;

const BookPlotFusionStateBaseSchema = z.strictObject({
  version: z.literal(1),
  revision: z.number().int().nonnegative(),
  includeRawText: z.boolean().default(true),
  blockedNames: z.array(z.string().trim().min(1).max(120)).max(500).default([]),
  mainSourceId: z.string().trim().min(1).max(512).nullable().optional(),
  mainSourceOverrides: z
    .array(PlotFusionMainSourceOverrideSchema)
    .max(2048)
    .default([]),
  cacheRetention: PlotFusionCacheRetentionSchema,
  blocks: z.record(z.string().min(1).max(120), PlotFusionBlockSchema),
  tree: z.array(BookPlotFusionNodeSchema).max(2048),
  legacyDrafts: z.array(PlotFusionDraftRevisionSchema).max(60).default([]),
  activeLegacyDraftId: z
    .string()
    .trim()
    .min(1)
    .max(256)
    .nullable()
    .default(null),
  legacySourceSessionId: z.string().trim().min(1).max(256).optional(),
  migratedFromRewriteSourceAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime()
});

export const BookPlotFusionStateSchema =
  BookPlotFusionStateBaseSchema.superRefine((state, context) => {
    const blockIds = Object.keys(state.blocks);
    for (const [key, block] of Object.entries(state.blocks)) {
      if (key !== block.blockId) {
        context.addIssue({
          code: "custom",
          path: ["blocks", key, "blockId"],
          message: "剧情块映射键必须与 blockId 一致。"
        });
      }
    }
    const nodeIds = new Set<string>();
    const mainSourceScopes = new Set<string>();
    if (new Set(state.blockedNames).size !== state.blockedNames.length) {
      context.addIssue({
        code: "custom",
        path: ["blockedNames"],
        message: "手动禁用专名不可重复。"
      });
    }
    state.mainSourceOverrides.forEach((entry, index) => {
      const key = `${entry.scopeKind}:${entry.scopeId}`;
      if (mainSourceScopes.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["mainSourceOverrides", index],
          message: "同一卷/季只能有一个主线骨架书覆盖。"
        });
      }
      mainSourceScopes.add(key);
    });
    const siblingOrders = new Set<string>();
    for (const [index, node] of state.tree.entries()) {
      if (nodeIds.has(node.nodeId)) {
        context.addIssue({
          code: "custom",
          path: ["tree", index, "nodeId"],
          message: "剧情树节点标识不可重复。"
        });
      }
      nodeIds.add(node.nodeId);
      if (!blockIds.includes(node.blockId)) {
        context.addIssue({
          code: "custom",
          path: ["tree", index, "blockId"],
          message: "剧情树节点必须引用当前状态中的剧情块。"
        });
      }
      const siblingKey = `${node.parentId ?? "<root>"}:${node.order}`;
      if (siblingOrders.has(siblingKey)) {
        context.addIssue({
          code: "custom",
          path: ["tree", index, "order"],
          message: "同级剧情树节点的顺序值不可重复。"
        });
      }
      siblingOrders.add(siblingKey);
      if (node.parentId === node.nodeId) {
        context.addIssue({
          code: "custom",
          path: ["tree", index, "parentId"],
          message: "剧情树节点不可成为自身的父节点。"
        });
      }
      const linkKeys = node.targetLinks.map(
        ({ kind, targetId }) => `${kind}:${targetId}`
      );
      if (new Set(linkKeys).size !== linkKeys.length) {
        context.addIssue({
          code: "custom",
          path: ["tree", index, "targetLinks"],
          message: "同一剧情树节点不可重复关联同一作品卡片。"
        });
      }
    }
    if (
      state.activeLegacyDraftId !== null &&
      !state.legacyDrafts.some(
        ({ draftId }) => draftId === state.activeLegacyDraftId
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["activeLegacyDraftId"],
        message: "当前历史采纳稿必须存在于归档列表中。"
      });
    }
    for (const [index, node] of state.tree.entries()) {
      if (node.parentId && !nodeIds.has(node.parentId)) {
        context.addIssue({
          code: "custom",
          path: ["tree", index, "parentId"],
          message: "剧情树父节点不存在。"
        });
      }
    }
  });
export type BookPlotFusionState = z.infer<typeof BookPlotFusionStateSchema>;

export function createDefaultBookPlotFusionState(
  now: string
): BookPlotFusionState {
  return BookPlotFusionStateSchema.parse({
    version: 1,
    revision: 0,
    includeRawText: true,
    blockedNames: [],
    mainSourceOverrides: [],
    cacheRetention: "long",
    blocks: {},
    tree: [],
    legacyDrafts: [],
    activeLegacyDraftId: null,
    updatedAt: now
  });
}
