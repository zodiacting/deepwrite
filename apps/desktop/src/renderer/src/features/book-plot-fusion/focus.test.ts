import { afterEach, describe, expect, it } from "vitest";
import {
  clearBookPlotFusionFocusIntent,
  getBookPlotFusionFocus,
  setBookPlotFusionFocusIntent
} from "./focus";

const book = { projectType: "long" as const, projectId: "book-focus" };

afterEach(() => clearBookPlotFusionFocusIntent(book));

describe("book Plot Fusion focus intent", () => {
  it("passes the current node as a focused subtree", () => {
    setBookPlotFusionFocusIntent(book, {
      fullTree: false,
      focusedNodeId: "node-2",
      enabledNodeIds: ["node-1", "node-2", "node-3"]
    });
    expect(getBookPlotFusionFocus(book)).toEqual({
      view: "fusion",
      focusedNodeIds: ["node-2"]
    });
  });

  it("passes every enabled node only when full-tree mode is active", () => {
    setBookPlotFusionFocusIntent(book, {
      fullTree: true,
      focusedNodeId: "node-2",
      enabledNodeIds: ["node-1", "node-2", "node-3"]
    });
    expect(getBookPlotFusionFocus(book)).toEqual({
      view: "fusion",
      focusedNodeIds: ["node-1", "node-2", "node-3"]
    });
  });

  it("does not leave a focus intent after the fusion workspace unmounts", () => {
    setBookPlotFusionFocusIntent(book, {
      fullTree: false,
      enabledNodeIds: []
    });
    clearBookPlotFusionFocusIntent(book);
    expect(getBookPlotFusionFocus(book)).toBeUndefined();
  });
});
