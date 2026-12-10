import { auditProseAiSignals } from "./prose-quality/prose-ai-signals";
import {
  splitProseBody,
  nonWhitespaceLength
} from "./prose-quality/prose-paragraphs";
import type { ProseGenreTier } from "./prose-quality/prose-genre-tier";

/** Pick a contiguous, clean 500–800-character window; never cut a sentence. */
export function extractBookChapterStyleAnchorExcerpt(
  text: string,
  tier?: ProseGenreTier,
  range = { min: 500, max: 800 }
): string | null {
  const { paragraphs } = splitProseBody(text);
  const rejected = new Set(
    auditProseAiSignals(text, tier)
      .hits.filter((hit) => hit.needsEdit)
      .map((hit) => hit.paragraph)
  );
  for (let start = 0; start < paragraphs.length; start++) {
    const selected: string[] = [];
    let size = 0;
    for (let index = start; index < paragraphs.length; index++) {
      const paragraph = paragraphs[index]!.trim();
      if (
        rejected.has(index + 1) ||
        /[【】]|^\s*(?:```|#{1,6}\s|\|)/u.test(paragraph) ||
        nonWhitespaceLength(paragraph) < 8
      )
        break;
      const next = nonWhitespaceLength(paragraph);
      if (size + next > range.max) break;
      selected.push(paragraph);
      size += next;
      if (size >= range.min && /[。！？!?…][”」』"]?$/u.test(paragraph))
        return selected.join("\n\n");
    }
  }
  return null;
}

/** Shared metadata-only recognition for author-supplied style references. */
export function isUserStyleSample(item: {
  title: string;
  metadata?: { name?: string | undefined } | undefined;
}): boolean {
  return /样章|文风|范文|仿写|参考章|笔风|style|exemplar|sample/iu.test(
    `${item.title} ${item.metadata?.name ?? ""}`
  );
}
