import type { FusionIdeaDraft } from "@maomaoxiezuo/contracts/renderer";

export type FusionLaunch = number | "blend";
export type IncubatorSeed = Partial<
  Pick<
    FusionIdeaDraft,
    | "title"
    | "genre"
    | "synopsis"
    | "hook"
    | "elements"
    | "arc"
    | "opening"
    | "relationships"
    | "conflict"
  >
>;
