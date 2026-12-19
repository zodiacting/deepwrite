import { fusionWords } from "./fusionWords";
import {
  longChapterCardFileId,
  type MaomaoxiezuoApi,
  type LongSearchHit
} from "@maomaoxiezuo/contracts/renderer";
import { fusionCardLimit, type FusionMatch } from "./longFusionTrial";

export const fusionTermLimit = 3;
/** Suggestions only. The author sees and can edit the literal queries before searching. */
export function suggestFusionTerms(text: string): string {
  return fusionWords(text, fusionTermLimit).join(" ");
}

export function fusionTerms(text: string): string[] {
  const terms = new Map<string, string>();
  for (const term of text.normalize("NFC").split(/[\s,，、;；]+/u)) {
    if (term && !terms.has(term.toLowerCase()))
      terms.set(term.toLowerCase(), term);
  }
  return [...terms.values()];
}

export type CardChapters = readonly { id: string; title: string }[];
export interface FusionQuery {
  word: string;
  cursor?: string;
}
interface Occurrence extends Pick<LongSearchHit, "start" | "end" | "snippet"> {
  word: string;
}
export interface FusionSuggestion {
  id: string;
  title: string;
  number: number;
  snippet: string;
  match: FusionMatch;
}

// Only credit co-occurrences that fit inside a single preview. Repeating
// the same word dozens of times is not evidence of a stronger connection.
function bestWindow(hits: Occurrence[]) {
  hits.sort((a, b) => a.start - b.start);
  let best: Occurrence[] = [];
  for (const first of hits) {
    const unique = new Map<string, Occurrence>();
    for (const hit of hits) {
      if (
        hit.start < first.start ||
        hit.end - first.start > fusionCardLimit ||
        unique.has(hit.word)
      )
        continue;
      unique.set(hit.word, hit);
    }
    if (unique.size > best.length) best = [...unique.values()];
    if (best.length === fusionTermLimit) break;
  }
  const start = best[0]!.start;
  const end = Math.max(...best.map((h) => h.end));
  const offset = Math.max(
    0,
    start - Math.floor((fusionCardLimit - (end - start)) / 2)
  );
  return {
    snippet: best[0]!.snippet.replace(/\s+/gu, " ").trim(),
    match: {
      offset,
      hits: best.map(({ word, start, end }) => ({ word, start, end }))
    }
  };
}

/** One bounded Core page per term. Never retain a non-card result or a local path. */
export async function findFusionCards(
  api: Pick<MaomaoxiezuoApi["long"], "search">,
  bookId: string,
  chapters: CardChapters,
  queries: readonly FusionQuery[],
  active: () => boolean
) {
  if (!queries.length || queries.length > fusionTermLimit)
    throw new RangeError("Invalid term count");
  const groups = new Map<string, Occurrence[]>();
  const next: FusionQuery[] = [];
  for (const { word, cursor } of queries) {
    if (!active()) return;
    const page = await api.search({
      bookId,
      scope: "plot_design",
      query: word,
      limit: 24,
      maxSnippetCharacters: 144,
      ...(cursor && { cursor })
    });
    if (!active()) return;
    if (
      page.bookId !== bookId ||
      page.scope !== "plot_design" ||
      page.query !== word ||
      (cursor && cursor === page.nextCursor)
    )
      throw new Error("Mismatched search page");
    if (page.nextCursor) next.push({ word, cursor: page.nextCursor });
    for (const { fileId, root, start, end, snippet } of page.hits) {
      if (
        root !== "plot_design" ||
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 0 ||
        end <= start ||
        end - start > fusionCardLimit
      )
        continue;
      const group = groups.get(fileId) ?? [];
      group.push({ word, start, end, snippet });
      groups.set(fileId, group);
    }
  }
  const picks: FusionSuggestion[] = [];
  if (groups.size) {
    for (const [i, { id, title }] of chapters.entries()) {
      const hits = groups.get(longChapterCardFileId(id));
      if (hits) picks.push({ id, title, number: i + 1, ...bestWindow(hits) });
    }
  }
  picks.sort(
    (a, b) => b.match.hits.length - a.match.hits.length || a.number - b.number
  );
  return { picks: picks.slice(0, 3), next };
}

export function matchesFusionPreview(content: string, match: FusionMatch) {
  const chars = [...content];
  return match.hits.every(
    ({ start, end, word }) =>
      start >= match.offset &&
      end <= match.offset + chars.length &&
      chars
        .slice(start - match.offset, end - match.offset)
        .join("")
        .normalize("NFC")
        .toLowerCase() === word.toLowerCase()
  );
}
