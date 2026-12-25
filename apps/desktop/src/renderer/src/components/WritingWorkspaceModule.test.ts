import { expectSourceToContain } from "../../../test-utils/sourceText";
import { describe, expect, it } from "vitest";
import appSource from "../WorkspaceShell.vue?raw";
import asyncComponentsSource from "./lazyAppComponents.ts?raw";
import featureImportsSource from "./lazyFeatureImports.ts?raw";
const lazyComponentsSource = `${asyncComponentsSource}\n${featureImportsSource}`;
import source from "./WritingWorkspaceModule.vue?raw";
import rightEditorSource from "./RightEditorPane.vue?raw";

describe("WritingWorkspaceModule boundary", () => {
  it("owns the default short and script conversation/editor surface", () => {
    expect(source).toContain("<AgentConversation");
    expect(source).toContain(
      'import { AgentConversation } from "./lazyAppComponents"'
    );
    expect(source).not.toContain(
      'import AgentConversation from "./AgentConversation.vue"'
    );
    expectSourceToContain(
      lazyComponentsSource,
      '() => import("./AgentConversation.vue")'
    );
    expect(source).toContain("<RightEditorPane");
    expect(source).toContain("<WorkspacePaneResizer");
    expect(source).toContain("paneLayout: WorkspacePaneLayout");
    expect(source).toContain(
      "paneLayout === 'agent-editor' || !rightCollapsed"
    );
    expect(rightEditorSource).toContain('v-show="!rightPane || !rightPaneCollapsed"');
    expect(source).toContain(':right-pane-collapsed="rightPane.collapsed"');
    expect(source).toContain(":right-pane=\"paneLayout === 'editor-agent'\"");
    expect(source).toContain(":right-pane=\"paneLayout === 'agent-editor'\"");
    expect(appSource).toContain("<WritingWorkspaceModule");
    expect(appSource).toContain("activeFeature === 'conversation'");
    expect(appSource).not.toContain("<RightEditorPane");
  });

  it("keeps linked sources and plot cards inside the regular editor, not the desktop grid", () => {
    const writing = source.slice(source.indexOf("</BookPlotFusionWorkspace>"));
    const editor = writing.slice(
      writing.indexOf("<RightEditorPane"),
      writing.indexOf("</RightEditorPane>")
    );
    expect(editor).toContain("<template #fusion-status>");
    for (const control of ["<PlotFusionActivePill", "<PlotCardList"]) {
      expect(editor).toContain(control);
      expect(writing.replace(editor, "")).not.toContain(control);
    }
    expect(rightEditorSource).toContain('<slot name="fusion-status" />');
  });

  it("keeps high-frequency conversation refs inside the module", () => {
    expect(source).toContain(
      "conversationController: AgentConversationController"
    );
    expect(source).toContain("conversationContext: WritingConversationContext");
    expect(source).toContain('v-bind="conversationContext"');
    expect(source).toContain(
      ':messages="conversationController.messages.value"'
    );
    expect(source).toContain(':draft="conversationController.draft.value"');
    expect(source).toContain('v-bind="editor"');
    expect(source).toContain("AgentConversationPublicProps");
    expect(source).toContain("RightEditorPanePublicProps");
    expect(source).not.toMatch(/\bany\b/u);
    expect(appSource).toContain(
      ':conversation-controller="activeConversation"'
    );
    expect(appSource).toContain(
      ':conversation-context="writingConversationContext"'
    );
    expect(appSource).toContain('@update:draft="updateComposerDraft"');
    expect(appSource).not.toContain("const writingWorkspaceViewModel");
    expect(appSource).not.toContain("const composerDraft = computed");
    expect(appSource).toContain('@save="applyDocument"');
  });

  it("keeps the left navigation resizer in the App shell", () => {
    expect(appSource).toContain('class="pane-resizer pane-resizer-left"');
    expect(source).not.toContain("pane-resizer-left");
    expect(source).not.toContain("workspaceMainView");
  });
});
