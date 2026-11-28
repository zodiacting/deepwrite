import { z } from "zod";

/** Newly introduced features are appended for existing users. */
export const MORE_FEATURE_IDS = [
  "chat-assistant",
  "skill-marketplace",
  "short-book-analysis",
  "long-book-analysis",
  "device-sync",
  "long-book-decomposition",
  "long-material-pack",
  "revision-analysis",
  "style-comparison",
  "book-identity",
  "cloud-backup",
  "zhuque-detection",
  "fanqie-download"
] as const;

export const MoreFeatureIdSchema = z.enum(MORE_FEATURE_IDS);
export type MoreFeatureId = z.infer<typeof MoreFeatureIdSchema>;

const MoreFeaturePreferenceSchema = z.object({
  id: MoreFeatureIdSchema,
  visible: z.boolean()
});
export type MoreFeaturePreference = z.infer<typeof MoreFeaturePreferenceSchema>;
export type MoreFeaturesSettings = MoreFeaturePreference[];

export function createDefaultMoreFeaturesSettings(): MoreFeaturesSettings {
  return MORE_FEATURE_IDS.map((id) => ({
    id,
    visible:
      id === "chat-assistant" ||
      id === "skill-marketplace" ||
      id === "short-book-analysis" ||
      id === "long-book-analysis" ||
      id === "device-sync" ||
      id === "cloud-backup" ||
      id === "fanqie-download"
  }));
}

const ActiveMoreFeaturesSettingsSchema = z
  .array(MoreFeaturePreferenceSchema)
  .max(MORE_FEATURE_IDS.length)
  .refine(
    (preferences) =>
      new Set(preferences.map(({ id }) => id)).size === preferences.length,
    "More feature IDs must be unique."
  )
  .transform((preferences) => {
    const configured = new Set(preferences.map(({ id }) => id));
    return [
      ...preferences,
      ...createDefaultMoreFeaturesSettings().filter(
        ({ id }) => !configured.has(id)
      )
    ];
  });

// Drop retired standalone entries before validation, retaining other choices.
export const MoreFeaturesSettingsSchema = z.preprocess(
  (value) =>
    Array.isArray(value)
      ? value.filter(
          (entry) =>
            !entry ||
            typeof entry !== "object" ||
            (entry.id !== "upstream-marketplace" &&
              entry.id !== "agent-team-marketplace" &&
              entry.id !== "long-book-transformation")
        )
      : value,
  ActiveMoreFeaturesSettingsSchema
);
