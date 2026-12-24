import { computed, onBeforeUnmount, shallowRef, watch } from "vue";
import type {
  Book,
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
  const currentBook = shallowRef<Book | null>(null);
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
      if (doc.stageId)
        return [{ kind: "catalog_stage_doc", targetId: doc.stageId }];
      return [];
    }
  );
  const fusionView = computed(() => document().bookPlotFusionView === true);
  async function refreshBook(id: string, active: () => boolean) {
    try {
      const snapshot = await window.maomaoxiezuo?.catalog?.snapshot();
      if (active())
        currentBook.value =
          snapshot?.books.find((book) => book.id === id) ?? null;
    } catch {
      if (active()) uiMessage.error(t("cardsFailed"));
    }
  }
  watch(
    [() => document().workspaceId, fusionView],
    async ([id, open], _, onCleanup) => {
      currentBook.value = null;
      if (!id || !open) return;
      let active = true;
      onCleanup(() => (active = false));
      await refreshBook(id, () => active);
    },
    { immediate: true }
  );
  const stopTargetRefresh = onBookPlotFusionTargetsChanged((book) => {
    if (book.projectType !== "short" && book.projectType !== "script") return;
    const current = document();
    if (current.workspaceId === book.projectId && fusionView.value)
      void refreshBook(
        book.projectId,
        () => document().workspaceId === book.projectId
      );
  });
  onBeforeUnmount(stopTargetRefresh);
  return { fusionBook, fusionTargets, activeDocumentFusionTargets, fusionView };
}
