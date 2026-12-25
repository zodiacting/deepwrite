import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import type {
  CatalogIndexSnapshot,
  BookPlotFusionTargetLink
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import type { WorkspaceDocument } from "../../types/workspace";
import type { FusionBook } from "./types";
import { catalogFusionTargets } from "./targets";
import { onBookPlotFusionTargetsChanged } from "./target-refresh";

const t = createScopedTranslator("components.bookPlotFusion");
export function useCatalogFusionTargets(document: () => WorkspaceDocument) {
  const fusionBook = computed<FusionBook | null>(() => {
    const doc = document();
    if (!doc.workspaceId || !doc.workspaceType) return null;
    return {
      projectType: doc.workspaceType,
      projectId: doc.workspaceId,
      title: doc.workspaceTitle ?? doc.title
    };
  });
  const currentBook = shallowRef<CatalogIndexSnapshot["books"][number] | null>(
    null
  );
  const fusionTargets = computed(() =>
    currentBook.value ? catalogFusionTargets(currentBook.value) : []
  );
  const activeDocumentFusionTargets = computed(
    (): BookPlotFusionTargetLink[] => {
      const doc = document();
      if (doc.plotItemId)
        return [{ kind: "catalog_plot_card", targetId: doc.plotItemId }];
      if (doc.characterItemId)
        return [{ kind: "catalog_character", targetId: doc.characterItemId }];
      if (doc.expertSectionId)
        return [
          { kind: "catalog_draft_section", targetId: doc.expertSectionId }
        ];
      if (doc.characterFileKind === "overview")
        return [
          { kind: "catalog_character", targetId: "character_design" },
          { kind: "catalog_stage_doc", targetId: "character_design" }
        ];
      if (doc.stageId && !doc.bookPlotFusionView)
        return [{ kind: "catalog_stage_doc", targetId: doc.stageId }];
      return [];
    }
  );
  const fusionView = computed(() => document().bookPlotFusionView === true);
  let request = 0;
  async function refreshBook(id: string) {
    const ticket = ++request;
    const current = () =>
      ticket === request && fusionView.value && document().workspaceId === id;
    try {
      const index = await window.maomaoxiezuo?.catalog?.index();
      if (current())
        currentBook.value = index?.books.find((book) => book.id === id) ?? null;
    } catch {
      if (current()) uiMessage.error(t("cardsFailed"));
    }
  }
  watch(
    [() => document().workspaceId, fusionView],
    ([id, open]) => {
      request++;
      currentBook.value = null;
      if (id && open) void refreshBook(id);
    },
    { immediate: true }
  );
  const stopTargetRefresh = onBookPlotFusionTargetsChanged((book) => {
    if (
      document().workspaceType === book.projectType &&
      document().workspaceId === book.projectId &&
      fusionView.value
    )
      void refreshBook(book.projectId);
  });
  onBeforeUnmount(() => {
    request++;
    stopTargetRefresh();
  });
  return { fusionBook, fusionTargets, activeDocumentFusionTargets, fusionView };
}
