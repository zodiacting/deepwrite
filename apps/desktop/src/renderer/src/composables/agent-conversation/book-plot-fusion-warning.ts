import type { BookPlotFusionBookRef } from "@maomaoxiezuo/contracts/renderer";

export interface BookPlotFusionPrefixWarning {
  book: BookPlotFusionBookRef;
  warning: string | null;
}

const EVENT_NAME = "maomaoxiezuo:book-plot-fusion-prefix-warning";

export function notifyBookPlotFusionPrefixWarning(
  detail: BookPlotFusionPrefixWarning
): void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined")
    return;
  window.dispatchEvent(
    new CustomEvent<BookPlotFusionPrefixWarning>(EVENT_NAME, { detail })
  );
}

export function onBookPlotFusionPrefixWarning(
  listener: (detail: BookPlotFusionPrefixWarning) => void
): () => void {
  if (typeof window === "undefined" || typeof CustomEvent === "undefined")
    return () => undefined;
  const handle = (event: Event) => {
    if (event instanceof CustomEvent)
      listener(event.detail as BookPlotFusionPrefixWarning);
  };
  window.addEventListener(EVENT_NAME, handle);
  return () => window.removeEventListener(EVENT_NAME, handle);
}
