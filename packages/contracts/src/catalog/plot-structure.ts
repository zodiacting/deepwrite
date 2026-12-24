import { z } from "zod";

import {
  CATALOG_PROJECT_MAX_CONTENT_ITEMS,
  CatalogIdSchema,
  CatalogTitleSchema,
  uniqueIds
} from "./kinds";
import { DEFAULT_CREATIVE_PLOT_STAGES } from "./plot-stages";

export const BOOK_PLOT_OVERVIEW_DOCUMENT_ID = "plot_design" as const;
export const BOOK_PLOT_OVERVIEW_TITLE = "概览" as const;
export const LEGACY_BOOK_PLOT_OVERVIEW_TITLE = "剧情设计" as const;

const reservedPlotDocumentIds = new Set([
  BOOK_PLOT_OVERVIEW_DOCUMENT_ID,
  "character_design",
  "draft",
  ...DEFAULT_CREATIVE_PLOT_STAGES.map(({ id }) => id)
]);

export const BookPlotFormatSchema = z.enum(["text", "list"]);
export type BookPlotFormat = z.infer<typeof BookPlotFormatSchema>;

export const BookPlotItemSchema = z
  .object({
    id: CatalogIdSchema.refine((value) => !reservedPlotDocumentIds.has(value), {
      message: "Plot item ids cannot use reserved document ids."
    }),
    title: CatalogTitleSchema,
    order: z.number().int().positive()
  })
  .strict();
export type BookPlotItem = z.infer<typeof BookPlotItemSchema>;

export const BookPlotStructureSchema = z.discriminatedUnion("format", [
  z.object({ format: z.literal("text") }).strict(),
  z
    .object({
      format: z.literal("list"),
      items: z.array(BookPlotItemSchema).max(CATALOG_PROJECT_MAX_CONTENT_ITEMS)
    })
    .strict()
    .superRefine((structure, context) => {
      if (!uniqueIds(structure.items.map(({ id }) => id))) {
        context.addIssue({
          code: "custom",
          path: ["items"],
          message: "Plot items cannot contain duplicate ids."
        });
      }
      if (!uniqueIds(structure.items.map(({ order }) => String(order)))) {
        context.addIssue({
          code: "custom",
          path: ["items"],
          message: "Plot items cannot contain duplicate order values."
        });
      }
      if (
        !uniqueIds(
          structure.items.map(({ title }) => title.toLocaleLowerCase())
        )
      ) {
        context.addIssue({
          code: "custom",
          path: ["items"],
          message: "Plot items cannot contain duplicate titles."
        });
      }
    })
]);
export type BookPlotStructure = z.infer<typeof BookPlotStructureSchema>;

export function createDefaultBookPlotStructure(
  format: BookPlotFormat = "list"
): BookPlotStructure {
  return format === "list" ? { format: "list", items: [] } : { format: "text" };
}
