import type { LongWorkspaceIndexSnapshot } from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../i18n";
import type { LongWorkspaceSelectionFile } from "./longWorkspace";

const t = createScopedTranslator("workspace.selection");
type Category = LongWorkspaceIndexSnapshot["worldbuilding"][number];
type ListCategory = Extract<Category, { format: "list" }>;

export function isLongMigrationEvidenceCategoryId(categoryId: string): boolean {
  return categoryId.startsWith("world_migration-evidence-");
}

/** Shares category, item and file indexes across one navigation projection. */
export function createLongWorldbuildingLookup(
  index: LongWorkspaceIndexSnapshot
) {
  const categoriesById = new Map<string, Category>();
  const itemsByCategoryId = new Map<
    string,
    Map<string, ListCategory["items"][number]>
  >();
  const filesByCategoryId = new Map<string, LongWorkspaceSelectionFile[]>();

  for (const category of index.worldbuilding) {
    categoriesById.set(category.id, category);
    const readOnly = isLongMigrationEvidenceCategoryId(category.id);
    if (category.format === "list") {
      itemsByCategoryId.set(
        category.id,
        new Map(category.items.map((item) => [item.id, item]))
      );
      filesByCategoryId.set(category.id, [
        ...(category.overview
          ? [
              {
                role: "overview",
                get label() {
                  return t("overview");
                },
                file: category.overview,
                ...(readOnly ? { readOnly: true } : {})
              } satisfies LongWorkspaceSelectionFile
            ]
          : []),
        ...category.items.map((item) => ({
          role: "content" as const,
          label: item.title,
          file: item.file,
          ...(readOnly ? { readOnly: true } : {})
        }))
      ]);
    } else {
      filesByCategoryId.set(category.id, [
        {
          role: "content",
          get label() {
            return t("worldbuildingContent");
          },
          file: category.file,
          ...(readOnly ? { readOnly: true } : {})
        }
      ]);
    }
  }

  return { categoriesById, itemsByCategoryId, filesByCategoryId };
}

export type LongWorldbuildingLookup = ReturnType<
  typeof createLongWorldbuildingLookup
>;
