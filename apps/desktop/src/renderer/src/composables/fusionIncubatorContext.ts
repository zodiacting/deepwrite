import type { InjectionKey } from "vue";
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
export const OPEN_INCUBATOR: InjectionKey<(seed: IncubatorSeed) => void> =
  Symbol("open fusion incubator");
