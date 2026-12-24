// @vitest-environment deepwrite-renderer
import { describe, expect, it, vi } from "vitest";
import {
  activate,
  bindingButton,
  bindingText,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import FusionLocalScanBadge from "./FusionLocalScanBadge.vue";

const render = useBindingInteractions();

describe("FusionLocalScanBadge", () => {
  it("shows local findings and emits draft ranges for navigation", async () => {
    const locate = vi.fn();
    const view = render(FusionLocalScanBadge, {
      result: {
        truncated: false,
        nameMatches: [
          {
            start: 2,
            end: 5,
            text: "沈知遥",
            sourceNames: ["参考书甲"]
          }
        ],
        overlapMatches: [
          {
            start: 10,
            end: 24,
            text: "连续原文片段测试内容",
            sourceId: "source_1",
            bookTitle: "参考书甲",
            chapterLabel: "第一章",
            sources: [
              {
                sourceId: "source_1",
                bookTitle: "参考书甲",
                chapterLabel: "第一章"
              }
            ]
          }
        ]
      },
      loading: false,
      sourceCount: 1,
      onLocate: locate
    });
    expect(bindingText(view.root)).toContain("1 处疑似原名 · 1 处连续原文重合");
    expect(bindingText(view.root)).toContain("参考书甲 · 第一章");
    await activate(bindingButton(view.root, "疑似原书专名：沈知遥"));
    expect(locate).toHaveBeenCalledWith({ start: 2, end: 5 });
    const overlapButton = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" &&
          bindingText(node).includes("连续原文片段测试内容")
      );
    expect(overlapButton).toBeDefined();
    await activate(overlapButton!);
    expect(locate).toHaveBeenLastCalledWith({ start: 10, end: 24 });
  });
});
