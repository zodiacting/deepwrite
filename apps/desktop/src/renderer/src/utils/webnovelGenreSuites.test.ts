import {
  LONG_BOOK_GENRES,
  SHORT_BOOK_GENRES
} from "@maomaoxiezuo/contracts/renderer";
import { describe, expect, it } from "vitest";
import {
  WEBNOVEL_GENRE_SUITES,
  genreSuitesForSelection,
  resolveGenreSuiteProfile
} from "./webnovelGenreSuites";

describe("webnovel genre suites", () => {
  it("gives every suite a unique ID and complete bilingual copy and routing", () => {
    const ids = WEBNOVEL_GENRE_SUITES.map((suite) => suite.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const suite of WEBNOVEL_GENRE_SUITES) {
      for (const value of [
        suite.id,
        suite.label["zh-CN"],
        suite.label["en-US"],
        suite.hint["zh-CN"],
        suite.hint["en-US"],
        suite.routingKeywords,
        suite.cadenceRule
      ]) {
        expect(value.trim(), suite.id).not.toBe("");
      }
    }
  });

  it("adds the two long genres before Other", () => {
    expect(LONG_BOOK_GENRES).toHaveLength(18);
    expect(LONG_BOOK_GENRES.slice(-3)).toEqual(["种田", "快穿", "其他"]);
  });

  it("includes all 77 suites across 68 long and 9 short selections", () => {
    expect(WEBNOVEL_GENRE_SUITES).toHaveLength(77);
    expect(
      WEBNOVEL_GENRE_SUITES.filter((suite) =>
        suite.workspaceTypes.includes("long")
      )
    ).toHaveLength(68);
    expect(
      WEBNOVEL_GENRE_SUITES.filter((suite) =>
        suite.workspaceTypes.includes("short")
      )
    ).toHaveLength(9);
  });

  it("keeps short-drama long suites free of fixed sample plot anchors", () => {
    const leaked = /如给|如能|送一碗面|赌盘赔率|摸尸开储物袋|一字标签|筒子楼|一锅饭|无兵营给巨款|赛点危机替补登场|破庙奇遇/u;
    for (const suite of WEBNOVEL_GENRE_SUITES.filter((item) =>
      item.workspaceTypes.includes("long") && item.narrativeMode === "shortdrama_adapted"
    )) {
      expect(`${suite.hint["zh-CN"]} ${suite.hint["en-US"]} ${suite.cadenceRule}`, suite.id).not.toMatch(leaked);
    }
  });

  describe.each([
    { workspaceType: "long", genres: LONG_BOOK_GENRES },
    { workspaceType: "short", genres: SHORT_BOOK_GENRES }
  ] as const)("$workspaceType genre coverage", ({ workspaceType, genres }) => {
    it.each([...genres])("offers exact suites for %s", (genre) => {
      const matches = genreSuitesForSelection(workspaceType, genre);

      expect(matches.length).toBeGreaterThan(0);
      for (const suite of matches) {
        expect(suite.genres).toContain(genre);
        expect(suite.workspaceTypes).toContain(workspaceType);
      }
    });
  });

  it.each([
    ["玄幻", "xuanhuan_female_rise", "xuanhuan_female_transmigration"],
    ["仙侠", "xianxia_female_group_pet", "xianxia_female_sword_redemption"],
    ["都市", "urban_female_career_divorce"],
    ["科幻", "scifi_female_interstellar_farming", "scifi_female_mecha_academy"],
    ["末世", "apocalypse_female_hoarding_solo"],
    ["悬疑", "suspense_female_infinite_flow", "suspense_female_forensic"],
    ["奇幻", "fantasy_female_villainess", "beastworld_farming"],
    ["游戏", "game_female_vrmmo_esports"],
    ["年代", "era_female_military_marriage"],
    ["武侠", "wuxia_female_jianghu"],
    ["现实", "realism_female_healing", "urban_female_career_divorce"],
    ["古言", "ancient_female_power"],
    ["种田", "ancient_farming_homestead", "beastworld_farming"],
    ["快穿", "quick_transmigration_slap", "quick_transmigration_redemption"]
  ])("offers female-led suites for %s", (genre, ...ids) => {
    expect(
      genreSuitesForSelection("long", genre).map((suite) => suite.id)
    ).toEqual(expect.arrayContaining(ids));
  });

  it("keeps the romance dropdown focused and resolves explicitly saved suites", () => {
    const options = genreSuitesForSelection("long", "言情");
    expect(options).toHaveLength(12);
    expect(new Set(options.map((suite) => suite.id))).toEqual(
      new Set([
        "romance_modern",
        "romance_apocalypse",
        "romance_modern_brainhole",
        "romance_campus_reunion",
        "quick_transmigration_slap",
        "quick_transmigration_redemption",
        "urban_metaphysics_livestream",
        "urban_female_career_divorce",
        "xuanhuan_female_rise",
        "xianxia_female_group_pet",
        "scifi_female_interstellar_farming",
        "beastworld_farming"
      ])
    );
    expect(
      resolveGenreSuiteProfile("long", "言情", "fantasy_female_villainess").id
    ).toBe("fantasy_female_villainess");
  });

  it.each([
    ["古言", "ancient_farming_homestead", "空间产出"],
    ["古言", "ancient_famine_exile", "物资取舍"],
    ["历史", "history_frontier_farming", "种粮和劳力"],
    ["仙侠", "xianxia_farming", "坊市藏拙出货与阵法护田"],
    ["仙侠", "xianxia_clan_building", "后辈修行成本"]
  ])(
    "resolves %s farming suite %s with its opening cadence",
    (genre, id, detail) => {
      const suite = resolveGenreSuiteProfile("long", genre, id);
      expect(suite.id).toBe(id);
      expect(suite.trackPresetId).toBe("craft_farming");
      expect(suite.cadenceRule).toContain("严禁前期强塞死斗");
      expect(suite.cadenceRule).toContain(detail);
      expect(genreSuitesForSelection("long", genre)).toContain(suite);
      expect(genreSuitesForSelection("long", "种田")).toContain(suite);
    }
  );

  it.each([
    [
      "long",
      "种田",
      "ancient_farming_homestead",
      "craft_farming",
      "shortdrama_adapted"
    ],
    [
      "long",
      "快穿",
      "quick_transmigration_slap",
      "fanqie_fast",
      "shortdrama_adapted"
    ],
    [
      "long",
      "武侠",
      "wuxia_inn_storyteller",
      "brainhole_light",
      "shortdrama_adapted"
    ],
    [
      "long",
      "军事",
      "military_spy_wartime",
      "qidian_serial",
      "shortdrama_adapted"
    ],
    [
      "long",
      "现实",
      "realism_profession_growth",
      "qidian_serial",
      "shortdrama_adapted"
    ]
  ] as const)(
    "uses the expected default for %s %s",
    (workspaceType, genre, id, trackPresetId, narrativeMode) => {
      const suite = genreSuitesForSelection(workspaceType, genre)[0];
      expect(suite).toMatchObject({ id, trackPresetId, narrativeMode });
      expect(resolveGenreSuiteProfile(workspaceType, genre)).toBe(suite);
    }
  );

  it("defaults 奇幻 to the dedicated fantasy_lord suite", () => {
    const suite = resolveGenreSuiteProfile("long", "奇幻");
    expect(genreSuitesForSelection("long", "奇幻")[0]).toBe(suite);
    expect(suite.id).toBe("fantasy_lord");
    expect(suite.label["zh-CN"]).toBe(
      "全民领主 · 基建钞能力与词条发育（推荐）"
    );
  });

  it("uses the long-serial preset and B tier for 异兽长生", () => {
    expect(
      resolveGenreSuiteProfile("long", "玄幻", "xuanhuan_longevity")
    ).toMatchObject({
      trackPresetId: "qidian_serial",
      narrativeMode: "standard_webnovel",
      rhythmTier: "B"
    });
  });

  it.each(["仙侠", "玄幻"])("offers classic cultivation under %s", (genre) => {
    const suite = resolveGenreSuiteProfile(
      "long",
      genre,
      "xianxia_classic_trials"
    );
    expect(genreSuitesForSelection("long", genre)).toContain(suite);
    expect(suite).toMatchObject({
      id: "xianxia_classic_trials",
      trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B"
    });
  });

  it.each([
    ["玄幻", "xuanhuan_brainhole", "B"],
    ["仙侠", "xuanhuan_brainhole", "B"],
    ["都市", "urban_brainhole_concept", "A"],
    ["科幻", "urban_brainhole_concept", "A"]
  ])("offers the long brainhole suite %s / %s", (genre, id, rhythmTier) => {
    const suite = resolveGenreSuiteProfile("long", genre, id);
    expect(genreSuitesForSelection("long", genre)).toContain(suite);
    expect(suite).toMatchObject({
      id,
      workspaceTypes: ["long"],
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier
    });
  });

  it.each([
    ["仙侠", "xianxia_goudao"],
    ["玄幻", "xuanhuan_scholar"],
    ["都市", "urban_brainhole_chill"],
    ["末世", "wasteland_craft"],
    ["悬疑", "suspense_folklore_detective"],
    ["历史", "history_prodigal"],
    ["科幻", "wasteland_craft"],
    ["古言", "ancient_melon"],
    ["游戏", "fantasy_lord"],
    ["言情", "romance_modern"],
    ["年代", "era_farming"],
    ["其他", "urban_brainhole_chill"]
  ])("preserves the long default for %s", (genre, id) => {
    expect(resolveGenreSuiteProfile("long", genre).id).toBe(id);
  });

  it.each([
    ["世情", "short_family_slap"],
    ["追妻", "short_wife_chasing"],
    ["科幻", "short_melon_light"],
    ["悬疑", "short_mystery_rules"],
    ["其他", "short_family_slap"]
  ])("preserves the short default for %s", (genre, id) => {
    expect(resolveGenreSuiteProfile("short", genre).id).toBe(id);
  });

  it("preserves the established fallback for custom genres", () => {
    expect(
      genreSuitesForSelection("long", "自定义题材").map((suite) => suite.id)
    ).toEqual([
      "wasteland_craft",
      "apocalypse_hoarding",
      "apocalypse_convoy",
      "xianxia_goudao"
    ]);
    expect(
      genreSuitesForSelection("short", "自定义题材").map((suite) => suite.id)
    ).toEqual([
      "short_family_slap",
      "short_melon_light",
      "short_wife_chasing",
      "short_mystery_rules"
    ]);
  });
});
