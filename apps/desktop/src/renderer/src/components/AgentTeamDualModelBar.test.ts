import { describe, expect, it } from "vitest";
import catalog from "./AgentTeamCatalogFeature.vue?raw";
import feature from "./WorkspaceFeatureModules.vue?raw";
import sidebar from "./LeftSidebar.vue?raw";
import composer from "./ConversationComposer.vue?raw";
import guide from "./WebnovelOnboardingDialog.vue?raw";
import hub from "./WebnovelWorkflowHub.vue?raw";
import shortWorkspace from "./WritingWorkspaceModule.vue?raw";
import longWorkspace from "./LongWorkspaceModule.vue?raw";

describe("single-model UI boundary", () => {
  it("has no dual-model component, slot editor or stage selector in any writing entry", () => {
    for (const source of [
      catalog,
      feature,
      sidebar,
      composer,
      guide,
      hub,
      shortWorkspace,
      longWorkspace
    ]) {
      expect(source).not.toMatch(
        /AgentTeamDualModelBar|dualModel|DualModel|dual-model|stage-models/
      );
    }
    expect(composer).toContain("<ConversationModelConfigSelect");
    expect(guide).toContain("cloudSkillsTitle");
    expect(guide).toContain("trackPresetOptions");
  });
});
