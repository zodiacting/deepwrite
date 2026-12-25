<script setup lang="ts">
import { useWebnovelPolishActions } from "../composables/useWebnovelPolishActions";
import { provideBookImageContext } from "../composables/bookImageContext";
import { builtinAgentLabel } from "../i18n/builtinLabels";
import { createScopedTranslator } from "../i18n";
import { computed, watch } from "vue";
import type {
  BookPlotFusionBookRef,
  LongArcId,
  LongAgentProfile,
  LongBookSummary,
  LongCharacterId,
  LongWorkspaceImpactConfirmation,
  LongWorkspaceIndexSnapshot,
  LongWorkspaceOperationBatch,
  LongWriteDocumentResult,
  TextViewMode,
  ThinkingLevel,
  UserPromptAttachment,
  WorkspacePaneLayout
} from "@maomaoxiezuo/contracts";
import type { WriteApprovalRevisionRequest } from "../composables/agent-conversation/write-approval";
import type { AgentConversationController } from "../composables/useAgentConversation";
import { useLongWorkspaceModuleEditorBridge } from "../composables/useLongWorkspaceModuleEditorBridge";
import { usePendingEditorReferences } from "../composables/usePendingEditorReferences";
import type { LongWorkspaceProposalItem } from "../composables/useLongWorkspaceProposals";
import type { LongWorkspaceEditorPort } from "../composables/useLongWorkspaceSessionCoordinator";
import type {
  LongWorkspaceFileContext,
  LongWorkspaceRefreshStatus
} from "../stores/longWorkspaceStore";
import type {
  AgentApprovalMode,
  ComposerReferenceOption,
  ConversationMessageRewriteRequest
} from "../types/conversation";
import type {
  LongStructureMutationCompletion,
  LongWorkspaceSelection
} from "../types/longWorkspace";
import { LONG_WORKSPACE_ROOT_LABELS } from "../utils/longWorkspaceResourceTree";
import { uiMessage } from "../ui-feedback";
import AgentConversation from "./AgentConversation.vue";
import AppIcon from "./AppIcon.vue";
import LongWorkspaceEditor from "./LongWorkspaceEditor.vue";
import LongWorkspaceLoading from "./LongWorkspaceLoading.vue";
import LongWorkspacePanePlaceholder from "./LongWorkspacePanePlaceholder.vue";
import WorkspacePaneResizer from "./WorkspacePaneResizer.vue";
import type {
  LongPreloadApi,
  StoryBlockLibraryApi
} from "@maomaoxiezuo/contracts/renderer";
import type { FusionTargetOption } from "../features/book-plot-fusion/types";
import BookPlotFusionWorkspace from "../features/book-plot-fusion/BookPlotFusionWorkspace.vue";
import BookPlotFusionLongConversation from "../features/book-plot-fusion/BookPlotFusionLongConversation.vue";
import PlotFusionActivePill from "../features/book-plot-fusion/PlotFusionActivePill.vue";

const t = createScopedTranslator("components.longWorkspaceModule");

const props = defineProps<{
  conversationController: AgentConversationController | null;
  book: LongBookSummary | null;
  selection: LongWorkspaceSelection | null;
  workspaceIndex: LongWorkspaceIndexSnapshot | null;
  agentProfile: LongAgentProfile | null;
  availableSkillReferences: ComposerReferenceOption[];
  availableMaterialReferences: ComposerReferenceOption[];
  proposalItems: LongWorkspaceProposalItem[];
  refreshStatus: LongWorkspaceRefreshStatus | null;
  runtimeAvailable: boolean;
  sendContextReady: boolean;
  sendPreflightPending: boolean;
  editorLocked: boolean;
  editorLockedReason: string | undefined;
  loading: boolean;
  leftCollapsed: boolean;
  paneLayout: WorkspacePaneLayout;
  defaultTextViewMode: TextViewMode;
  autoSaveEnabled: boolean;
  rightCollapsed: boolean;
  longApi?: LongPreloadApi | undefined;
  storyBlockApi?: StoryBlockLibraryApi | undefined;
  fusionEditorSelection?: LongWorkspaceSelection | null | undefined;
  treeVisit?: { bookId: string } | undefined;
  fusionEditorTarget?: FusionTargetOption | null | undefined;
}>();

provideBookImageContext(() =>
  props.book
    ? { book: { projectType: "long", projectId: props.book.id } }
    : undefined
);

