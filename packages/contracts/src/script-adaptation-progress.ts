import { AdaptationProductionSchema } from "./script-adaptation";
import { z } from "zod";
import type { CatalogDraftSection, CatalogIndexSnapshot } from "./catalog";

export type AdaptationGuideBook = Extract<
  CatalogIndexSnapshot["books"][number],
  { bookType: "script" }
>;
const EvidenceSchema = z.record(z.string().min(1), z.string().min(1));
const ConfirmationSchema = z
  .object({
    at: z.string().datetime(),
    evidence: EvidenceSchema
  })
  .strict();
export const AdaptationCheckpointSchema = z
  .object({
    version: z.literal(1),
    production: AdaptationProductionSchema.optional(),
    plan: ConfirmationSchema.optional(),
    readThrough: ConfirmationSchema.optional()
  })
  .strict();
export type AdaptationCheckpoint = z.infer<typeof AdaptationCheckpointSchema>;

const START = "<!-- maomao-adaptation-checkpoint\n";
const END = "\n-->";
const checkpointPattern =
  /<!-- maomao-adaptation-checkpoint\r?\n([\s\S]*?)\r?\n-->/gu;

/** Kept inside the existing progress document; legacy progress needs no migration. */
export function readAdaptationCheckpoint(
  content: string
): AdaptationCheckpoint {
  if (!content.includes("<!-- maomao-adaptation-checkpoint"))
    return { version: 1 };
  const matches = [...content.matchAll(checkpointPattern)];
  if (
    matches.length !== 1 ||
    content.split("<!-- maomao-adaptation-checkpoint").length !== 2 ||
    matches[0]![1]!.length > 100_000
  )
    throw new Error("Invalid adaptation checkpoint");
  return AdaptationCheckpointSchema.parse(JSON.parse(matches[0]![1]!));
}

/** Agent-generated progress edits can neither create nor alter author confirmations. */
export function preserveAdaptationCheckpoint(
  before: string,
  proposed: string
): string {
  readAdaptationCheckpoint(before);
  readAdaptationCheckpoint(proposed);
  const oldBlock = [...before.matchAll(checkpointPattern)][0]?.[0];
  if (oldBlock && [...proposed.matchAll(checkpointPattern)].length)
    return proposed.replace(checkpointPattern, () => oldBlock);
  const without = proposed.replace(checkpointPattern, "");
  return oldBlock
    ? `${without}${without.endsWith("\n") ? "" : "\n"}\n${oldBlock}\n`
    : without;
}

export function writeAdaptationCheckpoint(
  content: string,
  checkpoint: AdaptationCheckpoint
): string {
  readAdaptationCheckpoint(content); // Never erase malformed or duplicate author records.
  const block = `${START}${JSON.stringify(AdaptationCheckpointSchema.parse(checkpoint))}${END}`;
  return [...content.matchAll(checkpointPattern)].length
    ? content.replace(checkpointPattern, () => block)
    : `${content}${content.endsWith("\n") ? "" : "\n"}\n${block}\n`;
}

export function adaptationPlanEvidence(
  book: AdaptationGuideBook
): Record<string, string> {
  const ids = new Set([
    "character_design",
    "plot_design",
    "plot_refine",
    "outline"
  ]);
  if (book.characterStructure.format === "list")
    book.characterStructure.items.forEach(({ id }) => ids.add(id));
  if (book.plotStructure.format === "list")
    book.plotStructure.items.forEach(({ id }) => ids.add(id));
  return Object.fromEntries(
    book.documents
      .filter(({ id }) => ids.has(id))
      .map(({ id, contentStamp }) => [id, contentStamp])
  );
}

/** A separate, approved first episode can follow the empty default slot.
 * This changes presentation and counting only. Never reuse or delete a file. */
export function scriptEpisodeOffset(
  sections: readonly CatalogDraftSection[]
): 0 | 1 {
  const [starter, first] = sections;
  const hasText = (file: CatalogDraftSection["body"]) =>
    Boolean(file.content || ("contentBytes" in file && file.contentBytes));
  return starter?.id === "episode-1" &&
    starter.title === "第一集" &&
    !starter.wordCountRequirement &&
    (starter.season ?? 1) === 1 &&
    !hasText(starter.body) &&
    !hasText(starter.characterState) &&
    first &&
    (first.season ?? 1) === 1 &&
    /^第(?:0*1|一)集/u.test(first.title) &&
    hasText(first.body)
    ? 1
    : 0;
}

/** Only the first consecutive saved episodes qualify for the trial read-through. */
export function adaptationTrialEvidence(
  book: AdaptationGuideBook
): Record<string, string> {
  const evidence: Record<string, string> = {};
  const start = scriptEpisodeOffset(book.draft.sections);
  for (const section of book.draft.sections.slice(start, start + 3)) {
    if (!section.body.contentBytes) break;
    evidence[section.body.id] = section.body.contentStamp;
    evidence[section.characterState.id] = section.characterState.contentStamp;
  }
  return evidence;
}

export function sameAdaptationEvidence(
  a: Record<string, string> | undefined,
  b: Record<string, string>
): boolean {
  return Boolean(
    a &&
    Object.keys(b).length &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(b).every(([id, stamp]) => a[id] === stamp)
  );
}
