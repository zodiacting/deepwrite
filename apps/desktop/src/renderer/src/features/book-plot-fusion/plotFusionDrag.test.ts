import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearFusionDrag,
  computeDropPlacement,
  getActiveFusionDrag,
  readFusionDragPayload,
  startFusionDrag
} from "./plotFusionDrag";
import { block } from "./fusion.test-support";

const values = new Map<string, string>();
const transfer = {
  setData: (key: string, value: string) => values.set(key, value),
  getData: vi.fn((key: string) => values.get(key))
};
const event = { dataTransfer: transfer, type: "drop" } as unknown as DragEvent;
afterEach(() => {
  clearFusionDrag();
  values.clear();
  vi.clearAllMocks();
});

describe("fusion drag protocol", () => {
  it.each([
    [27, "before"],
    [28, "child"],
    [72, "child"],
    [73, "after"]
  ] as const)("places at %s%%", (y, result) => {
    expect(computeDropPlacement(y + 10, { top: 10, height: 100 })).toBe(result);
  });
  it.each([
    { kind: "tree_node", nodeId: "node-1", blockId: "abc" },
    { kind: "source_block", block: block("abc", "纸船") }
  ] as const)(
    "reads $kind in protected mode then recovers from MIME",
    (payload) => {
      startFusionDrag(event, payload);
      expect(getActiveFusionDrag()).toBe(payload);
      expect(
        readFusionDragPayload({ ...event, type: "dragover" } as DragEvent)
      ).toBe(payload);
      expect(transfer.getData).not.toHaveBeenCalled();
      expect(values.get("text/plain")).toBeTruthy();
      clearFusionDrag();
      expect(getActiveFusionDrag()).toBeNull();
      expect(readFusionDragPayload(event)).toEqual(payload);
    }
  );
  it("ignores plain text and invalid external objects", () => {
    values.set("text/plain", "node-1");
    expect(readFusionDragPayload(event)).toBeNull();
    for (const raw of ["{", '{"kind":"source_block","block":{}}']) {
      values.set("application/x-book-plot-fusion-block", raw);
      expect(readFusionDragPayload(event)).toBeNull();
    }
  });
});
