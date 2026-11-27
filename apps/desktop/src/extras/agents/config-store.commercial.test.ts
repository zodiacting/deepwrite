import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  ExtrasAgentSettingsInputSchema,
  ExtrasAgentSettingsSchema,
  LONG_BOOK_ANALYSIS_MAX_PRESETS,
  LONG_BOOK_ANALYSIS_MAX_PERSISTED_PRESETS
} from "@maomaoxiezuo/contracts";
import { ExtrasAgentConfigStore } from "./config-store";
import { EXTRAS_AGENT_PROFILE_CATALOGS } from "./profile-catalogs";

it("restores four built-ins beside 50 saved custom profiles and retains them after restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "maomao-commercial-config-"));
  try {
    const store = new ExtrasAgentConfigStore(directory);
    const defaults =
      EXTRAS_AGENT_PROFILE_CATALOGS["long-book-analysis"].defaults;
    const custom = Array.from(
      { length: LONG_BOOK_ANALYSIS_MAX_PRESETS },
      (_, i) => ({
        ...defaults[0]!,
        id: `custom-${i}`,
        name: `Custom ${i}`,
        systemPrompt: `Method ${i}`
      })
    );
    await store.save({
      agentId: "long-book-analysis",
      profiles: custom
    });
    const saved = await store.list("long-book-analysis");
    expect(LONG_BOOK_ANALYSIS_MAX_PERSISTED_PRESETS).toBe(54);
    expect(saved.profiles).toHaveLength(54);
    expect(saved.profiles.filter(({ builtin }) => builtin)).toHaveLength(4);
    expect(ExtrasAgentSettingsSchema.safeParse(saved).success).toBe(true);
    const { builtin: _builtin, ...commercial } = saved.profiles.find(
      ({ id }) => id === "commercial-webnovel"
    )!;
    expect(commercial.output).toEqual({
      domain: "material",
      kind: "plot",
      stageId: "pacing"
    });
    const profiles = saved.profiles.map(({ builtin: _builtin, ...profile }) =>
      profile.id === "commercial-webnovel"
        ? { ...profile, systemPrompt: "Edited commercial method" }
        : profile
    );
    await store.save({ agentId: "long-book-analysis", profiles });
    const restarted = new ExtrasAgentConfigStore(directory);
    expect((await restarted.list("long-book-analysis")).profiles).toHaveLength(
      54
    );
    expect(
      (await restarted.resolve("long-book-analysis", commercial.id))
        .systemPrompt
    ).toBe("Edited commercial method");
    await restarted.reset("long-book-analysis", commercial.id);
    expect(
      (await restarted.resolve("long-book-analysis", commercial.id))
        .systemPrompt
    ).toBe(commercial.systemPrompt);
    expect(
      (await restarted.resolve("long-book-analysis", "custom-49")).systemPrompt
    ).toBe("Method 49");
    expect(
      ExtrasAgentSettingsInputSchema.safeParse({
        agentId: "long-book-analysis",
        profiles: [
          ...profiles,
          { ...custom[0], id: "overflow", name: "Overflow" }
        ]
      }).success
    ).toBe(false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
