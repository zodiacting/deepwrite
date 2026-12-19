import { z } from "zod";
import type { FusionCaseCatalog } from "./fusion-cases";
export * from "./fusion-cases";
import {
  FusionStorySchema,
  type DeskRequest,
  type DeskResponse
} from "./fusion-desk";
export * from "./fusion-desk";
import type { FusionProgressRequest, FusionProgress } from "./fusion-progress";
export * from "./fusion-progress";

export const FUSION_LIBRARY_MAX_NOTES = 100;
export const FUSION_LIBRARY_MAX_BOOKS = 200;
export const FusionLibraryScopeSchema = z.enum(["personal", "book"]);
export type FusionLibraryScope = z.infer<typeof FusionLibraryScopeSchema>;
const NoteSchema = z.string().trim().min(1).max(240);
const BookIdSchema = z.string().trim().min(3).max(160);
export const FusionLibrarySnapshotSchema = z
  .object({
    version: z.literal(1),
    personal: z.array(NoteSchema).max(FUSION_LIBRARY_MAX_NOTES),
    books: z.record(
      BookIdSchema,
      z.array(NoteSchema).max(FUSION_LIBRARY_MAX_NOTES)
    )
  })
  .strict();
export type FusionLibrarySnapshot = z.infer<typeof FusionLibrarySnapshotSchema>;
export const FusionLibrarySaveSchema = z
  .object({
    scope: FusionLibraryScopeSchema,
    bookId: BookIdSchema,
    text: NoteSchema
  })
  .strict();
export type FusionLibrarySave = z.infer<typeof FusionLibrarySaveSchema>;
export const FusionLibraryRemoveSchema = FusionLibrarySaveSchema;
export type FusionLibraryRemove = FusionLibrarySave;
export const FusionLibrarySaveResultSchema = z
  .object({ changed: z.boolean(), snapshot: FusionLibrarySnapshotSchema })
  .strict();
export type FusionLibrarySaveResult = z.infer<
  typeof FusionLibrarySaveResultSchema
>;

// A private idea is not a short note or a book. Versions are immutable; the
// latest saved revision and the author's chosen parent can be different.
export const FUSION_IDEA_LIMITS = {
  title: 256,
  genre: 120,
  synopsis: 5000,
  hook: 2000,
  elements: 4000,
  relationships: 4000,
  conflict: 3000,
  opening: 8000,
  arc: 12000,
  questions: 3000
} as const;
const field = (key: keyof typeof FUSION_IDEA_LIMITS) =>
  z.string().trim().max(FUSION_IDEA_LIMITS[key]);
export const FusionIdeaDraftSchema = z
  .object({
    title: field("title").min(1),
    genre: field("genre"),
    synopsis: field("synopsis"),
    hook: field("hook"),
    elements: field("elements"),
    relationships: field("relationships"),
    conflict: field("conflict"),
    opening: field("opening"),
    arc: field("arc"),
    questions: field("questions")
  })
  .strict()
  .refine((draft) =>
    Object.entries(draft).some(
      ([key, value]) => key !== "title" && key !== "genre" && value.length > 0
    )
  );
export type FusionIdeaDraft = z.infer<typeof FusionIdeaDraftSchema>;
// Only the author's reviewed decisions are durable. Source quotes, conflicts and
// field suggestions belong to the in-memory review, never the version file.
const decision = z.strictObject({
  topic: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(320),
  status: z.enum(["confirmed", "rejected", "pending", "alternative"])
});
export type FusionDecision = z.infer<typeof decision>;
export const decisionKey = (text: string) =>
  text.normalize("NFKC").replace(/\s+/gu, "").toLowerCase();
export const FusionDecisionsSchema = z
  .array(decision)
  .max(48)
  .refine((rows) => {
    const seen = new Set<string>();
    const active = new Set<string>();
    for (const row of rows) {
      const topic = decisionKey(row.topic);
      const key = JSON.stringify([topic, decisionKey(row.text)]);
      if (seen.has(key)) return false;
      seen.add(key);
      if (row.status === "confirmed") {
        if (active.has(topic)) return false;
        active.add(topic);
      }
    }
    return true;
  });
