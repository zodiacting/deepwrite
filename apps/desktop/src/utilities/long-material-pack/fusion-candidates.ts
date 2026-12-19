import type {
  LongMaterialSource,
  LongMaterialSourceChapter
} from "@maomaoxiezuo/contracts";
import { MATERIAL_CATALOG_FIRST_PAGE } from "../material-query-scope";

type Chapter = Pick<LongMaterialSourceChapter, "id" | "number">;
type Source = Pick<LongMaterialSource, "bookId"> & {
  chapters: readonly Chapter[];
};
type ChapterIndex = ReadonlyMap<string, ReadonlyMap<string, number>>;

/** Index only the chapters Core has made available for this selection. */
export function indexFusionChapters(sources: readonly Source[]): ChapterIndex {
  return new Map(
    sources.map(({ bookId, chapters }) => [
      bookId,
      new Map(chapters.map(({ id, number }) => [id, number]))
    ])
  );
}

/** A proposed mechanism, not a verified reader reaction. Tags are shared across books. */
export interface FusionGene {
  bookId: string;
  chapterIds: readonly string[];
  mechanism: string;
  needs: readonly string[];
  provides: readonly string[];
  effects: readonly string[];
}

interface FusionMatch {
  bookId: string;
  chapters: Chapter[];
  mechanism: string;
  meetsAnchorNeeds: string[];
  usesAnchorSupply: string[];
  sharedEffects: string[];
}

function references(
  index: ChapterIndex,
  gene: FusionGene
): Chapter[] | undefined {
  const book = index.get(gene.bookId);
  if (!book || !gene.chapterIds.length) return;
  const chapters: Chapter[] = [];
  for (const id of new Set(gene.chapterIds)) {
    const number = book.get(id);
    if (number === undefined) return;
    chapters.push({ id, number });
  }
  return chapters;
}

const normalize = (text: string) => text.normalize("NFKC").trim().toLowerCase();
const tags = (labels: readonly string[]) =>
  new Set(labels.map(normalize).filter(Boolean));
function overlap(anchor: ReadonlySet<string>, labels: readonly string[]) {
  return [...tags(labels)].filter((label) => anchor.has(label));
}

/**
 * Match one anchor against annotated candidates, not all pairs in the library.
 * Prefer new links, then coverage, then a new source. Preserve the caller's
 * ranking on ties. No inferred synonyms, popularity scores or filler results.
 */
export function fusionShortlist(
  index: ChapterIndex,
  anchor: FusionGene,
  pool: readonly FusionGene[],
  limit: number
): FusionMatch[] {
  const anchorKey = normalize(anchor.mechanism);
  if (
    !Number.isSafeInteger(limit) ||
    limit <= 0 ||
    !anchorKey ||
    !references(index, anchor)
  )
    return [];
  const needs = tags(anchor.needs);
  const supply = tags(anchor.provides);
  const effects = tags(anchor.effects);
  const candidates: { key: string; match: FusionMatch; links: string[] }[] = [];
  for (const gene of pool) {
    const key = normalize(gene.mechanism);
    if (!key || key === anchorKey || gene.bookId === anchor.bookId) continue;
    const chapters = references(index, gene);
    if (!chapters) continue;
    const meetsAnchorNeeds = overlap(needs, gene.provides);
    const usesAnchorSupply = overlap(supply, gene.needs);
    const sharedEffects = overlap(effects, gene.effects);
    const links = [
      ...meetsAnchorNeeds.map((tag) => `needs:${tag}`),
      ...usesAnchorSupply.map((tag) => `supply:${tag}`),
      ...sharedEffects.map((tag) => `effects:${tag}`)
    ];
    if (!links.length) continue;
    const match = {
      bookId: gene.bookId,
      chapters,
      mechanism: gene.mechanism.trim(),
      meetsAnchorNeeds,
      usesAnchorSupply,
      sharedEffects
    };
    candidates.push({ key, match, links });
  }

  const result: FusionMatch[] = [];
  const usedBooks = new Set<string>();
  const usedMechanisms = new Set<string>();
  const covered = new Set<string>();
  while (result.length < Math.min(limit, MATERIAL_CATALOG_FIRST_PAGE)) {
    let best: (typeof candidates)[number] | undefined;
    let bestNewLinks = -1;
    for (const candidate of candidates) {
      if (usedMechanisms.has(candidate.key)) continue;
      const { links, match } = candidate;
      const fresh = links.reduce(
        (count, link) => count + Number(!covered.has(link)),
        0
      );
      if (best) {
        const priority =
          fresh - bestNewLinks ||
          links.length - best.links.length ||
          Number(usedBooks.has(best.match.bookId)) -
            Number(usedBooks.has(match.bookId));
        if (priority <= 0) continue;
      }
      best = candidate;
      bestNewLinks = fresh;
    }
    if (!best) break;
    usedMechanisms.add(best.key);
    usedBooks.add(best.match.bookId);
    for (const link of best.links) covered.add(link);
    result.push(best.match);
  }
  return result;
}
