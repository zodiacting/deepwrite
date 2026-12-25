import { t } from "../i18n";
import { computed, provide, shallowRef, watch, type Ref } from "vue";
import type {
  ExternalWindowTarget,
  ChatAssistantProjectRef
} from "@maomaoxiezuo/contracts";
import type { ResourceTreeNode, WorkspaceDocument } from "../types/workspace";
import type { LongWorkspaceSelection } from "../types/longWorkspace";
import type { ApprovalNavigationTarget } from "../utils/approvalNavigation";
import {
  useWorkspaceResourceCoordinator,
  type WorkspaceResourceCoordinatorOptions
} from "./useWorkspaceResourceCoordinator";
import {
  COMPOSER_CONTEXT_NAVIGATION,
  type ComposerContextNavigation
} from "./composerContextNavigationContext";

/** Share existing workspace navigation; build picker choices only on demand. */
export function useWorkspaceResourceNavigation(
  options: WorkspaceResourceCoordinatorOptions
) {
  const resources = useWorkspaceResourceCoordinator(options);
  let navigation: Promise<ComposerContextNavigation | null> | undefined;
  provide(COMPOSER_CONTEXT_NAVIGATION, {
    available: computed(() =>
      options.tree.lookup.value.nodeById.has(
        options.state.selectedResourceId.value
      )
    ),
    load() {
      navigation ??= import("./composerContextNavigation")
        .then(({ createWorkspaceComposerContextNavigation }) =>
          createWorkspaceComposerContextNavigation(options, resources)
        )
        .catch(() => {
          navigation = undefined;
          options.notifications.error(
            t(
              "workspace.workspaceResourceNavigation.couldNotLoadTheSelectionListTryAgain"
            )
          );
          return null;
        });
      return navigation;
    }
  });
  async function openIdentityBook(
    book: ChatAssistantProjectRef
  ): Promise<void> {
    const bookNode = resources.findResourceNodeWhere((node) =>
      book.projectType === "long"
        ? node.longBookId === book.projectId &&
          node.catalogNodeType === "long-book"
        : node.id === book.projectId && node.catalogNodeType === "book"
    );
    function openingNode(
      node: ResourceTreeNode | undefined
    ): ResourceTreeNode | undefined {
      if (!node || node.unavailable || node.missing || node.bookPlotFusionView)
        return undefined;
      if (
        book.projectType === "long"
          ? node.longWorkspaceSelection?.key === "root:worldbuilding"
          : resources.documentForResourceId(node.id)
      ) {
        return node;
      }
      for (const child of node.children ?? []) {
        const target = openingNode(child);
        if (target) return target;
      }
      return undefined;
    }
    const node = openingNode(bookNode);
    if (!node) {
      options.notifications.warning(
        t("components.workspaceShell.theTargetEntryNoLongerExists")
      );
      return;
    }
    await resources.selectResource(node);
  }

  /** Opens the first readable document; returns false when there is none. */
  async function openExternalTarget(
    target: ExternalWindowTarget
  ): Promise<boolean> {
    const root = resources.findResourceNodeWhere((node) =>
      target.kind === "long"
        ? node.longBookId === target.id && node.catalogNodeType === "long-book"
        : target.kind === "library"
          ? node.libraryId === target.id && node.catalogNodeType === "library"
          : node.id === target.id && node.catalogNodeType === "book"
    );
    function opening(
      node: ResourceTreeNode | undefined
    ): ResourceTreeNode | undefined {
      if (!node || node.unavailable || node.missing || node.bookPlotFusionView)
        return undefined;
      if (
        target.kind === "long"
          ? node.longWorkspaceSelection?.key === "root:worldbuilding"
          : resources.documentForResourceId(node.id)
      ) {
        return node;
      }
      for (const child of node.children ?? []) {
        const found = opening(child);
        if (found) return found;
      }
      return undefined;
    }
    const node = opening(root);
    if (!node) return false;
    return resources.trySelectResource(node);
  }

  async function selectEditorEntrySearchResult(
    documentId: string,
    navigate: (target: ApprovalNavigationTarget) => Promise<boolean>
  ): Promise<void> {
    const target = resources.liveWorkspaceDocuments.value.find(
      (document) => document.id === documentId
    );
    if (!target) {
      options.notifications.warning(
        t("components.workspaceShell.theTargetEntryNoLongerExists")
      );
      return;
    }
    const navigated = await navigate({
      kind: "document",
      workspaceId: target.workspaceId ?? target.libraryId ?? target.id,
      documentId: target.id
    });
    if (!navigated)
      options.notifications.warning(
        t("components.workspaceShell.theTargetEntryCannotBeOpenedRightNow")
      );
  }

  async function selectLongEntrySearchResult(
    fileId: string,
    navigate: (target: ApprovalNavigationTarget) => Promise<boolean>
  ): Promise<void> {
    const bookId = options.longNavigation.activeBookId.value;
    if (!bookId) return;
    const navigated = await navigate({
      kind: "long",
      bookId,
      candidates: [{ kind: "file", fileId }]
    });
    if (!navigated)
      options.notifications.warning(
        t("components.workspaceShell.theTargetNovelEntryCannotBeOpenedRightNow")
      );
  }

  return {
    ...resources,
    openIdentityBook,
    openExternalTarget,
    selectEditorEntrySearchResult,
    selectLongEntrySearchResult
  };
}

type WritingLocation = {
  parent?: WritingLocation;
  id: string;
  bookId: string;
  title: string;
  selection?: LongWorkspaceSelection;
  documentId?: string;
  fileKind?: WorkspaceDocument["draftFileKind"];
  destination: string;
};

/** Keep only the return path for the current task. It must not become global
 * history or cause reads, new book creation or model turns when inspected. */