// The fork is an explicit alternative to a *single* active choice. Both the
// renderer preview and the atomic store write use the same transformation.
export function fusionFork(
  rows: FusionDecision[],
  index: number
): FusionDecision[] | undefined {
  const alt = rows[index];
  if (alt?.status !== "alternative") return;
  const current = rows.findIndex(
    (row) =>
      row.status === "confirmed" &&
      decisionKey(row.topic) === decisionKey(alt.topic)
  );
  if (current < 0) return;
  return rows.map((row, i) => {
    if (i === index) return { ...row, status: "confirmed" };
    if (i === current) return { ...row, status: "alternative" };
    return row;
  });
}
const evidence = {
  source: z.number().int().min(1).max(13),
  quote: z.string().trim().min(1).max(160),
  conflict: z.string().trim().max(300)
};
export const FusionReviewSchema = z.strictObject({
  decisions: z.array(decision.extend(evidence)).max(16),
  edits: z
    .array(
      z.strictObject({
        field: z.enum([
          "synopsis",
          "hook",
          "elements",
          "relationships",
          "conflict",
          "opening",
          "arc",
          "questions"
        ]),
        value: z.string().trim().min(1).max(12000),
        ...evidence
      })
    )
    .max(8)
});
export type FusionReview = z.infer<typeof FusionReviewSchema>;

const id = z.string().uuid();
const version = z
  .object({
    id,
    parentId: id.nullable(),
    savedAt: z.number().int().positive(),
    draft: FusionIdeaDraftSchema,
    decisions: FusionDecisionsSchema.optional()
  })
  .strict();
const idea = z
  .object({ id, versions: z.array(version).min(1).max(100) })
  .strict()
  .refine(({ versions }) => {
    const seen = new Set<string>();
    for (const v of versions) {
      if (
        seen.has(v.id) ||
        (v.parentId === null ? seen.size !== 0 : !seen.has(v.parentId))
      )
        return false;
      seen.add(v.id);
    }
    return true;
  });
export type FusionIdea = z.infer<typeof idea>;
const shelfKey = z.string().regex(/^[0-9a-f]{64}$/);
export const FusionIdeaShelfSchema = z
  .object({ version: z.literal(1), shelfKey, ideas: z.array(idea).max(200) })
  .strict()
  .refine(({ ideas }) => new Set(ideas.map((i) => i.id)).size === ideas.length);
export type FusionIdeaShelf = z.infer<typeof FusionIdeaShelfSchema>;
export const FusionIdeaChangeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("create"),
      shelfKey,
      draft: FusionIdeaDraftSchema,
      decisions: FusionDecisionsSchema.optional()
    })
    .strict(),
  z
    .object({
      action: z.literal("append"),
      shelfKey,
      ideaId: id,
      expectedHead: id,
      parentId: id,
      branchIndex: z.number().int().min(0).max(47).optional(),
      draft: FusionIdeaDraftSchema,
      decisions: FusionDecisionsSchema.optional()
    })
    .strict(),
  z
    .object({
      action: z.literal("delete"),
      shelfKey,
      ideaId: id,
      expectedHead: id
    })
    .strict()
]);
export type FusionIdeaChange = z.infer<typeof FusionIdeaChangeSchema>;
export const FusionIdeaResultSchema = z
  .object({
    status: z.enum(["saved", "duplicate", "deleted", "conflict", "full"]),
    shelf: FusionIdeaShelfSchema
  })
  .strict();
export type FusionIdeaResult = z.infer<typeof FusionIdeaResultSchema>;

const GeneIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const GeneLocaleSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    rule: z.string().trim().min(1).max(800),
    genres: z.string().trim().min(1).max(160),
    craft: z.string().trim().min(1).max(1000),
    example: z.string().trim().min(1).max(1000)
  })
  .strict();
// Anonymous, bounded observations only: no source text, paths or book identifiers.
const StorySignalSchema = z
  .object({
    beat: z.number().int().min(0).max(3),
    phase: z.number().int().min(0).max(2),
    follow: z.number().int().min(0).max(6),
    gap: z.number().int().min(1).max(190),
    support: z.number().int().min(1).max(9999999)
  })
  .strict();
const OfficialGeneSchema = z
  .object({
    id: GeneIdSchema,
    zh: GeneLocaleSchema,
    en: GeneLocaleSchema,
    signal: StorySignalSchema.optional()
  })
  .strict();
