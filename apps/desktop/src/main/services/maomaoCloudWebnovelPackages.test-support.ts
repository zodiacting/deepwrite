import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  CloudAgentTeamPackageSchema,
  CloudSkillCatalogItemSchema,
  CloudSkillResolveResultSchema,
  type CloudSkillRuntimeSkill,
  type CloudSkillCatalogItem
} from "@maomaoxiezuo/contracts";
import {
  packageCloudWritingSuite,
  cloudWritingSourceForSuite,
  type CloudWritingSuite
} from "../../../../../tools/package-cloud-writing-skills.mjs";
import { cloudSkillDigest, unpackCloudSkill } from "./maomaoCloudSkillArchive";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";

export const novelSuites = [
  "webnovel-long",
  "webnovel-short",
  "webnovel-exemplars"
] as const;
export interface BundleReceipt {
  skillId: string;
  name: string;
  purpose: string;
  filename: string;
  bytes: number;
  sha256: string;
  files: Array<{ path: string; bytes: number; sha256: string }>;
}
export interface DeliveryReceipt {
  suite: string;
  contentVersion: string;
  teamReference?: { skillId: string; teamId: string };
  bundles: BundleReceipt[];
}
export const jsonFile = async (path: string) =>
  JSON.parse(await readFile(path, "utf8"));
export function catalogItem(
  skillId: string,
  name: string,
  version: string,
  team = false
) {
  return CloudSkillCatalogItemSchema.parse({
    skillId,
    name,
    tags: team ? ["maomao-agent-team-v1"] : [],
    status: "published",
    enabledClients: ["maomaoxiezuo"],
    latestByChannel: { stable: version }
  });
}
export function resolvedArchive(
  item: CloudSkillCatalogItem,
  bytes: Buffer,
  files: string[]
) {
  return CloudSkillResolveResultSchema.parse({
    skillId: item.skillId,
    channel: "stable",
    resolvedVersion: item.latestByChannel.stable,
    artifactUrl: "https://example.test/fixture.zip",
    checksum: cloudSkillDigest(bytes),
    manifest: { entry: "SKILL.md", assets: files, remoteDependencies: [] },
    catalog: item
  });
}
export async function deliveredSuite(root: string, suite: CloudWritingSuite) {
  const output = join(root, suite);
  // These fixtures exercise retained legacy catalog compatibility explicitly.
  const result = await packageCloudWritingSuite(suite, output, {
    includeLegacyTeams: true
  });
  const receipt: DeliveryReceipt = await jsonFile(
    join(output, "delivery-manifest.json")
  );
  const bundles = await Promise.all(
    receipt.bundles.map(async (entry) => {
      const bytes = await readFile(join(output, entry.filename));
      const item = catalogItem(
        entry.skillId,
        entry.name,
        receipt.contentVersion,
        entry.purpose === "team"
      );
      const resolved = resolvedArchive(
        item,
        bytes,
        entry.files.map((file) => file.path)
      );
      const bundle = await unpackCloudSkill(resolved, bytes);
      const runtime = buildCloudSkillRuntime(item, resolved, bundle);
      return { entry, bytes, item, resolved, bundle, runtime };
    })
  );
  const runtime: CloudSkillRuntimeSkill[] = bundles.flatMap(
    (bundle) => bundle.runtime
  );
  const teamBundle = bundles.find((bundle) => bundle.entry.purpose === "team");
  const team = teamBundle
    ? CloudAgentTeamPackageSchema.parse(
        JSON.parse(
          teamBundle.bundle.resources.find(
            (file) => file.name === "agent-team.json"
          )!.content
        )
      )
    : undefined;
  return {
    suite,
    source: cloudWritingSourceForSuite(suite),
    output,
    result,
    receipt,
    bundles,
    runtime,
    team
  };
}
export type DeliveredSuite = Awaited<ReturnType<typeof deliveredSuite>>;
export async function textFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map(async (entry) => {
        const name = join(root, entry.name);
        return entry.isDirectory()
          ? textFiles(name)
          : [await readFile(name, "utf8")];
      })
    )
  ).flat();
}

