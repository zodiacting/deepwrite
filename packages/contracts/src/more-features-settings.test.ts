import { describe, expect, it } from "vitest";
import {
  GeneralSettingsSchema,
  createDefaultGeneralSettings
} from "./general-settings";
import {
  MORE_FEATURE_IDS,
  MoreFeaturesSettingsSchema,
  createDefaultMoreFeaturesSettings
} from "./more-features-settings";

describe("more features settings", () => {
  it("shows the seven default features in order, including older settings", () => {
    const { moreFeatures: _, ...legacy } = createDefaultGeneralSettings();
    const defaults = createDefaultMoreFeaturesSettings();
    expect(GeneralSettingsSchema.parse(legacy).moreFeatures).toEqual(defaults);
    expect(
      defaults.filter(({ visible }) => visible).map(({ id }) => id)
    ).toEqual([
      "chat-assistant",
      "skill-marketplace",
      "short-book-analysis",
      "long-book-analysis",
      "device-sync",
      "cloud-backup",
      "fanqie-download"
    ]);
    expect(MoreFeaturesSettingsSchema.parse(defaults)).toEqual(defaults);
  });

  it("preserves configured order and hidden features and appends missing features with their defaults", () => {
    const preferences = [
      { id: "device-sync", visible: false },
      { id: "book-identity", visible: true }
    ];
    const parsed = MoreFeaturesSettingsSchema.parse(preferences);
    expect(parsed.slice(0, 2)).toEqual(preferences);
    expect(parsed.slice(2)).toEqual(
      createDefaultMoreFeaturesSettings().filter(
        ({ id }) => id !== "device-sync" && id !== "book-identity"
      )
    );
  });

  it("allows hiding all features and keeps the full configuration available", () => {
    const hidden = createDefaultMoreFeaturesSettings().map((entry) => ({
      ...entry,
      visible: false
    }));
    expect(MoreFeaturesSettingsSchema.parse(hidden)).toEqual(hidden);
  });

  it.each([
    ["upstream-marketplace", true],
    ["upstream-marketplace", false],
    ["agent-team-marketplace", true],
    ["agent-team-marketplace", false],
    ["long-book-transformation", true],
    ["long-book-transformation", false]
  ] as const)(
    "drops the retired %s entry (visible=%s) without resetting other preferences",
    (id, visible) => {
      const active = createDefaultMoreFeaturesSettings()
        .reverse()
        .map((entry) => ({
          ...entry,
          visible: entry.id !== "skill-marketplace"
        }));
      const settings = GeneralSettingsSchema.parse({
        ...createDefaultGeneralSettings(),
        moreFeatures: [active[0], { id, visible }, ...active.slice(1)]
      });
      expect(settings.moreFeatures).toEqual(active);
      expect(
        MoreFeaturesSettingsSchema.parse(
          JSON.parse(JSON.stringify(settings.moreFeatures))
        )
      ).toEqual(active);
      expect(MORE_FEATURE_IDS).not.toContain("upstream-marketplace");
      expect(MORE_FEATURE_IDS).not.toContain("agent-team-marketplace");
      expect(MORE_FEATURE_IDS).not.toContain("long-book-transformation");
    }
  );

  it("rejects duplicates, unknown features and invalid visibility values", () => {
    for (const preferences of [
      [
        { id: "chat-assistant", visible: true },
        { id: "chat-assistant", visible: false }
      ],
      [{ id: "unknown-feature", visible: true }],
      [{ id: "chat-assistant", visible: "false" }]
    ]) {
      expect(MoreFeaturesSettingsSchema.safeParse(preferences).success).toBe(
        false
      );
    }
  });
});
