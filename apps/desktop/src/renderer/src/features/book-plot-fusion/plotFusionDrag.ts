import {
  PlotFusionBlockSchema,
  type PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";

export type BookPlotFusionDragPayload =
  | { kind: "source_block"; block: PlotFusionBlock }
  | { kind: "tree_node"; nodeId: string; blockId: string };

const mime = {
  source_block: "application/x-book-plot-fusion-block",
  tree_node: "application/x-book-plot-fusion-node"
};
let activeDragPayload: BookPlotFusionDragPayload | null = null;

export function startFusionDrag(
  event: DragEvent,
  payload: BookPlotFusionDragPayload
) {
  activeDragPayload = payload;
  const transfer = event.dataTransfer;
  if (!transfer) return;
  transfer.effectAllowed = "copyMove";
  transfer.setData(mime[payload.kind], JSON.stringify(payload));
  transfer.setData(
    "text/plain",
    payload.kind === "tree_node" ? payload.nodeId : payload.block.title
  );
}

export function getActiveFusionDrag() {
  return activeDragPayload;
}

export function clearFusionDrag() {
  activeDragPayload = null;
}

// Chromium protects dataTransfer until drop. Never interpret arbitrary dropped text as a command.
export function readFusionDragPayload(
  event: DragEvent
): BookPlotFusionDragPayload | null {
  if (activeDragPayload) return activeDragPayload;
  const transfer = event.dataTransfer;
  if (!transfer || event.type === "dragover") return null;
  try {
    const blockData = transfer.getData(mime.source_block);
    if (blockData) {
      const payload = JSON.parse(blockData);
      const result = PlotFusionBlockSchema.safeParse(payload.block);
      if (payload.kind === "source_block" && result.success)
        return { kind: "source_block", block: result.data };
    }
    const nodeData = transfer.getData(mime.tree_node);
    if (!nodeData) return null;
    const { kind, nodeId, blockId } = JSON.parse(nodeData);
    if (
      kind === "tree_node" &&
      typeof nodeId === "string" &&
      nodeId &&
      typeof blockId === "string" &&
      blockId
    )
      return { kind, nodeId, blockId };
  } catch {
    return null;
  }
  return null;
}

export function computeDropPlacement(
  clientY: number,
  rect: Pick<DOMRect, "top" | "height">
) {
  const y = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
  return y < 0.28 ? "before" : y > 0.72 ? "after" : "child";
}
