import type { Writable } from "node:stream";

type StandardStreamName = "stdout" | "stderr";

/** A launcher may exit while the desktop keeps running with inherited pipes. */
export function guardStandardStreamErrors(
  streams: Record<StandardStreamName, Writable>,
  onPipeClosed: (stream: StandardStreamName) => void
): () => void {
  const cleanups = Object.entries(streams).map(([name, stream]) => {
    let reported = false;
    const handleError = (error: NodeJS.ErrnoException) => {
      if (error.code !== "EPIPE") throw error;
      if (!reported) {
        reported = true;
        // Never write diagnostics back to the disconnected console.
        onPipeClosed(name as StandardStreamName);
      }
    };
    stream.on("error", handleError);
    return () => stream.removeListener("error", handleError);
  });
  return () => cleanups.forEach((cleanup) => cleanup());
}