const FusionPairSchema = z
  .object({
    ids: z.tuple([GeneIdSchema, GeneIdSchema]),
    zh: z.string().trim().min(1).max(1200),
    en: z.string().trim().min(1).max(1200)
  })
  .strict();
export const OfficialFusionCatalogSchema = z
  .object({
    schemaVersion: z.literal(1),
    version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/),
    rhythms: z
      .array(z.array(z.number().int().min(0).max(11)).length(6))
      .min(3)
      .max(200)
      .optional(),
    stories: z
      .array(FusionStorySchema)
      .min(1)
      .max(66)
      .refine(
        (rows) =>
          new Set(rows.map((r) => r.title)).size === rows.length &&
          new Set(rows.map((r) => r.hook)).size === rows.length
      )
      .optional(),
    cards: z.array(OfficialGeneSchema).max(200),
    pairs: z.array(FusionPairSchema).max(500)
  })
  .strict()
  .superRefine((catalog, context) => {
    if (
      !catalog.cards.length &&
      !catalog.stories?.length &&
      !catalog.rhythms?.length
    )
      context.addIssue({
        code: "custom",
        path: ["cards"],
        message: "No material"
      });
    const ids = new Set<string>();
    for (const [index, card] of catalog.cards.entries()) {
      if (ids.has(card.id))
        context.addIssue({
          code: "custom",
          path: ["cards", index, "id"],
          message: "Official gene IDs must be unique."
        });
      ids.add(card.id);
    }
    for (const [index, pair] of catalog.pairs.entries()) {
      if (pair.ids[0] === pair.ids[1])
        context.addIssue({
          code: "custom",
          path: ["pairs", index, "ids"],
          message: "A sample pair must use two distinct mechanisms."
        });
      for (const id of pair.ids) {
        if (!ids.has(id))
          context.addIssue({
            code: "custom",
            path: ["pairs", index, "ids"],
            message: `Unknown mechanism ID: ${id}`
          });
      }
    }
  });
export type OfficialFusionCatalog = z.infer<typeof OfficialFusionCatalogSchema>;
export const OfficialFusionCatalogManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/),
    sha256: z.string().regex(/^[a-f0-9]{64}$/)
  })
  .strict();
export type OfficialFusionCatalogManifest = z.infer<
  typeof OfficialFusionCatalogManifestSchema
>;
export const OFFICIAL_FUSION_CATALOG_BASE_URL =
  "https://baobaomiao-1393578722.cos.ap-guangzhou.myqcloud.com/updates/maomaoxiezuo/creative-library/official";
export const OFFICIAL_FUSION_READY_BASE_URL = `${OFFICIAL_FUSION_CATALOG_BASE_URL}/ready`;
export const OFFICIAL_FUSION_CASES_BASE_URL = `${OFFICIAL_FUSION_CATALOG_BASE_URL}/cases`;
export const OFFICIAL_FUSION_CATALOG_MANIFEST_URL = `${OFFICIAL_FUSION_CATALOG_BASE_URL}/manifest.json`;
export const OFFICIAL_FUSION_CATALOG_MAX_BYTES = 256 * 1024;

export const FUSION_LIBRARY_IPC_CHANNELS = {
  progress: "maomao:fusion-library:progress",
  listIdeas: "maomao:fusion-library:list-ideas",
  changeIdea: "maomao:fusion-library:change-idea",
  list: "maomao:fusion-library:list",
  save: "maomao:fusion-library:save",
  remove: "maomao:fusion-library:remove",
  officialCases: "maomao:fusion-library:official-cases",
  officialCatalog: "maomao:fusion-library:official-catalog"
} as const;
export interface FusionLibraryApi {
  desk?(request: DeskRequest): Promise<DeskResponse>;
  progress(input: FusionProgressRequest): Promise<FusionProgress>;
  listIdeas(): Promise<FusionIdeaShelf>;
  changeIdea(input: FusionIdeaChange): Promise<FusionIdeaResult>;
  list(): Promise<FusionLibrarySnapshot>;
  save(input: FusionLibrarySave): Promise<FusionLibrarySaveResult>;
  remove(input: FusionLibraryRemove): Promise<FusionLibrarySnapshot>;
  getOfficialCases(): Promise<FusionCaseCatalog>;
  getOfficialCatalog(channel?: "ready"): Promise<OfficialFusionCatalog>;
}
