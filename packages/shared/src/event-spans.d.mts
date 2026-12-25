/** One-based, inclusive positions, not source chapter numbers or final events. */
export function eventSpans(
  chapters: readonly {
    text: string;
    title: string;
    volume?: string | undefined;
  }[],
  book: { runs: readonly (readonly [number, number])[] },
  options?: { requireContinuity?: boolean; characterNames?: Iterable<string> }
): [number, number][];
export function heading(title: string): string;
export function pairs(text: string): string[];