export function useWritingReturn(
  ports: Pick<
    ReturnType<typeof useWorkspaceResourceCoordinator>,
    | "activeDocument"
    | "documentForResourceId"
    | "findResourceNodeWhere"
    | "resourceNode"
    | "trySelectResource"
  > & {
    creationBook: Readonly<
      Ref<
        | { id: string; title: string; kind: "short" | "script" | "long" }
        | undefined
      >
    >;
    selectedResourceId: Readonly<Ref<string>>;
    activeLongSelection: Readonly<Ref<LongWorkspaceSelection | null>>;
    isLongWorkspaceActive: Readonly<Ref<boolean>>;
    inAnalysis(): boolean;
    capture(): Partial<LongWorkspaceSelection> | undefined;
    unavailable(): void;
  }
) {
  const {
    creationBook,
    activeDocument,
    documentForResourceId,
    selectedResourceId,
    activeLongSelection,
    isLongWorkspaceActive,
    findResourceNodeWhere,
    trySelectResource
  } = ports;
  const writingReturn = shallowRef<WritingLocation>();
  const scriptLocations = new Map<
    string,
    Pick<WritingLocation, "id" | "fileKind">
  >();
  watch([selectedResourceId, activeDocument], ([id, doc]) => {
    if (
      creationBook.value?.kind === "script" &&
      doc.workspaceId &&
      !doc.bookPlotFusionView &&
      documentForResourceId(id)?.id === doc.id
    )
      scriptLocations.set(doc.workspaceId, { id, fileKind: doc.draftFileKind });
  });
  const inFusion = computed(() =>
    isLongWorkspaceActive.value
      ? activeLongSelection.value?.key === "root:plot-fusion"
      : activeDocument.value.bookPlotFusionView
  );
  const showCreationActions = computed(() =>
    Boolean((creationBook.value && !inFusion.value) || returnTitle.value)
  );
  const returnTitle = computed(() => {
    const previous = writingReturn.value;
    if (!previous) return undefined;
    if (
      previous.destination === "analysis"
        ? ports.inAnalysis()
        : previous.destination === "fusion"
          ? inFusion.value && creationBook.value?.id === previous.bookId
          : creationBook.value?.id === previous.destination
    )
      return previous.title;
    return undefined;
  });
  function captureWriting(destination: string): WritingLocation | undefined {
    const book = creationBook.value;
    if (!book || inFusion.value) return;
    const selection = book.kind === "long" ? activeLongSelection.value : null;
    // A visit to the tree inside a linked screenplay must not replace its way back to the novel.
    const parent =
      writingReturn.value?.destination === book.id && destination === "fusion"
        ? writingReturn.value
        : undefined;
    return {
      ...(parent ? { parent } : {}),
      id: selectedResourceId.value,
      bookId: book.id,
      title:
        book.kind === "long"
          ? selection?.title || book.title
          : activeDocument.value.title || book.title,
      destination,
      ...(book.kind === "long"
        ? selection
          ? {
              selection: {
                ...selection,
                ...ports.capture()
              }
            }
          : {}
        : {
            documentId: activeDocument.value.id,
            fileKind: activeDocument.value.draftFileKind
          })
    };
  }
  async function returnToWriting() {
    const previous = writingReturn.value;
    if (!previous || !returnTitle.value) return;
    const node =
      ports.resourceNode(previous.id) ??
      (previous.selection
        ? findResourceNodeWhere(
            (item) =>
              item.catalogNodeType === "long-book" &&
              item.longBookId === previous.bookId
          )
        : undefined);
    if (
      !node ||
      node.missing ||
      node.unavailable ||
      (previous.documentId &&
        previous.documentId !== documentForResourceId(node.id)?.id) ||
      (node.longBookId ??
        documentForResourceId(node.id)?.workspaceId ??
        node.workspaceId) !== previous.bookId
    )
      return ports.unavailable();
    const selected = await trySelectResource(
      previous.selection
        ? { ...node, longWorkspaceSelection: previous.selection }
        : node,
      previous.fileKind
    );
    if (
      selected &&
      writingReturn.value === previous &&
      selectedResourceId.value === node.id &&
      creationBook.value?.id === previous.bookId
    )
      writingReturn.value = previous.parent;
  }
  const treeVisit = shallowRef<{ bookId: string }>();
  async function selectFromSidebar(
    node: ResourceTreeNode,
    mode: "tree" | "fusion" = "tree"
  ) {
    const id = node.longBookId ?? node.workspaceId;
    if (node.bookPlotFusionView && id)
      treeVisit.value = mode === "tree" ? { bookId: id } : undefined;
    const previous =
      node.bookPlotFusionView && id === creationBook.value?.id
        ? captureWriting("fusion")
        : undefined;
    if ((await trySelectResource(node)) && previous)
      writingReturn.value = previous;
  }

  async function openAnalysis(open: () => Promise<void>) {
    const previous = captureWriting("analysis");
    await open();
    if (ports.inAnalysis() && previous) writingReturn.value = previous;
  }

  async function openScreenplay(
    id: string,
    sourceId: string | undefined,
    open: () => Promise<boolean>
  ) {
    const previous =
      ports.inAnalysis() && writingReturn.value?.destination === "analysis"
        ? { ...writingReturn.value, destination: id }
        : sourceId && sourceId === creationBook.value?.id
          ? captureWriting(id)
          : undefined;
    if (!(await open())) return false;
    if (previous) writingReturn.value = previous;
    return true;
  }
  return {
    scriptLocations,
    treeVisit,
    inFusion,
    showCreationActions,
    returnTitle,
    openAnalysis,
    openScreenplay,
    returnToWriting,
    selectFromSidebar
  };
}
