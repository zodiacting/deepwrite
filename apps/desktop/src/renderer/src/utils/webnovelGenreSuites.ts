import {
  openDirections,
  freeDirection
} from "./webnovel-genre-suites/openDirections";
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
import { xuanhuanXianxiaSuites } from "./webnovel-genre-suites/xuanhuanXianxia";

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
  trackPresetId: WebnovelTrackPresetId;
  narrativeMode: WebnovelNarrativeMode;
  rhythmTier: WebnovelRhythmTier;
  routingKeywords: string;
  cadenceRule: string;
}

export const WEBNOVEL_GENRE_SUITES: readonly WebnovelGenreSuiteProfile[] = [
  // These groups establish defaults before suites with cross-genre tags.
  ...openDirections,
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

export function genreSuitesForSelection(
  workspaceType: "short" | "long",
  genre: string
): readonly WebnovelGenreSuiteProfile[] {
  const normalized = genre.trim();
  const exact = openDirections.filter(
    (suite) =>
      suite.workspaceTypes.includes(workspaceType) &&
      suite.genres.includes(normalized)
  );
  if (exact.length > 0) return exact;
  return [freeDirection(workspaceType)];
}

export function resolveGenreSuiteProfile(
  workspaceType: "short" | "long",
  genre: string,
  suiteId?: string | null
): WebnovelGenreSuiteProfile {
  if (suiteId === "free") return freeDirection(workspaceType);
  const legacy =
    suiteId &&
    WEBNOVEL_GENRE_SUITES.find(
      (suite) =>
        suite.id === suiteId &&
        !suite.id.startsWith("open_") &&
        suite.workspaceTypes.includes(workspaceType)
    );
  if (legacy) return legacy;
  const candidates = genreSuitesForSelection(workspaceType, genre);
  return (
    (suiteId ? candidates.find((suite) => suite.id === suiteId) : undefined) ??
    freeDirection(workspaceType)
  );
}