const emit = defineEmits<{
  "update:draft": [value: string];
  openPlotFusion: [bookId: string];
  openPlotFusionTarget: [bookId: string, target: FusionTargetOption];
  closeFusionEditor: [];
  openFusionEditor: [];
  plotFusionMigrated: [book: BookPlotFusionBookRef];
  composerReady: [];
  editorPortChange: [port: LongWorkspaceEditorPort | null];
  expandLeft: [];
  toggleLeft: [];
  toggleRight: [];
  collapseRight: [];
  newConversation: [
    role?: import("@maomaoxiezuo/contracts").LongConversationRole
  ];
  openDrafting: [];
  openRoleConversation: [role: "planning" | "drafting"];
  workflowPrompt: [
    payload: {
      prompt: string;
      role: "planning" | "drafting" | "review";
      sendImmediately: boolean;
    }
  ];
  selectConversation: [sessionId: string];
  send: [
    request: UserPromptAttachment[] | ConversationMessageRewriteRequest,
    completion?: (started: boolean) => void
  ];
  stop: [];
  suggestion: [value: string];
  selectModel: [modelId: string];
  selectThinking: [level: ThinkingLevel];
  selectTemperature: [temperature: number];
  selectApproval: [mode: AgentApprovalMode];
  openWebnovelOnboarding: [];
  requestApprovalChanges: [payload: WriteApprovalRevisionRequest];
  reviewEdit: [
    payload: {
      runId: string;
      proposalId: string;
      decision: "accept" | "reject";
    }
  ];
  locateEditProposal: [payload: { runId: string; proposalId: string }];
  approveLongProposal: [eventId: string];
  discardEditProposal: [payload: { runId: string; proposalId: string }];
  rejectLongProposal: [eventId: string];
  retryLongProposalPreview: [eventId: string];
  locateLongProposal: [eventId: string];
  retryWorkspaceRefresh: [];
  saved: [result: LongWriteDocumentResult, content: string];
  contextChange: [context: LongWorkspaceFileContext | null];
  selectCharacter: [
    characterId: LongCharacterId,
    done?: (accepted: boolean) => void
  ];
  selectPlotPoint: [plotPointId: LongArcId];
  selectEntrySearchResult: [fileId: string];
  renameCharacter: [
    input: { characterId: LongCharacterId; name: string },
    completion: (succeeded: boolean) => void
  ];
  renameStructureTitle: [
    input: {
      kind: "worldbuilding" | "volume" | "plotPoint" | "chapterCard";
      id: string;
      title: string;
    },
    completion: (succeeded: boolean) => void
  ];
  createCharacter: [];
  createWorldbuildingItem: [];
  createPlotPoint: [];
  createVolume: [];
  previewDeleteStructure: [
    input: {
      kind: "character" | "volume" | "plotPoint" | "chapterCard";
      id: string;
      title: string;
    },
    completion: (impact?: LongWorkspaceImpactConfirmation) => void
  ];
  deleteStructure: [
    input: {
      kind: "character" | "volume" | "plotPoint" | "chapterCard";
      id: string;
      title: string;
      expectedImpact: LongWorkspaceImpactConfirmation;
    },
    completion: (
      succeeded: boolean,
      changedImpact?: LongWorkspaceImpactConfirmation
    ) => void
  ];
  saveVolumeOutline: [
    input: { volumeId: string; outline: string },
    completion: (succeeded: boolean) => void
  ];
  savePlotPointContent: [
    input: {
      plotPointId: LongArcId;
      field: "summary";
      content: string;
    },
    completion: (succeeded: boolean) => void
  ];
  mutation: [
    batch: LongWorkspaceOperationBatch,
    completion: LongStructureMutationCompletion
  ];
  previewMutation: [
    batch: LongWorkspaceOperationBatch,
    completion: (impact?: LongWorkspaceImpactConfirmation) => void
  ];
}>();

