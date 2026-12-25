import type { TransformationTarget } from "@maomaoxiezuo/contracts/renderer";
import type { DraftFileKind, ResourceTreeNode } from "../types/workspace";

/** Opens a transformed screenplay or long book in its existing workspace. */
export function createTransformationWorkspaceBridge(ports: {
  reserveNavigation(): () => boolean;
  loadCatalog(): Promise<boolean>;
  loadLongBooks(): Promise<unknown>;
  find(
    predicate: (node: ResourceTreeNode) => boolean
  ): ResourceTreeNode | undefined;
  select(node: ResourceTreeNode, fileKind?: DraftFileKind): Promise<boolean>;
  previous?: (
    bookId: string
  ) => { id: string; fileKind?: DraftFileKind | undefined } | undefined;
  documentForResourceId(id: string):
    | {
        id: string;
        catalogDocumentId?: string | undefined;
        bookPlotFusionView?: boolean | undefined;
      }
    | undefined;
  unavailable(): void;
}) {
  function screenplayDocument(
    root: ResourceTreeNode | undefined,
    preferOutline: boolean,
    preferredId?: string
  ) {
    let previous: ResourceTreeNode | undefined;
    let episode: ResourceTreeNode | undefined;
    let outline: ResourceTreeNode | undefined;
    let fallback: ResourceTreeNode | undefined;
    function visit(node: ResourceTreeNode) {
      if (
        (preferOutline ? outline : previous) ||
        node.unavailable ||
        node.missing ||
        node.bookPlotFusionView
      )
        return;
      const doc = ports.documentForResourceId(node.id);
      if (doc && !doc.bookPlotFusionView) {
        if (node.id === preferredId) previous = node;
        if (node.expertSectionId && !node.emptyStarter) episode ??= node;
        if (doc.catalogDocumentId === "outline") outline ??= node;
        fallback ??= node;
      }
      node.children?.forEach(visit);
    }
    if (root) visit(root);
    if (preferOutline && outline) return outline;
    return previous ?? episode ?? outline ?? fallback;
  }

  return {
    async openTarget(
      target: TransformationTarget,
      preferred?: "outline"
    ): Promise<boolean> {
      const current = ports.reserveNavigation();
      if (target.kind === "long") {
        await ports.loadLongBooks();
        if (!current()) return false;
        const node = ports.find(
          (candidate) =>
            candidate.catalogNodeType === "long-book" &&
            candidate.longBookId === target.bookId &&
            !candidate.unavailable &&
            !candidate.missing
        );
        if (!node) {
          ports.unavailable();
          return false;
        }
        return ports.select(node);
      }

      if (!(await ports.loadCatalog()) || !current()) return false;
      const root = ports.find(
        (candidate) =>
          candidate.catalogNodeType === "book" &&
          candidate.workspaceType === "script" &&
          candidate.id === target.bookId
      );
      const previous = ports.previous?.(target.bookId);
      const node = screenplayDocument(
        root,
        preferred === "outline",
        previous?.id
      );
      if (!node) {
        ports.unavailable();
        return false;
      }
      if (previous?.id === node.id && previous.fileKind)
        return ports.select(node, previous.fileKind);
      return ports.select(node);
    }
  };
}
