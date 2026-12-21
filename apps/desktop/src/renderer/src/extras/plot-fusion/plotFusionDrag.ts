import { shallowRef } from "vue";
import type {
  PlotFusionBlock,
  PlotFusionRequest
} from "@maomaoxiezuo/contracts/renderer";

export type PlotFusionDragItem =
  | {
      kind: "picker";
      title: string;
      request: PlotFusionRequest<"previewBlock">;
    }
  | { kind: "block"; block: PlotFusionBlock }
  | { kind: "node"; nodeId: string; title: string };

export const draggingItem = shallowRef<PlotFusionDragItem>();

export function clearPlotFusionDrag() {
  draggingItem.value = undefined;
}

export function isLeavingPlotFusionDropTarget(
  currentTarget: Pick<HTMLElement, "contains"> | null,
  relatedTarget: Node | null
) {
  return !currentTarget?.contains(relatedTarget);
}
