import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";
import {
  farmingHistoryEraSuites,
  farmingHistoryOpeners
} from "./webnovel-genre-suites/farmingHistoryEra";
import {
  additionalScifiSuspenseFantasyGameSuites,
  apocalypseOpeners,
  fantasyGameOpeners,
  suspenseOpeners
} from "./webnovel-genre-suites/scifiSuspenseFantasyGame";
import {
  additionalUrbanRomanceSuites,
  urbanRomanceSuites
} from "./webnovel-genre-suites/urbanRomanceFemale";
import {
  shortSuites,
  wuxiaMilitaryRealismSuites
} from "./webnovel-genre-suites/wuxiaMilitaryRealismShort";
import {
  xianxiaGoudao,
  xuanhuanXianxiaSuites
} from "./webnovel-genre-suites/xuanhuanXianxia";

export type WebnovelTrackPresetId =
  | "fanqie_fast"
  | "craft_farming"
  | "brainhole_light"
  | "qidian_serial"
  | "female_emotion"
  | "short_twist"
  | "none";

export type WebnovelRhythmTier = "A" | "B" | "C";

export interface WebnovelGenreSuiteProfile {
  id: string;
  workspaceTypes: readonly ("long" | "short")[];
  genres: readonly string[];
  label: { "zh-CN": string; "en-US": string };
  hint: { "zh-CN": string; "en-US": string };
  trackPresetId: Exclude<WebnovelTrackPresetId, "none">;
  narrativeMode: WebnovelNarrativeMode;
  rhythmTier: WebnovelRhythmTier;
  routingKeywords: string;
  cadenceRule: string;
}

export const WEBNOVEL_GENRE_SUITES: readonly WebnovelGenreSuiteProfile[] = [
  // These groups establish defaults before suites with cross-genre tags.
  ...farmingHistoryOpeners,
  ...apocalypseOpeners,
  ...suspenseOpeners,
  ...fantasyGameOpeners,
  ...urbanRomanceSuites,
  ...wuxiaMilitaryRealismSuites,
  ...xuanhuanXianxiaSuites,
  ...farmingHistoryEraSuites,
  ...additionalUrbanRomanceSuites,
  ...additionalScifiSuspenseFantasyGameSuites,
  ...shortSuites
];

// Cross-genre metadata also supports saved selections and routing.
const romanceSelectionIds = new Set([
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
]);

const longFallbackSuites = [...apocalypseOpeners, xianxiaGoudao];

export function genreSuitesForSelection(
  workspaceType: "short" | "long",
  genre: string
): readonly WebnovelGenreSuiteProfile[] {
  const normalized = genre.trim();
  const exact = WEBNOVEL_GENRE_SUITES.filter(
    (suite) =>
      suite.workspaceTypes.includes(workspaceType) &&
      suite.genres.includes(normalized) &&
      (normalized !== "言情" || romanceSelectionIds.has(suite.id))
  );
  if (exact.length > 0) return exact;
  return workspaceType === "long"
    ? longFallbackSuites
    : shortSuites.slice(0, 4);
}

export function resolveGenreSuiteProfile(
  workspaceType: "short" | "long",
  genre: string,
  suiteId?: string | null
): WebnovelGenreSuiteProfile {
  const candidates = genreSuitesForSelection(workspaceType, genre);
  return (
    (suiteId
      ? WEBNOVEL_GENRE_SUITES.find(
          (suite) =>
            suite.id === suiteId && suite.workspaceTypes.includes(workspaceType)
        )
      : undefined) ?? candidates[0]!
  );
}
