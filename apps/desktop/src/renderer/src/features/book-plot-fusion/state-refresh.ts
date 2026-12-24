import type { BookPlotFusionBookRef } from "@maomaoxiezuo/contracts/renderer";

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
