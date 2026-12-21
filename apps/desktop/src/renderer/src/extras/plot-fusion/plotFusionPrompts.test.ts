// @vitest-environment deepwrite-renderer
import { afterEach, expect, it } from "vitest";
import { locale } from "../../i18n";
import { renderBindings } from "../../components/bookBindings.test-support";
import PlotFusionPromptMenu from "./PlotFusionPromptMenu.vue";
import { plotFusionPrompts, buildPlotFusionPrompt } from "./plotFusionPrompts";
import { session } from "./plotFusion.test-support";

it("builds six structured prompts from active tree layers and style anchor", () => {
  const s = session("prompt", ["Anchor Style", "Fusion Group", "Nested Arc"]);
  s.tree[0]!.styleAnchor = true;
  s.tree[1]!.relation = "fusion_group";
  s.tree[2]!.parentId = s.tree[1]!.nodeId;
  s.tree[2]!.relation = "sub_arc";
  expect(plotFusionPrompts).toHaveLength(6);
  const deep = buildPlotFusionPrompt("deep", s);
  expect(deep).toContain("Anchor Style");
  expect(deep).toContain("2.1");
  expect(deep).toContain("fusion_group");
  expect(buildPlotFusionPrompt("retarget", s)).toContain("新题材与主角身份");
  expect(buildPlotFusionPrompt("style_sample", s)).toContain("2500–3000");
});

it("excludes disabled ancestors, losing alternate branches and inactive style anchors", () => {
  const s = session("effective-prompts", [
    "Parent",
    "Child",
    "Alternate A",
    "Alternate B",
    "Hidden Anchor"
  ]);
  const [parent, child, altA, altB, hiddenAnchor] = s.tree;
  child!.parentId = parent!.nodeId;
  child!.relation = "sub_arc";
  parent!.enabled = false;
  altA!.relation = "alt_branch";
  altB!.relation = "alt_branch";
  hiddenAnchor!.parentId = parent!.nodeId;
  hiddenAnchor!.styleAnchor = true;
  const prompt = buildPlotFusionPrompt("deep", s);
  expect(prompt).not.toContain("Parent");
  expect(prompt).not.toContain("Child");
  expect(prompt).toContain("Alternate A");
  expect(prompt).not.toContain("Alternate B");
  expect(prompt).not.toContain("Hidden Anchor");
  expect(prompt).toContain("未设置（请先选择文风基准）");
});

afterEach(() => {
  locale.value = "zh-CN";
});

it("renders all prompt menu titles and descriptions in English", () => {
  locale.value = "en-US";
  const view = renderBindings(PlotFusionPromptMenu, {
    session: session("english-prompts")
  });
  try {
    const nodes = view.nodes();
    expect(
      nodes.filter((node) => node.tagName === "STRONG").map((node) => node.text)
    ).toEqual([
      "Deep plot fusion",
      "Fuse multiple threads in one scene",
      "Retarget the setting and character roles",
      "Audit causality and payoffs",
      "Draft in the anchor style",
      "Rewrite one scene and strengthen its twist"
    ]);
    const descriptions = nodes
      .filter((node) => node.tagName === "SMALL")
      .map((node) => node.text);
    expect(descriptions).toHaveLength(6);
    expect(descriptions.join(" ")).toContain("causally connected main story");
    expect(descriptions.join(" ")).not.toMatch(/[一-鿿]/u);
  } finally {
    view.app.unmount();
  }
});