const fusionView = computed(
  () =>
    props.selection?.key === "root:plot-fusion" ||
    Boolean(props.fusionEditorSelection)
);
const fusionEditorOpen = computed(() => Boolean(props.fusionEditorSelection));
const fusionTargets = computed<FusionTargetOption[]>(() => {
  const book = props.book;
  if (!book) return [];
  return [
    { kind: "long_outline", targetId: book.id, title: t("bookOutline") },
    ...book.navigation.volumes.map((volume) => ({
      kind: "long_volume" as const,
      targetId: volume.id,
      title: volume.title
    })),
    ...book.navigation.arcs.map((arc) => ({
      kind: "long_arc" as const,
      targetId: arc.id,
      title: arc.title
    })),
    ...book.navigation.chapterCards.map((card) => ({
      kind: "long_chapter_card" as const,
      targetId: card.id,
      title: card.title
    })),
    ...book.navigation.characters.map((character) => ({
      kind: "long_character" as const,
      targetId: character.id,
      title: character.name
    }))
  ];
});
const activeFusionTargets = computed(() => {
  const selection = props.selection;
  if (selection?.characterId)
    return [
      { kind: "long_character" as const, targetId: selection.characterId }
    ];
  if (selection?.plotPointId)
    return [{ kind: "long_arc" as const, targetId: selection.plotPointId }];
  if (selection?.chapterCardId)
    return [
      { kind: "long_chapter_card" as const, targetId: selection.chapterCardId }
    ];
  if (selection?.bookLineVolumeId)
    return [
      { kind: "long_volume" as const, targetId: selection.bookLineVolumeId }
    ];
  if (selection?.root === "plot_design" && props.book)
    return [
      { kind: "long_outline" as const, targetId: props.book.id },
      // Keep previously persisted outline links visible after canonicalization.
      { kind: "long_outline" as const, targetId: "outline" }
    ];
  return [];
});

const polishActions = useWebnovelPolishActions({
  book: () =>
    props.book
      ? { id: props.book.id, title: props.book.title, workspaceType: "long" }
      : null,
  controller: () => props.conversationController,
  busy: () =>
    props.sendPreflightPending ||
    props.editorLocked ||
    !props.sendContextReady ||
    Boolean(props.conversationController?.isBusy.value)
});
const conversationDraft = computed({
  get: () => props.conversationController?.draft.value ?? "",
  set: (value: string) => emit("update:draft", value)
});
function prepareFusionPrompt(value: string): void {
  props.conversationController?.overrideNextApprovalMode("request-approval");
  const current = conversationDraft.value;
  conversationDraft.value = current ? `${current}\n\n${value}` : value;
}
const activeStageLabel = computed(
  () => LONG_WORKSPACE_ROOT_LABELS[props.selection?.root ?? "worldbuilding"]
);
const canRewriteHistory = computed(
  () =>
    Boolean(
      props.conversationController?.canRewriteHistory.value &&
      !props.sendPreflightPending &&
      !props.editorLocked &&
      props.sendContextReady
    ) && props.proposalItems.every((item) => item.status === "accepted")
);
const {
  editorReferences,
  insertEditorReference,
  removeEditorReference,
  clearEditorReferences
} = usePendingEditorReferences(uiMessage);

watch(
  () =>
    [
      props.book?.id,
      props.selection?.key,
      props.conversationController?.sessionId.value
    ] as const,
  clearEditorReferences,
  { flush: "sync" }
);

function submitEditedMessage(
  request: ConversationMessageRewriteRequest
): Promise<boolean> {
  if (!canRewriteHistory.value) return Promise.resolve(false);
  return new Promise((resolve) => emit("send", request, resolve));
}

const { captureEditorPort, locateEditorReference } =
  useLongWorkspaceModuleEditorBridge({
    publish: (port) => emit("editorPortChange", port),
    warn: (message) => uiMessage.warning(message)
  });

function forwardSelectCharacter(
  characterId: LongCharacterId,
  done?: (accepted: boolean) => void
): void {
  emit("selectCharacter", characterId, done);
}

function forwardRenameCharacter(
  input: { characterId: LongCharacterId; name: string },
  completion: (succeeded: boolean) => void
): void {
  emit("renameCharacter", input, completion);
}

function forwardRenameStructureTitle(
  input: {
    kind: "worldbuilding" | "volume" | "plotPoint" | "chapterCard";
    id: string;
    title: string;
  },
  completion: (succeeded: boolean) => void
): void {
  emit("renameStructureTitle", input, completion);
}

function forwardDeleteStructure(
  input: {
    kind: "character" | "volume" | "plotPoint" | "chapterCard";
    id: string;
    title: string;
    expectedImpact: LongWorkspaceImpactConfirmation;
  },
  completion: (
    succeeded: boolean,
    changedImpact?: LongWorkspaceImpactConfirmation
  ) => void
): void {
  emit("deleteStructure", input, completion);
}

function forwardPreviewDeleteStructure(
  input: {
    kind: "character" | "volume" | "plotPoint" | "chapterCard";
    id: string;
    title: string;
  },
  completion: (impact?: LongWorkspaceImpactConfirmation) => void
): void {
  emit("previewDeleteStructure", input, completion);
}

