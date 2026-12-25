import type {
  BookPlotFusionBookRef,
  BookPlotFusionFocus
} from "@maomaoxiezuo/contracts/renderer";

type FocusIntent = {
  fullTree: boolean;
  focusedNodeId?: string;
  focusedNodeIds?: string[];
  // Only a pinned full-tree workflow captures IDs. Otherwise Main resolves
  // the current tree without turning every reference into a link target.
  enabledNodeIds?: string[];
};

const intents = new Map<string, FocusIntent>();

function key(book: BookPlotFusionBookRef): string {
  return `${book.projectType}:${book.projectId}`;
}

export function setBookPlotFusionFocusIntent(
  book: BookPlotFusionBookRef,
  intent: FocusIntent
): void {
  intents.set(key(book), intent);
}

export function clearBookPlotFusionFocusIntent(
  book: BookPlotFusionBookRef
): void {
  intents.delete(key(book));
}

export function getBookPlotFusionFocus(
  book: BookPlotFusionBookRef
): BookPlotFusionFocus | undefined {
  const intent = intents.get(key(book));
  if (!intent) return undefined;
  const focusedNodeIds = intent.fullTree
    ? intent.enabledNodeIds
    : intent.focusedNodeIds?.length
      ? intent.focusedNodeIds
      : intent.focusedNodeId
        ? [intent.focusedNodeId]
        : undefined;
  return {
    view: "fusion",
    ...(focusedNodeIds?.length ? { focusedNodeIds } : {})
  };
}
