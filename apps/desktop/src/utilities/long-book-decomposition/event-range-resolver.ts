import type {
  DecompositionChapterEvent,
  DecompositionResolvedChapterEvent
} from "@maomaoxiezuo/contracts";
import { codePointLength, makeRange } from "../story-block-library/ranges";
import { decompositionExcerptMatcher } from "./excerpt-match";

function orderedAnchorPair(
  starts: Generator<[number, number]>,
  ends: Generator<[number, number]>
): [number, number] | undefined {
  const start = starts.next().value;
  const nextStart = starts.next().value;
  let pair: [number, number] | undefined;
  for (const end of ends) {
    if (!start || end[0] <= start[0] || end[1] < start[1]) continue;
    if (pair || (nextStart && nextStart[0] < end[0] && nextStart[1] <= end[1]))
      return undefined;
    pair = [start[0], end[1]];
  }
  return pair;
}

export function resolveChapterEventRanges(
  chapterId: string,
  chapterOrder: number,
  chapterText: string,
  chapterEvents: readonly DecompositionChapterEvent[] = [],
  options: {
    segment?: { start: number; end: number; index: number };
    fallback?: Pick<DecompositionChapterEvent, "title" | "summary">;
  } = {}
): DecompositionResolvedChapterEvent[] {
  const { segment, fallback } = options;
  const chapter = {
    chapterId,
    order: chapterOrder,
    text: chapterText,
    title: ""
  };
  const length = codePointLength(chapterText);
  const full = length
    ? makeRange(chapter, 0, length, "full_chapter")
    : undefined;
  if (!chapterEvents.length) {
    const title = `第${chapterOrder}章`;
    return [
      {
        localId: segment ? `event-${segment.index}-0` : "chapter",
        ...(fallback ?? { title, summary: title }),
        resolvedRange: full
      }
    ];
  }
  const offset = segment?.start ?? 0;
  const match = decompositionExcerptMatcher(
    chapterText.slice(offset, segment?.end)
  );
  let cursor = 0;
  const ids = new Set(chapterEvents.map(({ localId }) => localId));
  const seen = new Set<string>();
  return chapterEvents.map(
    (
      {
        localId,
        title,
        summary,
        eventThread,
        startAnchor,
        endAnchor,
        characters,
        conflict,
        hookOrPayoff,
        tags
      },
      index
    ) => {
      const pair =
        (chapterEvents.length > 1 || segment) && startAnchor && endAnchor
          ? orderedAnchorPair(
              match.matches(startAnchor, cursor),
              match.matches(endAnchor, cursor)
            )
          : undefined;
      let resolvedRange = full;
      if (pair) {
        const from = codePointLength(chapterText.slice(0, offset + pair[0]));
        const to =
          from +
          codePointLength(
            chapterText.slice(offset + pair[0], offset + pair[1])
          );
        if (from < to) {
          resolvedRange = makeRange(chapter, from, to, "verified_event");
          cursor = pair[1];
        }
      }
      // A long chapter can have several independently submitted reading cards.
      let id = segment ? `event-${segment.index}-${index}` : localId;
      if (seen.has(id)) {
        id = `event-${index}`;
        while (ids.has(id) || seen.has(id)) id += "-";
      }
      seen.add(id);
      return {
        localId: id,
        title,
        summary,
        ...(eventThread ? { eventThread } : {}),
        startAnchor,
        endAnchor,
        characters,
        conflict,
        hookOrPayoff,
        tags,
        resolvedRange
      };
    }
  );
}
