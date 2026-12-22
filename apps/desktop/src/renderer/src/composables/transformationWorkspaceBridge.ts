import type { TransformationTarget } from "@maomaoxiezuo/contracts/renderer";
import type { ResourceTreeNode } from "../types/workspace";

/** Opens a transformed screenplay or long book in its existing workspace. */
export function createTransformationWorkspaceBridge(ports: {
  loadCatalog(): Promise<unknown>;
  loadLongBooks(): Promise<unknown>;
  find(
    predicate: (node: ResourceTreeNode) => boolean
  ): ResourceTreeNode | undefined;
  select(node: ResourceTreeNode): Promise<unknown>;
  documentForResourceId(id: string): unknown;
  unavailable(): void;
}) {
  function firstReadableDocument(
    node: ResourceTreeNode | undefined
  ): ResourceTreeNode | undefined {
    if (!node || node.unavailable || node.missing) return undefined;
    if (ports.documentForResourceId(node.id)) return node;
    for (const child of node.children ?? []) {
      const found = firstReadableDocument(child);
      if (found) return found;
    }
    return undefined;
  }

  return {
    async openTarget(target: TransformationTarget): Promise<boolean> {
      if (target.kind === "long") {
        await ports.loadLongBooks();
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
        return (await ports.select(node)) !== false;
      }

      await ports.loadCatalog();
      const root = ports.find(
        (candidate) =>
          candidate.catalogNodeType === "book" &&
          candidate.workspaceType === "script" &&
          candidate.id === target.bookId
      );
      const node = firstReadableDocument(root);
      if (!node) {
        ports.unavailable();
        return false;
      }
      return (await ports.select(node)) !== false;
    }
  };
}
