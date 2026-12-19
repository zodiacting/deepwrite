import { describe, expect, it } from "vitest";
import agentSource from "./AgentConversation.vue?raw";
import shellSource from "../WorkspaceShell.vue?raw";
import editorBridgeSource from "../composables/useLongWorkspaceModuleEditorBridge.ts?raw";
import editorPaneToggleSource from "./EditorPaneToggle.vue?raw";
import editorSource from "./LongWorkspaceEditor.vue?raw";
import source from "./LongWorkspaceModule.vue?raw";

describe("LongWorkspaceModule boundary", () => {
  it("owns the long conversation and editor surface", () => {
    expect(shellSource).toContain("<LongWorkspaceModule");
    expect(shellSource).not.toContain("<LongWorkspaceEditor");
    expect(source).toContain("<AgentConversation");
    expect(source).toContain("<LongWorkspaceEditor");
    expect(source).toContain('class="long-agent-column"');
    expect(source).toContain("<WorkspacePaneResizer");
    expect(source).toContain("paneLayout: WorkspacePaneLayout");
    expect(source).toContain(
      "paneLayout === 'agent-editor' || !rightCollapsed"
    );
    expect(source).toContain(
      "paneLayout === 'editor-agent' || !rightCollapsed"
    );
    expect(source).toContain(':right-pane-collapsed="rightCollapsed"');
    expect(editorSource).toContain("<EditorPaneToggle");
    expect(editorPaneToggleSource).toContain("expandAgentPane");
    expect(editorSource).toContain("emit('toggleRight')");
    expect(shellSource).toContain(':right-collapsed="rightCollapsed"');
  });

  it("signals when the inner input mounts, even after the workspace itself", () => {
    expect(agentSource).toContain(`@vue:mounted="emit('composerReady')"`);
    expect(source).toContain(`@composer-ready="emit('composerReady')"`);
    expect(shellSource).toContain('@composer-ready="focusPlanningDraft"');
  });

  it("reads high-frequency conversation state below the shell boundary", () => {
    expect(shellSource).toContain(
      ':conversation-controller="activeLongConversation"'
    );
    expect(shellSource).not.toContain("const longMessages = computed(");
    expect(shellSource).not.toContain("const longComposerDraft = computed(");
    expect(source).toContain("conversationController.messages.value");
    expect(source).toContain("props.conversationController?.draft.value");
    expect(source).toContain("conversationController.isBusy.value");
    expect(source).not.toMatch(/\bany\b/u);
  });

  it("preserves the inner editor port and multi-argument event contracts", () => {
    expect(source).toContain(
      "editorPortChange: [port: LongWorkspaceEditorPort | null]"
    );
    expect(source).toContain(':ref="captureEditorPort"');
    expect(source).toContain(
      'import LongWorkspaceEditor from "./LongWorkspaceEditor.vue"'
    );
    expect(source).toContain("useLongWorkspaceModuleEditorBridge({");
    expect(editorBridgeSource).toContain("isLongWorkspaceEditorPort(instance)");
    expect(source).not.toContain(
      'import { LongWorkspaceEditor } from "./lazyAppComponents"'
    );
    expect(editorBridgeSource).toContain("options.publish(null)");
    expect(shellSource).toContain(
      '@editor-port-change="updateLongWorkspaceEditorPort"'
    );
    expect(source).toContain('emit("renameStructureTitle", input, completion)');
    expect(source).toContain('emit("mutation", batch, completion)');
  });
});
