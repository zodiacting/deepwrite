import type { CreationTreeReorderPayload } from "../types/workspace";

export type ShortCreationTreeReorderPayload = Extract<
  CreationTreeReorderPayload,
  {
    kind: "short-plot-stage" | "short-character-item" | "short-draft-section";
  }
>;

export type LongCreationTreeReorderPayload = Extract<
  CreationTreeReorderPayload,
  {
    kind:
      | "long-worldbuilding-category"
      | "long-worldbuilding-item"
      | "long-character-group"
      | "long-character"
      | "long-volume"
      | "long-plot-point"
      | "long-draft-chapter";
  }
>;

export async function dispatchCreationTreeReorder(
  payload: CreationTreeReorderPayload,
  handlers: {
    reorderShortTreeNode: (
      payload: ShortCreationTreeReorderPayload
    ) => Promise<void>;
    handleReorderLongTreeNode: (
      payload: LongCreationTreeReorderPayload
    ) => Promise<void>;
  }
): Promise<void> {
  switch (payload.kind) {
    case "short-plot-stage":
    case "short-character-item":
    case "short-draft-section":
      await handlers.reorderShortTreeNode(payload);
      return;
    case "long-worldbuilding-category":
    case "long-worldbuilding-item":
    case "long-character-group":
    case "long-character":
    case "long-volume":
    case "long-plot-point":
    case "long-draft-chapter":
      await handlers.handleReorderLongTreeNode(payload);
      return;
  }
}
