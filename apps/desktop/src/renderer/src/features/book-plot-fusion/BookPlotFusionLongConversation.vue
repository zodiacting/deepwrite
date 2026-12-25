<script setup lang="ts">
import type {
  LongAgentProfile,
  LongBookSummary,
  LongWorkspaceIndexSnapshot,
  ThinkingLevel,
  UserPromptAttachment,
  WorkspacePaneLayout
} from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "../../composables/useAgentConversation";
import type { LongWorkspaceProposalItem } from "../../composables/useLongWorkspaceProposals";
import type {
  ComposerReferenceOption,
  AgentApprovalMode,
  ConversationMessageRewriteRequest
} from "../../types/conversation";
import AgentConversation from "../../components/AgentConversation.vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { createScopedTranslator } from "../../i18n";
import { computed } from "vue";

const t = createScopedTranslator("components.bookPlotFusion");
const roleT = createScopedTranslator("components.agentConversation");

defineProps<{
  headerTarget?: HTMLElement | undefined;
  channelTarget?: HTMLElement | undefined;
  controller: AgentConversationController | null;
  profile: LongAgentProfile | null;
  book: LongBookSummary;
  index: LongWorkspaceIndexSnapshot | null;
  availableSkills: ComposerReferenceOption[];
  availableMaterials: ComposerReferenceOption[];
  proposals: LongWorkspaceProposalItem[];
  runtimeAvailable: boolean;
  sendContextReady: boolean;
  sendPreflightPending: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  paneLayout: WorkspacePaneLayout;
}>();
const emit = defineEmits<{
  updateDraft: [value: string];
  composerReady: [];
  newConversation: [
    role?: import("@maomaoxiezuo/contracts/renderer").LongConversationRole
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
  send: [request: UserPromptAttachment[] | ConversationMessageRewriteRequest];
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
  approveLongProposal: [eventId: string];
  discardEditProposal: [payload: { runId: string; proposalId: string }];
  rejectLongProposal: [eventId: string];
  retryLongProposalPreview: [eventId: string];
  locateLongProposal: [eventId: string];
  clearEditorReferences: [];
  removeEditorReference: [referenceId: string];
  locateEditorReference: [
    reference: import("../../types/conversation").EditorTextReference
  ];
}>();
const roleOptions = computed(() =>
  (["planning", "drafting", "review"] as const).map((role) => ({
    label: roleT(role),
    value: role
  }))
);
function switchRole(value: string) {
  if (value === "planning" || value === "drafting" || value === "review")
    emit("workflowPrompt", { prompt: "", role: value, sendImmediately: false });
}
</script>

<template>
  <Teleport v-if="channelTarget" :to="channelTarget">
    <div class="fusion-channel-picker">
      <span>{{ t("channelLabel") }}</span>
      <PopupSelect
        variant="compact"
        size="small"
        model-value=""
        :placeholder="roleT(controller?.conversationRole?.value ?? 'auto')"
        :accessible-label="t('channelLabel')"
        :options="roleOptions"
        :disabled="!controller || controller.isBusy.value"
        @update:model-value="switchRole(String($event))"
      />
    </div>
  </Teleport>
  <AgentConversation
    v-if="controller && profile"
    :header-target="headerTarget"
    guide-draft-only
    class="fusion-long-conversation"
    @composer-ready="emit('composerReady')"
    :messages="controller.messages.value"
    :conversation-history="controller.history.value"
    :current-session-id="controller.sessionId.value"
    :conversation-role="controller.conversationRole?.value ?? 'auto'"
    :draft="controller.draft.value"
    :drafting-available="Boolean(index?.plot.chapterCards.length)"
    :responding="controller.isBusy.value"
    :can-send="
      !sendPreflightPending && sendContextReady && controller.canSend.value
    "
    :can-send-attachments="
      !sendPreflightPending &&
      sendContextReady &&
      controller.canSendAttachments.value
    "
    :can-rewrite-history="false"
    :can-stop="controller.canStop.value"
    :follow-ups="controller.followUps"
    :draft-scope="controller.draftFusionScope"
    :runtime-available="runtimeAvailable"
    :models="controller.configuredModels.value"
    :selected-model-id="controller.selectedModelId.value"
    :thinking-level="controller.thinkingLevel.value"
    :web-search-enabled="controller.webSearchEnabled.value"
    :temperature="controller.temperature.value"
    :approval-mode="controller.approvalMode.value"
    :context-title="book.title"
    :book-title="book.title"
    :agent-book-genre="book.genre"
    :stage-label="profile.label"
    :agent-label="profile.label"
    :agent-id="profile.id"
    agent-workspace-type="long"
    :agent-book-id="book.id"
    :library-domain="undefined"
    :library-skills="undefined"
    :available-skills="availableSkills"
    :available-materials="availableMaterials"
    :editor-references="[]"
    :long-proposal-items="proposals"
    :long-workspace-index="index"
    :user-input-request="controller.pendingUserInput.value"
    :user-input-submitting="controller.submittingUserInput.value"
    :write-approval-items="controller.writeApprovalItems.value"
    :write-approval-submit-failed="controller.writeApprovalSubmitFailed.value"
    :left-collapsed="leftCollapsed"
    :right-collapsed="false"
    :right-pane="false"
    @update:draft="emit('updateDraft', $event)"
    @new-conversation="emit('newConversation', $event)"
    @open-drafting="emit('openDrafting')"
    @open-role-conversation="emit('openRoleConversation', $event)"
    @workflow-prompt="emit('workflowPrompt', $event)"
    @select-conversation="emit('selectConversation', $event)"
    @send="emit('send', $event)"
    @stop="emit('stop')"
    @suggestion="emit('suggestion', $event)"
    @toggle-left="emit('toggleLeft')"
    @toggle-right="emit('toggleRight')"
    @select-model="emit('selectModel', $event)"
    @select-thinking="emit('selectThinking', $event)"
    @toggle-web-search="controller.selectWebSearchEnabled($event)"
    @select-temperature="emit('selectTemperature', $event)"
    @select-approval="emit('selectApproval', $event)"
    @open-webnovel-onboarding="emit('openWebnovelOnboarding')"
    @review-edit="emit('reviewEdit', $event)"
    @locate-edit-proposal="emit('locateEditProposal', $event)"
    @approve-long-proposal="emit('approveLongProposal', $event)"
    @discard-edit-proposal="emit('discardEditProposal', $event)"
    @reject-long-proposal="emit('rejectLongProposal', $event)"
    @retry-long-proposal-preview="emit('retryLongProposalPreview', $event)"
    @locate-long-proposal="emit('locateLongProposal', $event)"
    @clear-editor-references="emit('clearEditorReferences')"
    @remove-editor-reference="emit('removeEditorReference', $event)"
    @locate-editor-reference="emit('locateEditorReference', $event)"
    @submit-user-input="controller.submitUserInput($event)"
    @retry-write-approval="controller.retryWriteApproval()"
  />
  <div v-else class="fusion-inspector-placeholder">
    {{ t("conversationUnavailable") }}
  </div>
</template>
