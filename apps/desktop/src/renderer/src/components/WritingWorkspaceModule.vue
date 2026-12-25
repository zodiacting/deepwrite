<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref } from "vue";
import type {
  AdaptationGuideBook,
  BookPlotFusionBookRef
} from "@maomaoxiezuo/contracts/renderer";
import { provideBookImageContext } from "../composables/bookImageContext";
import type {
  ThinkingLevel,
  UserPromptAttachment,
  WorkspacePaneLayout
} from "@maomaoxiezuo/contracts";
import type {
  AgentApprovalMode,
  EditorTextReference
} from "../types/conversation";
import type { WriteApprovalRevisionRequest } from "../composables/agent-conversation/write-approval";
import type { AgentConversationController } from "../composables/useAgentConversation";
import { AgentConversation } from "./lazyAppComponents";
import type { WebnovelPolishRequest } from "../composables/useWebnovelPolishSelection";
import RightEditorPane from "./RightEditorPane.vue";
import WorkspacePaneResizer from "./WorkspacePaneResizer.vue";
import type { EditorCompositionChange } from "../composables/useEditorComposition";
import BookPlotFusionWorkspace from "../features/book-plot-fusion/BookPlotFusionWorkspace.vue";
import PlotFusionActivePill from "../features/book-plot-fusion/PlotFusionActivePill.vue";
import PlotCardList from "../features/book-plot-fusion/PlotCardList.vue";
import { useCatalogFusionTargets } from "../features/book-plot-fusion/useCatalogFusionTargets";
import type { FusionTargetOption } from "../features/book-plot-fusion/types";

const ScriptAdaptationGuide = defineAsyncComponent(
  () => import("../features/script-adaptation/ScriptAdaptationGuide.vue")
);
const conversationView = ref<{
  focusWorkflowTarget(
    kind?: "review" | "question" | "model" | "composer"
  ): Promise<void>;
}>();

type AgentConversationPublicProps = InstanceType<
  typeof AgentConversation
>["$props"];
type RightEditorPanePublicProps = InstanceType<
  typeof RightEditorPane
>["$props"];

type WritingConversationContext = Readonly<
  Pick<
    AgentConversationPublicProps,
    | "runtimeAvailable"
    | "canRewriteHistory"
    | "submitEditedMessage"
    | "contextTitle"
    | "bookTitle"
    | "stageLabel"
    | "agentLabel"
    | "agentId"
    | "agentWorkspaceType"
    | "agentBookId"
    | "agentBookGenre"
    | "allowLiveEditReview"
    | "libraryDomain"
    | "librarySkills"
    | "welcomeShortcuts"
    | "availableSkills"
    | "availableMaterials"
    | "editorReferences"
    | "leftCollapsed"
    | "rightCollapsed"
  >
>;

type WritingEditorViewModel = Readonly<
  Pick<
    RightEditorPanePublicProps,
    | "document"
    | "resourceId"
    | "draftState"
    | "locateReference"
    | "locked"
    | "lockedLabel"
    | "saving"
    | "manualSaving"
    | "formatAllPending"
    | "autoSaveEnabled"
    | "defaultViewMode"
    | "boundToCurrentBook"
    | "sectionTabs"
    | "activeSectionId"
    | "sectionTabsLabel"
    | "canCreateSection"
    | "createSectionLabel"
    | "showDeleteSection"
    | "canDeleteSection"
    | "deleteSectionLabel"
    | "entrySearchItems"
  >
>;

const props = defineProps<{
  conversationController: AgentConversationController;
  conversationContext: WritingConversationContext;
  editor: WritingEditorViewModel;
  paneLayout: WorkspacePaneLayout;
  guideOpen?: boolean;
  adaptationBook?: AdaptationGuideBook | undefined;
  adaptationSourceAvailable?: boolean;
  adaptationSourceChanged?: boolean;
  adaptationDirty?: boolean;
  refreshAdaptation?: () => Promise<unknown>;
  rightCollapsed: boolean;
  polishBusy?: boolean;
  fusionEditor?: WritingEditorViewModel | null | undefined;
  treeVisit?: { bookId: string } | undefined;
  fusionEditorTarget?: FusionTargetOption | null | undefined;
}>();
const rightPane = computed(() => ({ collapsed: props.rightCollapsed }));
const { fusionBook, fusionTargets, activeDocumentFusionTargets, fusionView } =
  useCatalogFusionTargets(() => props.editor.document);
const fusionWorkspaceVisible = computed(
  () => fusionView.value || Boolean(props.fusionEditor)
);
async function prepareFusionPrompt(value: string): Promise<void> {
  props.conversationController.overrideNextApprovalMode("request-approval");
  const current = props.conversationController.draft.value;
  emit("update:draft", current ? `${current}\n\n${value}` : value);
  await nextTick();
  await conversationView.value?.focusWorkflowTarget("composer");
}

