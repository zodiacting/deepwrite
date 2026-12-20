// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { activate, renderBindings } from "./bookBindings.test-support";
import FusionPlotSpine from "./FusionPlotSpine.vue";
import type { Highlight } from "../utils/smartFusion";

function material(key: string, title: string, quote: string): Highlight {
  const book = {
    kind: "paste" as const,
    key: `paste:${key}`,
    title,
    version: "draft",
    chapter: "第一章",
    text: quote
  };
  return {
    clip: {
      page: {
        book,
        chapterId: `chapter:${key}`,
        chapter: "第一章",
        offset: 0,
        content: quote,
        nextOffset: null
      },
      start: 0,
      text: quote
    },
    event: `${title}中的选择`,
    appeal: "改变下一步的代价",
    focus: "一个选择让另一条线付出代价",
    selected: true,
    locked: false
  };
}

const apps: Array<() => void> = [];
afterEach(() => apps.splice(0).forEach((dispose) => dispose()));

it("shows an ordered plot spine with source citations and emits a move request", async () => {
  const first = material("a", "甲书", "她把最后一张车票让给了仇人。"),
    second = material("b", "乙书", "他交出了唯一能翻案的账本。");
  const onMove = vi.fn();
  const view = renderBindings(FusionPlotSpine, {
    selected: [first, second],
    locked: false,
    onMove
  });
  apps.push(() => view.app.unmount());

  const nodes = view.nodes();
  expect(nodes.some((node) => node.text.includes("甲书"))).toBe(true);
  expect(nodes.some((node) => node.text.includes("乙书"))).toBe(true);
  expect(nodes.some((node) => node.text.includes("原文出处"))).toBe(true);
  const moveUp = nodes.find(
    (node) =>
      node.tag === "button" &&
      node.props["aria-label"] === "将第 2 条主干素材上移"
  );
  expect(moveUp).toBeDefined();
  await activate(moveUp!);
  expect(onMove).toHaveBeenCalledWith(second, -1);
});
