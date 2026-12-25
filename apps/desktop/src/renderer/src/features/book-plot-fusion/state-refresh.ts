import type {
  BookPlotFusionApi,
  BookPlotFusionBookRef,
  BookPlotFusionState
} from "@maomaoxiezuo/contracts/renderer";

const EVENT_NAME = "maomaoxiezuo:book-plot-fusion-state-changed";

export function notifyBookPlotFusionStateChanged(
  book: BookPlotFusionBookRef
): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined")
    return;
  window.dispatchEvent(
    new CustomEvent<BookPlotFusionBookRef>(EVENT_NAME, { detail: book })
  );
}

export function onBookPlotFusionStateChanged(
  listener: (book: BookPlotFusionBookRef) => void
): () => void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined")
    return () => undefined;
  const handle = (event: Event) => {
    if (event instanceof CustomEvent)
      listener(event.detail as BookPlotFusionBookRef);
  };
  window.addEventListener(EVENT_NAME, handle);
  return () => window.removeEventListener(EVENT_NAME, handle);
}

// Only acknowledged additions can start downloads. Preview and planning share
// the Main reader's authorized chapter cache, including in-flight downloads.
export async function prefetchAddedReferences(
  api: Pick<BookPlotFusionApi, "prefetchReferenceBlocks">,
  before: BookPlotFusionState,
  after: BookPlotFusionState
): Promise<void> {
  const seen = new Set(before.tree.map(({ blockId }) => blockId));
  const references = after.tree.flatMap(({ blockId }) => {
    if (seen.has(blockId)) return [];
    seen.add(blockId);
    const ref = after.blocks[blockId]?.sourceRef;
    return ref?.kind === "reference" ? [ref] : [];
  });
  const batchSize = 256; // prefetchReferenceBlocks request limit
  for (let start = 0; start < references.length; start += batchSize) {
    try {
      await api.prefetchReferenceBlocks({
        blocks: references.slice(start, start + batchSize)
      });
    } catch {
      // Warming is best-effort. On-demand reads retry and surface any error.
    }
  }
}