provideBookImageContext(() => {
  const document = props.editor.document;
  return document.domain === "creation" &&
    document.workspaceType &&
    document.workspaceId
    ? {
        book: {
          projectType: document.workspaceType,
          projectId: document.workspaceId
        }
      }
    : undefined;
});

const emit = defineEmits<{
  "update:draft": [value: string];
  clearEditorReferences: [];
  removeEditorReference: [referenceId: string];
  locateEditorReference: [reference: EditorTextReference];
  newConversation: [];
  openRoleConversation: [role: "planning" | "drafting"];
  workflowPrompt: [
    payload: {
      prompt: string;
      role: "planning" | "drafting" | "review";
      prepareScope?: () => boolean;
      appendToActiveDraft?: boolean;
    }
  ];
  selectConversation: [sessionId: string];
  send: [attachments: UserPromptAttachment[]];
  requestApprovalChanges: [payload: WriteApprovalRevisionRequest];
  stop: [];
  suggestion: [value: string];
  toggleLeft: [];
  toggleRight: [];
  selectModel: [modelId: string];
  selectThinking: [level: ThinkingLevel];
  selectTemperature: [temperature: number];
  selectApproval: [mode: AgentApprovalMode];
  openWebnovelOnboarding: [];
  reviewEdit: [
    payload: {
      runId: string;
      proposalId: string;
      decision: "accept" | "reject";
    }
  ];
  locateEditProposal: [payload: { runId: string; proposalId: string }];
  discardEditProposal: [payload: { runId: string; proposalId: string }];
  collapse: [];
  save: [payload: { id: string; title: string; content: string }];
  liveChange: [payload: { id: string; title: string; content: string }];
  compositionChange: [change: EditorCompositionChange];
  formatAllBodies: [];
  insertSelection: [reference: EditorTextReference];
  polish: [request: WebnovelPolishRequest];
  selectSection: [sectionId: string];
  createSection: [];
  deleteSection: [];
  selectDraftFile: [fileKind: "body" | "character-state"];
  selectEntrySearchResult: [documentId: string];
  prepareEntrySearch: [];
  adaptationDocument: [documentId: string];
  adaptationSource: [];
  restoreAdaptationSource: [];
  configureAdaptationModels: [];
  plotCardsChanged: [];
  selectPlotCard: [bookId: string, itemId: string];
  openPlotFusion: [bookId: string];
  openPlotFusionTarget: [bookId: string, target: FusionTargetOption];
  closeFusionEditor: [];
  openFusionEditor: [];
  plotFusionMigrated: [book: BookPlotFusionBookRef];
}>();

async function prepareAdaptationPrompt(
  prompt: string,
  role: "planning" | "drafting" | "review"
): Promise<void> {
  emit("workflowPrompt", { prompt, role, appendToActiveDraft: true });
  await nextTick();
  conversationView.value?.focusWorkflowTarget();
}
</script>

