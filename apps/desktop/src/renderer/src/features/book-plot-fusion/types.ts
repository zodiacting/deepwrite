import type { ComputedRef, InjectionKey, Ref, ShallowRef } from "vue";
import type {
  BookPlotFusionBookRef,
  BookPlotFusionTargetLink,
  BookPlotFusionState,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";

export type FusionTargetOption = BookPlotFusionTargetLink & {
  title: string;
};

export type FusionBook = BookPlotFusionBookRef & { title: string };

export type FusionState = BookPlotFusionState;
export type FusionBlock = PlotFusionBlock;

/** Only provided inside this book's tree. Keep the ordinary new-book guide independent. */
export const fusionBookGuideKey: InjectionKey<{
  status: ComputedRef<"loading" | "error" | "empty" | "disabled" | "ready">;
  enabled: ComputedRef<number>;
  pending: ComputedRef<number>;
  guideOpen: ShallowRef<Ref<boolean> | undefined>;
  start: (intent: "plan" | "continue") => void;
}> = Symbol("fusionBookGuide");
