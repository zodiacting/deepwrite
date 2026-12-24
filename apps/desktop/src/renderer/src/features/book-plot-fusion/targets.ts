import type { Book } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import type { FusionTargetOption } from "./types";

const t = createScopedTranslator("components.bookPlotFusion");

export function catalogFusionTargets(book: Book): FusionTargetOption[] {
  const characters =
    book.characterStructure.format === "list"
      ? book.characterStructure.items
      : [];
  const plots =
    book.plotStructure.format === "list" ? book.plotStructure.items : [];
  const targets: FusionTargetOption[] = [
    {
      kind: "catalog_stage_doc",
      targetId: "plot_design",
      title: t("plotOverview")
    },
    ...book.plotStages.map((stage) => ({
      kind: "catalog_stage_doc" as const,
      targetId: stage.id,
      title: stage.title
    })),
    {
      kind: "catalog_character",
      targetId: "character_design",
      title: t("characterOverview")
    },
    ...characters.map((item) => ({
      kind: "catalog_character" as const,
      targetId: item.id,
      title: item.title
    })),
    ...plots.map((item) => ({
      kind: "catalog_plot_card" as const,
      targetId: item.id,
      title: item.title
    })),
    ...book.draft.sections.map((section) => ({
      kind: "catalog_draft_section" as const,
      targetId: section.id,
      title: section.title
    }))
  ];
  const unique = new Map<string, FusionTargetOption>();
  for (const target of targets)
    unique.set(`${target.kind}:${target.targetId}`, target);
  return [...unique.values()];
}

export function targetKindLabel(kind: FusionTargetOption["kind"]): string {
  switch (kind) {
    case "long_outline":
      return t("targetKindLongOutline");
    case "long_volume":
      return t("targetKindLongVolume");
    case "long_arc":
      return t("targetKindLongArc");
    case "long_chapter_card":
      return t("targetKindLongChapterCard");
    case "long_character":
      return t("targetKindLongCharacter");
    case "script_season":
      return t("targetKindScriptSeason");
    case "catalog_plot_card":
      return t("targetKindPlotCard");
    case "catalog_character":
      return t("targetKindCharacter");
    case "catalog_stage_doc":
      return t("targetKindStageDocument");
    case "catalog_draft_section":
      return t("targetKindDraftSection");
  }
}