<template>
  <BookPlotFusionWorkspace
    v-if="fusionWorkspaceVisible && fusionBook"
    :key="fusionBook.projectId"
    :book="fusionBook"
    :tree-visit="treeVisit"
    :draft-scope="conversationController.draftFusionScope"
    :session-id="conversationController.sessionId.value"
    :targets="fusionTargets"
    :left-collapsed="conversationContext.leftCollapsed"
    :editor-open="Boolean(fusionEditor)"
    :editor-available="Boolean(fusionEditorTarget)"
    :editor-target="fusionEditorTarget"
    @expand-left="emit('toggleLeft')"
    @quick-prompt="prepareFusionPrompt"
    @workflow-prompt="emit('workflowPrompt', $event)"
    @open-target="
      fusionBook && emit('openPlotFusionTarget', fusionBook.projectId, $event)
    "
    @close-editor="emit('closeFusionEditor')"
    @open-editor="emit('openFusionEditor')"
    @migrated="emit('plotFusionMigrated', $event)"
  >
    <template #conversation="{ headerTarget }">
      <AgentConversation
        :header-target="headerTarget"
        ref="conversationView"
        v-bind="conversationContext"
        :left-collapsed="false"
        :right-pane="false"
        :right-collapsed="false"
        :messages="conversationController.messages.value"
        :conversation-history="conversationController.history.value"
        :current-session-id="conversationController.sessionId.value"
        :conversation-role="conversationController.conversationRole.value"
        @open-role-conversation="emit('openRoleConversation', $event)"
        @workflow-prompt="emit('workflowPrompt', $event)"
        :draft="conversationController.draft.value"
        :responding="conversationController.isBusy.value"
        :can-send="conversationController.canSend.value"
        :can-send-attachments="conversationController.canSendAttachments.value"
        :can-stop="conversationController.canStop.value"
        :follow-ups="conversationController.followUps"
        :draft-scope="conversationController.draftFusionScope"
        :models="conversationController.configuredModels.value"
        :selected-model-id="conversationController.selectedModelId.value"
        :thinking-level="conversationController.thinkingLevel.value"
        :web-search-enabled="conversationController.webSearchEnabled.value"
        :temperature="conversationController.temperature.value"
        :approval-mode="conversationController.approvalMode.value"
        :user-input-request="conversationController.pendingUserInput.value"
        :user-input-submitting="
          conversationController.submittingUserInput.value
        "
        :write-approval-items="conversationController.writeApprovalItems.value"
        :write-approval-submit-failed="
          conversationController.writeApprovalSubmitFailed.value
        "
        @update:draft="emit('update:draft', $event)"
        @new-conversation="emit('newConversation')"
        @select-conversation="emit('selectConversation', $event)"
        @send="emit('send', $event)"
        @request-approval-changes="emit('requestApprovalChanges', $event)"
        @stop="emit('stop')"
        @suggestion="emit('suggestion', $event)"
        @toggle-right="emit('toggleRight')"
        @select-model="emit('selectModel', $event)"
        @select-thinking="emit('selectThinking', $event)"
        @toggle-web-search="
          conversationController.selectWebSearchEnabled($event)
        "
        @select-temperature="emit('selectTemperature', $event)"
        @select-approval="emit('selectApproval', $event)"
        @open-webnovel-onboarding="emit('openWebnovelOnboarding')"
        @review-edit="emit('reviewEdit', $event)"
        @locate-edit-proposal="emit('locateEditProposal', $event)"
        @discard-edit-proposal="emit('discardEditProposal', $event)"
        @clear-editor-references="emit('clearEditorReferences')"
        @remove-editor-reference="emit('removeEditorReference', $event)"
        @locate-editor-reference="emit('locateEditorReference', $event)"
        @submit-user-input="conversationController.submitUserInput($event)"
        @retry-write-approval="conversationController.retryWriteApproval()"
      />
    </template>
    <template #editor>
      <RightEditorPane
        v-if="fusionEditor"
        v-bind="fusionEditor"
        :fusion-book="fusionBook ?? undefined"
        :polish-busy="polishBusy || conversationController.isBusy.value"
        :right-pane="false"
        :right-pane-collapsed="false"
        @polish="emit('polish', $event)"
        @collapse="emit('closeFusionEditor')"
        @toggle-right="emit('closeFusionEditor')"
        @save="emit('save', $event)"
        @live-change="emit('liveChange', $event)"
        @composition-change="emit('compositionChange', $event)"
        @format-all-bodies="emit('formatAllBodies')"
        @insert-selection="emit('insertSelection', $event)"
        @select-section="emit('selectSection', $event)"
        @create-section="emit('createSection')"
        @delete-section="emit('deleteSection')"
        @select-draft-file="emit('selectDraftFile', $event)"
        @select-entry-search-result="emit('selectEntrySearchResult', $event)"
        @prepare-entry-search="emit('prepareEntrySearch')"
      />
    </template>
    <template #legacy-upgrade>
      <PlotCardList
        v-if="fusionBook"
        :book-id="fusionBook.projectId"
        :compact="true"
        @changed="emit('plotCardsChanged')"
      />
    </template>
  </BookPlotFusionWorkspace>
  <template v-else>
    <AgentConversation
      ref="conversationView"
      v-show="paneLayout === 'agent-editor' || !rightCollapsed"
      v-bind="conversationContext"
      :right-pane="paneLayout === 'editor-agent'"
      :messages="conversationController.messages.value"
      :conversation-history="conversationController.history.value"
      :current-session-id="conversationController.sessionId.value"
      :conversation-role="conversationController.conversationRole.value"
      @open-role-conversation="emit('openRoleConversation', $event)"
      @workflow-prompt="emit('workflowPrompt', $event)"
      :draft="conversationController.draft.value"
      :responding="conversationController.isBusy.value"
      :can-send="conversationController.canSend.value"
      :can-send-attachments="conversationController.canSendAttachments.value"
      :can-stop="conversationController.canStop.value"
      :follow-ups="conversationController.followUps"
      :draft-scope="conversationController.draftFusionScope"
      :models="conversationController.configuredModels.value"
      :selected-model-id="conversationController.selectedModelId.value"
      :thinking-level="conversationController.thinkingLevel.value"
      :web-search-enabled="conversationController.webSearchEnabled.value"
      :temperature="conversationController.temperature.value"
      :approval-mode="conversationController.approvalMode.value"
      :user-input-request="conversationController.pendingUserInput.value"
      :user-input-submitting="conversationController.submittingUserInput.value"
      :write-approval-items="conversationController.writeApprovalItems.value"
      :write-approval-submit-failed="
        conversationController.writeApprovalSubmitFailed.value
      "
      @update:draft="emit('update:draft', $event)"
      @new-conversation="emit('newConversation')"
      @select-conversation="emit('selectConversation', $event)"
      @send="emit('send', $event)"
      @request-approval-changes="emit('requestApprovalChanges', $event)"
      @stop="emit('stop')"
      @suggestion="emit('suggestion', $event)"
      @toggle-left="emit('toggleLeft')"
      @toggle-right="emit('toggleRight')"
      @select-model="emit('selectModel', $event)"
      @select-thinking="emit('selectThinking', $event)"
      @toggle-web-search="conversationController.selectWebSearchEnabled($event)"
      @select-temperature="emit('selectTemperature', $event)"
      @select-approval="emit('selectApproval', $event)"
      @open-webnovel-onboarding="emit('openWebnovelOnboarding')"
      @review-edit="emit('reviewEdit', $event)"
      @locate-edit-proposal="emit('locateEditProposal', $event)"
      @discard-edit-proposal="emit('discardEditProposal', $event)"
      @clear-editor-references="emit('clearEditorReferences')"
      @remove-editor-reference="emit('removeEditorReference', $event)"
      @locate-editor-reference="emit('locateEditorReference', $event)"
      @submit-user-input="conversationController.submitUserInput($event)"
      @retry-write-approval="conversationController.retryWriteApproval()"
    >
      <template v-if="adaptationBook && refreshAdaptation" #workflow>
        <ScriptAdaptationGuide
          v-show="guideOpen"
          :key="adaptationBook.id"
          :book="adaptationBook"
          :controller="conversationController"
          :source-available="Boolean(adaptationSourceAvailable)"
          :source-changed="Boolean(adaptationSourceChanged)"
          :dirty="Boolean(adaptationDirty)"
          :refresh="refreshAdaptation"
          @prompt="prepareAdaptationPrompt"
          @open-drafting="emit('openRoleConversation', 'drafting')"
          @document="emit('adaptationDocument', $event)"
          @source="emit('adaptationSource')"
          @restore-source="emit('restoreAdaptationSource')"
          @models="emit('configureAdaptationModels')"
          @review="conversationView?.focusWorkflowTarget('review')"
          @focus-composer="conversationView?.focusWorkflowTarget($event)"
        />
      </template>
    </AgentConversation>

    <RightEditorPane
      v-bind="editor"
      :fusion-book="fusionBook ?? undefined"
      :polish-busy="polishBusy || conversationController.isBusy.value"
      @polish="emit('polish', $event)"
      :right-pane="paneLayout === 'agent-editor'"
      :right-pane-collapsed="rightPane.collapsed"
      @collapse="emit('collapse')"
      @toggle-right="emit('toggleRight')"
      @save="emit('save', $event)"
      @live-change="emit('liveChange', $event)"
      @composition-change="emit('compositionChange', $event)"
      @format-all-bodies="emit('formatAllBodies')"
      @insert-selection="emit('insertSelection', $event)"
      @select-section="emit('selectSection', $event)"
      @create-section="emit('createSection')"
      @delete-section="emit('deleteSection')"
      @select-draft-file="emit('selectDraftFile', $event)"
      @select-entry-search-result="emit('selectEntrySearchResult', $event)"
      @prepare-entry-search="emit('prepareEntrySearch')"
    >
      <template #fusion-status>
        <PlotFusionActivePill
          v-if="fusionBook && activeDocumentFusionTargets.length"
          :book="fusionBook"
          :targets="activeDocumentFusionTargets"
          @open="fusionBook && emit('openPlotFusion', fusionBook.projectId)"
          @preview="fusionBook && emit('openPlotFusion', fusionBook.projectId)"
        />
        <PlotCardList
          v-if="
            editor.document.workspaceId &&
            editor.document.stageId === 'plot_design'
          "
          :book-id="editor.document.workspaceId"
          :current-document-id="editor.document.id"
          @changed="emit('plotCardsChanged')"
          @open="
            editor.document.workspaceId &&
            emit('selectPlotCard', editor.document.workspaceId, $event)
          "
        />
      </template>
    </RightEditorPane>

    <WorkspacePaneResizer />
  </template>
</template>
