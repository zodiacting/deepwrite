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
  it("shows every feature in the existing sidebar order by default, including older settings", () => {
    const { moreFeatures: _, ...legacy } = createDefaultGeneralSettings();
    expect(GeneralSettingsSchema.parse(legacy).moreFeatures).toEqual(
      MORE_FEATURE_IDS.map((id) => ({ id, visible: true }))
    );
  });

  it("preserves configured order and hidden features and appends missing features as visible", () => {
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
    ["agent-team-marketplace", false]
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
    }
  );

  it.each([true, false])(
    "preserves transformation visibility (visible=%s) and custom order",
    (visible) => {
      const active = createDefaultMoreFeaturesSettings()
        .filter(({ id }) => id !== "long-book-transformation")
        .reverse()
        .map((entry) => ({
          ...entry,
          visible: entry.id !== "chat-assistant"
        }));
      const settings = MoreFeaturesSettingsSchema.parse([
        { id: "long-book-transformation", visible },
        ...active
      ]);

      expect(settings).toEqual([
        { id: "long-book-transformation", visible },
        ...active
      ]);
    }
  );

  it("restores transformation as visible for preferences saved by 1.6.9 without resetting other choices", () => {
    const legacy = createDefaultMoreFeaturesSettings()
      .filter(({ id }) => id !== "long-book-transformation")
      .reverse()
      .map((entry) => ({ ...entry, visible: false }));

    expect(MoreFeaturesSettingsSchema.parse(legacy)).toEqual([
      ...legacy,
      { id: "long-book-transformation", visible: true }
    ]);
  });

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