// Expected routes from the cards’ subject matter and transferable pacing,
// including the closest packaged exemplar where there is no dedicated one.
const savedSuiteRoutes = [
  ["xuanhuan-xianxia", "history-prodigal", "xuanhuan_scholar"],
  ["xuanhuan-xianxia", "urban-brainhole-light", "xuanhuan_brainhole"],
  [
    "xuanhuan-xianxia",
    "xianxia-goudao",
    "xuanhuan_longevity xianxia_goudao xianxia_honghuang_light"
  ],
  [
    "xuanhuan-xianxia",
    "xuanhuan-faceslap",
    "xuanhuan_slay xuanhuan_beast_taming"
  ],
  [
    "xuanhuan-xianxia",
    "xianxia-classic-trials",
    "xianxia_classic_trials xianxia_sect_clash"
  ],
  [
    "xuanhuan-xianxia",
    "female-xuanhuan-xianxia",
    "xuanhuan_female_rise xianxia_female_group_pet xianxia_female_sword_redemption"
  ],
  [
    "xuanhuan-xianxia female-romance",
    "female-xuanhuan-xianxia",
    "xuanhuan_female_transmigration"
  ],
  [
    "xuanhuan-xianxia",
    "xianxia-farming",
    "xianxia_farming xianxia_clan_building"
  ],
  [
    "urban-system",
    "urban-brainhole-light",
    "urban_brainhole_chill urban_brainhole_concept urban_daily_career urban_entertainment"
  ],
  [
    "urban-system",
    "urban-system",
    "urban_gaowu_concept urban_daily_intel_tycoon urban_doctor_appraisal"
  ],
  ["urban-system", "female-modern-romance", "realism_profession_growth"],
  ["history-farming-era", "urban-system", "military_modern_special"],
  ["urban-system", "metaphysics-urban", "urban_metaphysics_livestream"],
  [
    "female-romance",
    "female-modern-romance",
    "romance_modern urban_female_career_divorce romance_modern_brainhole romance_campus_reunion quick_transmigration_redemption realism_female_healing"
  ],
  [
    "female-romance",
    "female-ancient-revenge",
    "quick_transmigration_slap ancient_melon ancient_revenge"
  ],
  ["female-romance", "apocalypse-romance", "romance_apocalypse"],
  [
    "wasteland-scifi-craft",
    "wasteland-craft",
    "wasteland_craft scifi_female_interstellar_farming scifi_female_mecha_academy scifi_deep_space_cyber"
  ],
  [
    "suspense-apocalypse",
    "apocalypse-hoarding",
    "apocalypse_hoarding apocalypse_convoy apocalypse_female_hoarding_solo"
  ],
  [
    "suspense-apocalypse",
    "folklore-detective",
    "suspense_folklore_detective suspense_female_forensic"
  ],
  [
    "suspense-apocalypse",
    "suspense-rules",
    "suspense_death_game suspense_female_infinite_flow"
  ],
  ["suspense-apocalypse", "guoyun-folklore", "suspense_guoyun"],
  ["suspense-apocalypse", "female-ancient-revenge", "ancient_female_power"],
  ["fantasy-lord-game", "suspense-rules", "fantasy_mystic_steampunk"],
  ["fantasy-lord-game", "wasteland-craft", "fantasy_lord game_fourth_calamity"],
  ["fantasy-lord-game", "urban-brainhole-light", "game_arena_light"],
  ["fantasy-lord-game", "female-modern-romance", "game_female_vrmmo_esports"],
  ["fantasy-lord-game", "female-xuanhuan-xianxia", "fantasy_female_villainess"],
  ["history-farming-era", "xuanhuan-faceslap", "wuxia_dark_blade"],
  ["history-farming-era", "female-xuanhuan-xianxia", "wuxia_female_jianghu"],
  [
    "history-farming-era",
    "history-prodigal",
    "history_prodigal military_spy_wartime history_imperial_exam wuxia_inn_storyteller"
  ],
  [
    "history-farming-era",
    "ancient-farming-famine",
    "ancient_farming_homestead history_folk_farming ancient_famine_exile history_frontier_farming"
  ],
  [
    "history-farming-era female-romance",
    "ancient-farming-famine",
    "beastworld_farming"
  ],
  [
    "history-farming-era",
    "era-farming",
    "era_farming era_male_hunting_business era_female_military_marriage"
  ],
  [
    "family-drama",
    "short-emotion-hook",
    "short_family_slap short_apocalypse_hoarding_slap"
  ],
  ["family-drama", "urban-brainhole-light", "short_melon_light"],
  ["revenge-slap", "female-ancient-revenge", "short_ancient_swap_revenge"],
  ["revenge-slap", "short-emotion-hook", "short_era_farming_contrast"],
  [
    "wife-chasing",
    "short-emotion-hook",
    "short_sweet_pushpull short_wife_chasing short_xianxia_regret"
  ],
  ["mystery-rules", "suspense-rules", "short_mystery_rules"]
] as const;

export const expectedSavedSuiteRoutes = new Map(
  savedSuiteRoutes.flatMap(([genres, exemplar, suites]) =>
    suites.split(" ").map(
      (id) =>
        [
          id,
          {
            genres: genres.split(" ").map((genre) => `genre-${genre}.md`),
            exemplar: `exemplar-${exemplar}.md`
          }
        ] as const
    )
  )
);
