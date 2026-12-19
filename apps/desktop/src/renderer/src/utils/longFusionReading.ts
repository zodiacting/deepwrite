import {
  longChapterBodyFileId,
  longChapterCardFileId,
  type LongWorkspaceIndexResult,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import { orderedGuideCards } from "./longWritingGuide";
import {
  fusionBodyLimit,
  type FusionPassage,
  type FusionSource
} from "./longFusionTrial";

export interface FusionReadingTarget {
  number: number;
  title: string;
  relation: FusionPassage["relation"];
  fileId: string;
  updatedAt: string;
  thread?: string;
}

/** Resolve concrete planning links only. No manuscript reads or guessed body offsets. */
export function fusionReadingPlan(
  source: FusionSource,
  { bookId, workspaceIndex: index }: LongWorkspaceIndexResult
) {
  const anchor = source.card;
  if (
    source.stale ||
    anchor?.status !== "ready" ||
    !anchor.updatedAt ||
    bookId !== source.bookId ||
    index.bookId !== bookId ||
    index.updatedAt !== source.updatedAt
  )
    throw new Error("Reference changed");
  const { plot } = index;
  const cards = orderedGuideCards(plot.volumes, plot.chapterCards);
  const order = new Map(cards.map(({ id }, i) => [id, i]));
  const chapters = new Map(index.chapters.map((c) => [c.chapterCardId, c]));
  const center = order.get(anchor.id);
  const file = chapters.get(anchor.id)?.card;
  if (
    center === undefined ||
    cards[center]?.title !== anchor.title ||
    file?.id !== longChapterCardFileId(anchor.id) ||
    file.updatedAt !== anchor.updatedAt
  )
    throw new Error("Card changed");

  const target = (
    i: number,
    relation: FusionPassage["relation"],
    thread?: string
  ): FusionReadingTarget | undefined => {
    const card = cards[i];
    if (!card) return;
    const chapter = chapters.get(card.id);
    if (chapter?.bodyStatus !== "written") return;
    const { id, updatedAt } = chapter.body;
    if (!updatedAt || id !== longChapterBodyFileId(card.id))
      throw new Error("Invalid chapter");
    return {
      number: i + 1,
      title: card.title,
      relation,
      fileId: id,
      updatedAt,
      ...(thread && { thread })
    };
  };
  const placements = new Map(plot.narrativePlacements.map((p) => [p.id, p]));
  type Link = { target: FusionReadingTarget; rank: number };
  let before: Link | undefined;
  let after: Link | undefined;
  for (const line of plot.foreshadowing) {
    if (line.status === "abandoned") continue;
    const positions = line.beats.flatMap((beat) => {
      const placement = beat.placementId
        ? placements.get(beat.placementId)
        : undefined;
      if (beat.status === "missed" || placement?.status === "missed") return [];
      const id = beat.chapterCardId ?? placement?.chapterCardId;
      const i = id ? order.get(id) : undefined;
      return i === undefined ? [] : [{ i, type: beat.type }];
    });
    if (!positions.some((p) => p.i === center)) continue;
    for (const { i, type } of positions) {
      if (i === center) continue;
      const earlier = i < center;
      const item = target(i, earlier ? "before" : "after", line.title);
      if (!item) continue;
      // A distant plant or reveal beats a nearby reminder. Ties go to the nearer chapter.
      const preferred = earlier
        ? ["source", "plant"]
        : ["reveal", "payoff", "aftermath"];
      const rank =
        (preferred.includes(type) ? 0 : cards.length) + Math.abs(i - center);
      if (earlier && (!before || rank < before.rank))
        before = { target: item, rank };
      if (!earlier && (!after || rank < after.rank))
        after = { target: item, rank };
    }
  }
  return [
    before?.target ?? target(center - 1, "previous"),
    target(center, "anchor"),
    after?.target ?? target(center + 1, "next")
  ].filter((item): item is FusionReadingTarget => Boolean(item));
}

export async function readFusionPage(
  api: Pick<MaomaoxiezuoApi["long"], "readDocument">,
  bookId: string,
  target: Pick<FusionReadingTarget, "fileId" | "updatedAt">,
  offset: number
) {
  const { fileId, updatedAt } = target;
  if (!Number.isSafeInteger(offset) || offset < 0)
    throw new Error("Invalid offset");
  const page = await api.readDocument({
    bookId,
    fileId,
    offset,
    maxCharacters: fusionBodyLimit
  });
  const size = [...page.content].length;
  if (
    page.bookId !== bookId ||
    page.file.id !== fileId ||
    page.file.updatedAt !== updatedAt ||
    page.offset !== offset ||
    !size ||
    size > fusionBodyLimit ||
    !Number.isSafeInteger(page.totalCharacters) ||
    offset + size > page.totalCharacters ||
    page.nextOffset !==
      (offset + size < page.totalCharacters ? offset + size : null)
  )
    throw new Error("Invalid manuscript page");
  return page;
}

export async function readFusionPassage(
  api: Pick<MaomaoxiezuoApi["long"], "readDocument">,
  bookId: string,
  target: FusionReadingTarget
): Promise<FusionPassage> {
  const { number, title, relation } = target;
  const page = await readFusionPage(api, bookId, target, 0);
  if (!page.content.trim()) throw new Error("Empty manuscript page");
  return {
    number,
    title,
    relation,
    excerpt: page.content.trim(),
    partial: page.nextOffset !== null
  };
}
