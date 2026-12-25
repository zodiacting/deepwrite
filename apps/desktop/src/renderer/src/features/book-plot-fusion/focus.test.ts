import { afterEach, describe, expect, it } from "vitest";
import {
  clearBookPlotFusionFocusIntent,
  getBookPlotFusionFocus,
  setBookPlotFusionFocusIntent
} from "./focus";

const book = { projectType: "long" as const, projectId: "book-focus" };

afterEach(() => clearBookPlotFusionFocusIntent(book));

describe("book Plot Fusion focus intent", () => {
  it("leaves an unpinned full tree to Main without explicit link targets", () => {
    setBookPlotFusionFocusIntent(book, { fullTree: true });
    expect(getBookPlotFusionFocus(book)).toEqual({ view: "fusion" });
  });

  it("passes the chosen node as a focused subtree", () => {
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

  it("passes the captured IDs for an explicit full-tree workflow", () => {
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
