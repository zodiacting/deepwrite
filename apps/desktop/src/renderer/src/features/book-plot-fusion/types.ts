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
