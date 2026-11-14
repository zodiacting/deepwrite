import { describe, expect, it } from "vitest";
import {
  MORE_FEATURE_IDS,
  createDefaultMoreFeaturesSettings
} from "@maomaoxiezuo/contracts/renderer";
import { configuredMoreFeatures, moreFeatures } from "./sidebarMoreFeatures";

describe("sidebar more features configuration", () => {
  it("covers every configurable feature in the original sidebar order", () => {
    expect(moreFeatures.map(({ id }) => id)).toEqual(MORE_FEATURE_IDS);
  });

  it("retains hidden entries for settings and projects the chosen order for navigation", () => {
    const preferences = createDefaultMoreFeaturesSettings()
      .reverse()
      .map((entry) => ({ ...entry, visible: entry.id !== "chat-assistant" }));
    const configured = configuredMoreFeatures(preferences);
    expect(configured).toHaveLength(moreFeatures.length);
    expect(configured.at(-1)).toMatchObject({
      id: "chat-assistant",
      visible: false,
      feature: { id: "chat-assistant" }
    });
    expect(
      configured
        .filter(({ visible }) => visible)
        .map(({ feature }) => feature.id)
    ).toEqual(preferences.filter(({ visible }) => visible).map(({ id }) => id));
  });

  it("includes newly added features when the live settings snapshot predates them", () => {
    const legacy = createDefaultMoreFeaturesSettings()
      .filter(({ id }) => id !== "long-book-transformation")
      .reverse()
      .map((entry) => ({ ...entry, visible: false }));

    const configured = configuredMoreFeatures(legacy);
    expect(
      configured.slice(0, -1).map(({ id, visible }) => ({ id, visible }))
    ).toEqual(legacy);
    expect(configured.at(-1)).toMatchObject({
      id: "long-book-transformation",
      visible: true,
      feature: { id: "long-book-transformation" }
    });
  });
});
