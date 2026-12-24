import type { BookPlotFusionBookRef } from "@maomaoxiezuo/contracts/renderer";

const TARGETS_CHANGED = "maomaoxiezuo:book-plot-fusion-targets-changed";

export function notifyBookPlotFusionTargetsChanged(
  book: BookPlotFusionBookRef
): void {
  window.dispatchEvent(
    new CustomEvent<BookPlotFusionBookRef>(TARGETS_CHANGED, { detail: book })
  );
}

export function onBookPlotFusionTargetsChanged(
  listener: (book: BookPlotFusionBookRef) => void
): () => void {
  const handle = (event: Event) => {
    if (event instanceof CustomEvent)
      listener(event.detail as BookPlotFusionBookRef);
  };
  window.addEventListener(TARGETS_CHANGED, handle);
  return () => window.removeEventListener(TARGETS_CHANGED, handle);
}
