// @vitest-environment deepwrite-renderer
import { describe, expect, it } from "vitest";
import { renderBindings, type BindingNode } from "./bookBindings.test-support";
import AgentTeamSettingsPanel from "./AgentTeamSettingsPanel.vue";
import LongAgentTeamSettingsPanel from "./LongAgentTeamSettingsPanel.vue";
import featureSource from "./WorkspaceFeatureModules.vue?raw";

describe("retired team editors", () => {
  it.each([AgentTeamSettingsPanel, LongAgentTeamSettingsPanel])(
    "shows the single-agent boundary without editable team controls",
    (component) => {
      const view = renderBindings(component, {});
      const collect = (node: BindingNode): string =>
        node.text + node.children.map(collect).join("");
      const tags = (node: BindingNode): string[] => [
        node.tag,
        ...node.children.flatMap(tags)
      ];
      expect(collect(view.root)).toContain("同一智能体");
      expect(collect(view.root)).toContain("对话中选择的模型");
      expect(tags(view.root)).not.toEqual(expect.arrayContaining(["button"]));
      view.app.unmount();
    }
  );
  it("keeps legacy editors out of the active workspace", () => {
    expect(featureSource).not.toContain("<AgentTeamSettingsPanel");
  });
});