function forwardSaveVolumeOutline(
  input: { volumeId: string; outline: string },
  completion: (succeeded: boolean) => void
): void {
  emit("saveVolumeOutline", input, completion);
}

function forwardSavePlotPointContent(
  input: {
    plotPointId: LongArcId;
    field: "summary";
    content: string;
  },
  completion: (succeeded: boolean) => void
): void {
  emit("savePlotPointContent", input, completion);
}

function forwardMutation(
  batch: LongWorkspaceOperationBatch,
  completion: LongStructureMutationCompletion
): void {
  emit("mutation", batch, completion);
}

function forwardPreviewMutation(
  batch: LongWorkspaceOperationBatch,
  completion: (impact?: LongWorkspaceImpactConfirmation) => void
): void {
  emit("previewMutation", batch, completion);
}
</script>

<template>
  <template v-if="book">
    <BookPlotFusionWorkspace
      v-if="fusionView"
      :book="{ projectType: 'long', projectId: book.id, title: book.title }"
      :tree-visit="treeVisit"
      :draft-scope="conversationController?.draftFusionScope"
      :session-id="conversationController?.sessionId.value"
      :targets="fusionTargets"
      :left-collapsed="leftCollapsed"
      :editor-open="fusionEditorOpen"
      :editor-available="Boolean(fusionEditorTarget)"
      :editor-target="fusionEditorTarget"
      @expand-left="emit('expandLeft')"
      @quick-prompt="prepareFusionPrompt"
      @open-target="emit('openPlotFusionTarget', book.id, $event)"
      @close-editor="emit('closeFusionEditor')"
      @open-editor="emit('openFusionEditor')"
      @workflow-prompt="emit('workflowPrompt', $event)"
      @migrated="emit('plotFusionMigrated', $event)"
    >
      <template #conversation="{ headerTarget, channelTarget }">
        <BookPlotFusionLongConversation
          :header-target="headerTarget"
          :channel-target="channelTarget"
          :controller="conversationController"
          :profile="agentProfile"
          :book="book"
          :index="workspaceIndex"
          :available-skills="availableSkillReferences"
          :available-materials="availableMaterialReferences"
          :proposals="proposalItems"
          :runtime-available="runtimeAvailable"
          :send-context-ready="sendContextReady"
          :send-preflight-pending="sendPreflightPending"
          :left-collapsed="leftCollapsed"
          :right-collapsed="rightCollapsed"
          :pane-layout="paneLayout"
          @update-draft="emit('update:draft', $event)"
          @composer-ready="emit('composerReady')"
          @new-conversation="emit('newConversation', $event)"
          @open-drafting="emit('openDrafting')"
          @open-role-conversation="emit('openRoleConversation', $event)"
          @workflow-prompt="emit('workflowPrompt', $event)"
          @select-conversation="emit('selectConversation', $event)"
          @send="emit('send', $event)"
          @request-approval-changes="emit('requestApprovalChanges', $event)"
          @stop="emit('stop')"
          @suggestion="emit('suggestion', $event)"
          @toggle-left="emit('toggleLeft')"
          @toggle-right="emit('toggleRight')"
          @select-model="emit('selectModel', $event)"
          @select-thinking="emit('selectThinking', $event)"
          @select-temperature="emit('selectTemperature', $event)"
          @select-approval="emit('selectApproval', $event)"
          @open-webnovel-onboarding="emit('openWebnovelOnboarding')"
          @review-edit="emit('reviewEdit', $event)"
          @locate-edit-proposal="emit('locateEditProposal', $event)"
          @approve-long-proposal="emit('approveLongProposal', $event)"
          @discard-edit-proposal="emit('discardEditProposal', $event)"
          @reject-long-proposal="emit('rejectLongProposal', $event)"
          @retry-long-proposal-preview="
            emit('retryLongProposalPreview', $event)
          "
          @locate-long-proposal="emit('locateLongProposal', $event)"
          @clear-editor-references="clearEditorReferences"
          @remove-editor-reference="removeEditorReference"
          @locate-editor-reference="locateEditorReference"
        />
      </template>
      <template #editor>
        <LongWorkspaceEditor
          v-if="fusionEditorSelection && workspaceIndex"
          :ref="captureEditorPort"
          :book-id="book.id"
          :selection="fusionEditorSelection"
          :workspace-index="workspaceIndex"
          :locked="editorLocked"
          :locked-reason="editorLockedReason"
          :right-pane="false"
          :right-pane-collapsed="false"
          :default-view-mode="defaultTextViewMode"
          :auto-save-enabled="autoSaveEnabled"
          :polish-busy="
            polishActions.pending.value ||
            sendPreflightPending ||
            Boolean(conversationController?.isBusy.value)
          "
          @polish="polishActions.dispatch"
          @insert-selection="insertEditorReference"
          @saved="(result, content) => emit('saved', result, content)"
          @context-change="emit('contextChange', $event)"
          @collapse="emit('closeFusionEditor')"
          @toggle-right="emit('closeFusionEditor')"
          @select-character="forwardSelectCharacter"
          @select-plot-point="emit('selectPlotPoint', $event)"
          @select-entry-search-result="emit('selectEntrySearchResult', $event)"
          @rename-character="forwardRenameCharacter"
          @rename-structure-title="forwardRenameStructureTitle"
          @create-character="emit('createCharacter')"
          @create-worldbuilding-item="emit('createWorldbuildingItem')"
          @create-plot-point="emit('createPlotPoint')"
          @create-volume="emit('createVolume')"
          @preview-delete-structure="forwardPreviewDeleteStructure"
          @delete-structure="forwardDeleteStructure"
          @save-volume-outline="forwardSaveVolumeOutline"
          @save-plot-point-content="forwardSavePlotPointContent"
          @preview-mutation="forwardPreviewMutation"
          @mutation="forwardMutation"
        />
      </template>
    </BookPlotFusionWorkspace>
    <template v-else>
      <div
        v-show="paneLayout === 'agent-editor' || !rightCollapsed"
        class="long-agent-column"
        :aria-label="t('novelWorkspace')"
      >
        <button
          v-if="leftCollapsed && !(conversationController && agentProfile)"
          class="icon-button long-workspace-expand-sidebar"
          type="button"
          :aria-label="t('expandSidebar')"
          @click="emit('expandLeft')"
        >
          <AppIcon name="panel-left" :size="18" />
        </button>
        <AgentConversation
          v-if="conversationController && agentProfile"
          class="long-agent-conversation"
          @composer-ready="emit('composerReady')"
          v-model:draft="conversationDraft"
          :messages="conversationController.messages.value"
          :conversation-history="conversationController.history.value"
          :current-session-id="conversationController.sessionId.value"
          :conversation-role="
            conversationController.conversationRole?.value ?? 'auto'
          "
          :drafting-available="
            Boolean(workspaceIndex?.plot.chapterCards.length)
          "
          :responding="conversationController.isBusy.value"
          :can-send="
            !sendPreflightPending &&
            sendContextReady &&
            conversationController.canSend.value
          "
          :can-send-attachments="
            !sendPreflightPending &&
            sendContextReady &&
            conversationController.canSendAttachments.value
          "
          :can-rewrite-history="canRewriteHistory"
          :submit-edited-message="submitEditedMessage"
          :can-stop="conversationController.canStop.value"
          :follow-ups="conversationController.followUps"
          :draft-scope="conversationController.draftFusionScope"
          :runtime-available="runtimeAvailable"
          :models="conversationController.configuredModels.value"
          :selected-model-id="conversationController.selectedModelId.value"
          :thinking-level="conversationController.thinkingLevel.value"
          :web-search-enabled="conversationController.webSearchEnabled.value"
          :temperature="conversationController.temperature.value"
          :approval-mode="conversationController.approvalMode.value"
          allow-live-edit-review
          :context-title="selection?.title ?? book.title"
          :book-title="book.title"
          :agent-book-genre="book.genre"
          :stage-label="activeStageLabel"
          :agent-label="builtinAgentLabel('long', agentProfile.label)"
          :agent-id="agentProfile.id"
          agent-workspace-type="long"
          :agent-book-id="book.id"
          :library-domain="undefined"
          :library-skills="undefined"
          :available-skills="availableSkillReferences"
          :available-materials="availableMaterialReferences"
          :editor-references="editorReferences"
          :long-proposal-items="proposalItems"
          :long-workspace-index="workspaceIndex"
          :user-input-request="conversationController.pendingUserInput.value"
          :user-input-submitting="
            conversationController.submittingUserInput.value
          "
          :write-approval-items="
            conversationController.writeApprovalItems.value
          "
          :write-approval-submit-failed="
            conversationController.writeApprovalSubmitFailed.value
          "
          :left-collapsed="leftCollapsed"
          :right-collapsed="rightCollapsed"
          :right-pane="paneLayout === 'editor-agent'"
          @new-conversation="emit('newConversation', $event)"
          @open-drafting="emit('openDrafting')"
          @open-role-conversation="emit('openRoleConversation', $event)"
          @workflow-prompt="emit('workflowPrompt', $event)"
          @select-conversation="emit('selectConversation', $event)"
          @send="emit('send', $event)"
          @request-approval-changes="emit('requestApprovalChanges', $event)"
          @stop="emit('stop')"
          @suggestion="emit('suggestion', $event)"
          @toggle-left="emit('toggleLeft')"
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
          @approve-long-proposal="emit('approveLongProposal', $event)"
          @discard-edit-proposal="emit('discardEditProposal', $event)"
          @reject-long-proposal="emit('rejectLongProposal', $event)"
          @retry-long-proposal-preview="
            emit('retryLongProposalPreview', $event)
          "
          @locate-long-proposal="emit('locateLongProposal', $event)"
          @clear-editor-references="clearEditorReferences"
          @remove-editor-reference="removeEditorReference"
          @locate-editor-reference="locateEditorReference"
          @submit-user-input="conversationController.submitUserInput($event)"
          @retry-write-approval="conversationController.retryWriteApproval()"
        />
        <LongWorkspacePanePlaceholder v-else kind="agent" />
        <section
          v-if="refreshStatus?.error"
          class="long-workspace-refresh-status is-error"
          aria-live="polite"
        >
          <span>{{ t("theLatestWorkspaceIndexHasNotSyncedSendingTo") }}</span>
          <button type="button" @click="emit('retryWorkspaceRefresh')">
            {{ t("syncAgain") }}
          </button>
        </section>
      </div>
      <div
        v-if="workspaceIndex"
        v-show="paneLayout === 'editor-agent' || !rightCollapsed"
        class="long-workspace-editor-host"
      >
        <LongWorkspaceEditor
          :ref="captureEditorPort"
          :book-id="book.id"
          :selection="selection"
          :workspace-index="workspaceIndex"
          :locked="editorLocked"
          :locked-reason="editorLockedReason"
          :right-pane="paneLayout === 'agent-editor'"
          :right-pane-collapsed="rightCollapsed"
          :default-view-mode="defaultTextViewMode"
          :auto-save-enabled="autoSaveEnabled"
          :polish-busy="
            polishActions.pending.value ||
            sendPreflightPending ||
            Boolean(conversationController?.isBusy.value)
          "
          @polish="polishActions.dispatch"
          @insert-selection="insertEditorReference"
          @saved="(result, content) => emit('saved', result, content)"
          @context-change="emit('contextChange', $event)"
          @collapse="emit('collapseRight')"
          @toggle-right="emit('toggleRight')"
          @select-character="forwardSelectCharacter"
          @select-plot-point="emit('selectPlotPoint', $event)"
          @select-entry-search-result="emit('selectEntrySearchResult', $event)"
          @rename-character="forwardRenameCharacter"
          @rename-structure-title="forwardRenameStructureTitle"
          @create-character="emit('createCharacter')"
          @create-worldbuilding-item="emit('createWorldbuildingItem')"
          @create-plot-point="emit('createPlotPoint')"
          @create-volume="emit('createVolume')"
          @preview-delete-structure="forwardPreviewDeleteStructure"
          @delete-structure="forwardDeleteStructure"
          @save-volume-outline="forwardSaveVolumeOutline"
          @save-plot-point-content="forwardSavePlotPointContent"
          @preview-mutation="forwardPreviewMutation"
          @mutation="forwardMutation"
        >
          <template #fusion-status>
            <PlotFusionActivePill
              v-if="activeFusionTargets.length"
              :book="{
                projectType: 'long',
                projectId: book.id,
                title: book.title
              }"
              :targets="activeFusionTargets"
              @open="emit('openPlotFusion', book.id)"
              @preview="emit('openPlotFusion', book.id)"
            />
          </template>
        </LongWorkspaceEditor>
      </div>
      <LongWorkspacePanePlaceholder
        v-else-if="paneLayout === 'editor-agent' || !rightCollapsed"
        kind="editor"
        :right-pane="paneLayout === 'agent-editor'"
        :loading="loading"
      />
      <WorkspacePaneResizer />
    </template>
  </template>
  <LongWorkspaceLoading
    v-else
    :left-collapsed="leftCollapsed"
    :right-collapsed="rightCollapsed"
    :pane-layout="paneLayout"
    :pending="loading"
    @expand-left="emit('expandLeft')"
  />
</template>

<style scoped>
.long-workspace-editor-host {
  display: contents;
}
</style>
