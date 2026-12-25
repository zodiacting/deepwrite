import type {
  CatalogIndexSnapshot,
  BookPlotFusionTargetLink,
  LongBookSummary,
  LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import type { FusionTargetOption } from "./types";

import type { WorkspaceDocument } from "../../types/workspace";
import type { LongApprovalNavigationCandidate } from "../../utils/approvalNavigation";

const t = createScopedTranslator("components.bookPlotFusion");

export function catalogFusionTargets(
  book: CatalogIndexSnapshot["books"][number]
): FusionTargetOption[] {
  const characters =
    book.characterStructure.format === "list"
      ? book.characterStructure.items
      : [];
  const plots =
    book.plotStructure.format === "list" ? book.plotStructure.items : [];
  const targets: FusionTargetOption[] = [
    ...book.plotStages
      .filter((stage) => stage.enabled)
      .map((stage) => ({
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

// The directory may group a character or episode without an owner on the row.
// Resolve against the actual book-scoped files, not the current tab or a title.
export function catalogFusionDocument(
  documents: readonly WorkspaceDocument[],
  bookId: string,
  target: BookPlotFusionTargetLink
) {
  return documents.find((doc) => {
    if (
      doc.domain !== "creation" ||
      doc.workspaceId !== bookId ||
      doc.bookPlotFusionView
    )
      return false;
    switch (target.kind) {
      case "catalog_plot_card":
        return doc.plotItemId === target.targetId;
      case "catalog_character":
        return (
          doc.characterItemId === target.targetId ||
          (target.targetId === "character_design" &&
            doc.characterFileKind === "overview")
        );
      case "catalog_stage_doc":
        return (
          !doc.plotItemId &&
          !doc.characterItemId &&
          doc.stageId === target.targetId &&
          doc.catalogDocumentId === target.targetId
        );
      case "catalog_draft_section":
        return (
          doc.expertSectionId === target.targetId &&
          doc.draftFileKind === "body"
        );
      default:
        return false;
    }
  });
}

/** Resolve the same files as approval navigation, without changing the global selection. */
export async function longFusionSelection(
  book: LongBookSummary,
  index: LongWorkspaceIndexSnapshot,
  target: BookPlotFusionTargetLink
) {
  if (index.bookId !== book.id) return;
  const id = target.targetId;
  let candidate: LongApprovalNavigationCandidate;
  switch (target.kind) {
    case "long_outline":
      candidate =
        id === book.id || id === "outline"
          ? { kind: "file", fileId: index.bookLine.id }
          : { kind: "story-plot", storyPlotId: id };
      break;
    case "long_volume":
      candidate = { kind: "volume", volumeId: id };
      break;
    case "long_arc":
      candidate = { kind: "arc", arcId: id };
      break;
    case "long_character":
      candidate = { kind: "character", characterId: id };
      break;
    case "long_chapter_card":
      candidate = { kind: "chapter-card", chapterCardId: id, view: "card" };
      break;
    default:
      return;
  }
  const { resolveLongApprovalNavigation } =
    await import("../../utils/approvalNavigation");
  return resolveLongApprovalNavigation(
    { kind: "long", bookId: book.id, candidates: [candidate] },
    book,
    index
  )?.selection;
}
