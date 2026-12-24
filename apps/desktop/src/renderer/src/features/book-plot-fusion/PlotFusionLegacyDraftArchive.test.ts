// @vitest-environment deepwrite-renderer
import { describe, expect, it } from "vitest";
import {
  bindingText,
  renderBindings
} from "../../components/bookBindings.test-support";
import PlotFusionLegacyDraftArchive from "./PlotFusionLegacyDraftArchive.vue";

const drafts = [
  {
    draftId: "draft-1",
    parentDraftId: null,
    version: 1,
    title: "历史第一稿",
    content: "迁移时必须保留的完整内容。",
    createdAt: "2026-12-22T00:00:00.000Z",
    treeVersion: 0
  },
  {
    draftId: "draft-2",
    parentDraftId: "draft-1",
    version: 2,
    title: "历史修订稿",
    content: "第二版也要完整保留。",
    createdAt: "2026-12-22T00:01:00.000Z",
    treeVersion: 1
  }
];

describe("PlotFusionLegacyDraftArchive", () => {
  it("shows every migrated adopted draft and identifies the active version", () => {
    const view = renderBindings(PlotFusionLegacyDraftArchive, {
      drafts,
      activeDraftId: "draft-2"
    });
    const text = bindingText(view.root);
    expect(text).toContain("历史采纳稿（2）");
    expect(text).toContain("迁移时必须保留的完整内容。");
    expect(text).toContain("第二版也要完整保留。");
    expect(text).toContain("迁移时当前稿");
    view.app.unmount();
  });

  it("does not render an archive for books without legacy drafts", () => {
    const view = renderBindings(PlotFusionLegacyDraftArchive, {
      drafts: [],
      activeDraftId: null
    });
    expect(view.nodes().some((node) => node.tagName === "DETAILS")).toBe(false);
    view.app.unmount();
  });
});
