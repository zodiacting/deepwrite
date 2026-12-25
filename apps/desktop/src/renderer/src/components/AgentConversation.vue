<script setup lang="ts">
import { proposalDraftKey, setProposalDraft } from "../utils/agentProposalEdit";
import { createScopedTranslator } from "../i18n";
import {
  computed,
  defineAsyncComponent,
  inject,
  provide,
  nextTick,
  ref,
  useSlots,
  watch
} from "vue";
import {
  type AgentUserInputAnswer,
  type AgentUserInputRequestedPayload,
  type LibraryAgentDomain,
  type LibraryAgentSkill,
  type LongAgentId,
  type LongWorkspaceIndexSnapshot,
  type ModelConfig,
  type WorkspaceAgentId,
  type ThinkingLevel,
  type UserPromptAttachment
} from "@maomaoxiezuo/contracts";
import { resolveAgentWelcome } from "../data/agentWelcome";
import { useConversationTextReferences } from "../composables/useConversationTextReferences";
import type { LongWorkspaceProposalItem } from "../composables/useLongWorkspaceProposals";
import type { FollowUpQueueController } from "../composables/agent-conversation/follow-up-queue";
import type {
  WriteApprovalItem,
  WriteApprovalRevisionRequest
} from "../composables/agent-conversation/write-approval";
import type {
  AgentApprovalMode,
  ChatMessage,
  ComposerReferenceOption,
  ConversationHistoryItem,
  ConversationMessageRewriteRequest,
  EditorTextReference
} from "../types/conversation";
import { uiMessage } from "../ui-feedback";
import { useConversationScrollFollow } from "../composables/useConversationScrollFollow";
import { useConversationModelOptions } from "../composables/useConversationModelOptions";
import { useConversationTurnNavigator } from "../composables/useConversationTurnNavigator";
import AppIcon from "./AppIcon.vue";
import LongConversationControls from "./LongConversationControls.vue";
import LongConversationRoleBadge from "./LongConversationRoleBadge.vue";
import LongConversationTabs from "./LongConversationTabs.vue";
import ConversationHistoryMenu from "./ConversationHistoryMenu.vue";
import AgentActivityFloatPanel from "./AgentActivityFloatPanel.vue";
import AgentUserInputCard from "./AgentUserInputCard.vue";
import AgentWriteApprovalCard from "./AgentWriteApprovalCard.vue";
import SubagentDrawPickerCard from "./SubagentDrawPickerCard.vue";
import ContinuityStateDraftBar from "./ContinuityStateDraftBar.vue";
import ConversationComposer from "./ConversationComposer.vue";
import { WebnovelOnboardingBanner } from "./lazyAppComponents";
import ConversationMessageList from "./ConversationMessageList.vue";
import ConversationTurnNavigator from "./ConversationTurnNavigator.vue";
import { CONTINUITY_DRAFT_CONTEXT_KEY } from "../composables/useContinuityStateDrafts";
import { AGENT_ACTIVITY_CONTEXT_KEY } from "../composables/agentActivityContext";
import { WORKSPACE_WEB_SEARCH_DISABLED_REASON } from "../composables/agent-conversation/web-search";
import { webnovelStarterGuide } from "../utils/webnovelStarterSteps";
import { getActiveLocale } from "../i18n";

const t = createScopedTranslator("components.agentConversation");

const props = withDefaults(
  defineProps<{
    headerTarget?: HTMLElement | undefined;
    guideDraftOnly?: boolean;
    messages: ChatMessage[];
    conversationHistory: ConversationHistoryItem[];
    currentSessionId: string;
    draft: string;
    responding: boolean;
    canSend: boolean;
    canSendAttachments: boolean;
    canRewriteHistory?: boolean;
    submitEditedMessage?:
      | ((request: ConversationMessageRewriteRequest) => Promise<boolean>)
      | undefined;
    canStop: boolean;
    followUps?: FollowUpQueueController | undefined;
    runtimeAvailable: boolean;
    deferHistoryRendering?: boolean;
    models: ModelConfig[];
    selectedModelId: string;
    thinkingLevel: ThinkingLevel;
    webSearchEnabled: boolean;
    temperature: number;
    approvalMode: AgentApprovalMode;
    contextTitle: string;
    bookTitle: string;
    stageLabel: string;
    agentLabel: string;
    agentId: WorkspaceAgentId | LongAgentId | undefined;
    agentWorkspaceType?: "short" | "script" | "long";
    draftScope?: import("vue").Ref<
      import("@maomaoxiezuo/contracts").FusionDraftScope | undefined
    >;
    conversationRole?: import("@maomaoxiezuo/contracts").LongConversationRole;
    draftingAvailable?: boolean;
    agentBookId?: string | undefined;
    agentBookGenre?: string | undefined;
    allowLiveEditReview?: boolean;
    libraryDomain: LibraryAgentDomain | undefined;
    librarySkills: readonly Pick<LibraryAgentSkill, "name">[] | undefined;
    welcomeShortcuts?: readonly [string, string, string] | undefined;
    availableSkills: ComposerReferenceOption[];
    availableMaterials: ComposerReferenceOption[];
    editorReferences: EditorTextReference[];
    longProposalItems?: LongWorkspaceProposalItem[];
    longWorkspaceIndex?: LongWorkspaceIndexSnapshot | null;
    leftCollapsed: boolean;
    rightCollapsed: boolean;
    rightPane?: boolean;
    userInputRequest?: AgentUserInputRequestedPayload | null;
    userInputSubmitting?: boolean;
    /** Proposals a paused user-review run waits for. */
    writeApprovalItems?: WriteApprovalItem[] | null;
    writeApprovalSubmitFailed?: boolean;
  }>(),
  {
    allowLiveEditReview: false,
    deferHistoryRendering: true,
    canRewriteHistory: false,
    longProposalItems: () => [],
    longWorkspaceIndex: null,
    rightPane: false,
    userInputRequest: null,
    userInputSubmitting: false,
    writeApprovalItems: null,
    writeApprovalSubmitFailed: false
  }
);

const continuity = inject(CONTINUITY_DRAFT_CONTEXT_KEY, null);
const conversationDrafts = computed(() => {
  const drafts = continuity?.visible.value;
  const first = drafts?.[0];
  return first &&
    !props.libraryDomain &&
    first.workspaceId === props.agentBookId &&
    first.workspaceType === props.agentWorkspaceType
    ? drafts
    : [];
});

const agentActivity = inject(AGENT_ACTIVITY_CONTEXT_KEY, null);
const conversationTitle = computed(() => {
  if (props.libraryDomain || !props.agentWorkspaceType) return props.agentLabel;
  const workspaceLabels = {
    short: t("shortStory"),
    script: t("screenplay"),
    long: t("novel")
  };
  return `${workspaceLabels[props.agentWorkspaceType]} · ${props.bookTitle}`;
});
const agentActivityItems = computed(() => agentActivity?.items.value ?? []);
const agentActivityCollapsed = computed(
  () => agentActivity?.collapsed.value ?? false
);
const agentActivityToggle = ref<HTMLButtonElement>();

function selectAgentActivity(conversationKey: string): void {
  void agentActivity?.selectActivity(conversationKey);
}

function collapseAgentActivity(): void {
  if (agentActivity && !agentActivity.collapsed.value)
    agentActivity.toggleCollapsed();
}

const emit = defineEmits<{
  "update:draft": [value: string];
  composerReady: [];
  clearEditorReferences: [];
  removeEditorReference: [referenceId: string];
  locateEditorReference: [reference: EditorTextReference];
  newConversation: [
    role?: import("@maomaoxiezuo/contracts").LongConversationRole
  ];
  openDrafting: [];
  openRoleConversation: [role: "planning" | "drafting"];
  selectConversation: [sessionId: string];
  send: [attachments: UserPromptAttachment[]];
  workflowPrompt: [
    payload: {
      prompt: string;
      role: "planning" | "drafting" | "review";
      sendImmediately: boolean;
    }
  ];
  stop: [];
  suggestion: [value: string];
  toggleLeft: [];
  toggleRight: [];
  selectModel: [modelId: string];
  selectThinking: [level: ThinkingLevel];
  toggleWebSearch: [enabled: boolean];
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
  approveLongProposal: [eventId: string];
  rejectLongProposal: [eventId: string];
  retryLongProposalPreview: [eventId: string];
  locateLongProposal: [eventId: string];
  submitUserInput: [answers: AgentUserInputAnswer[]];
  retryWriteApproval: [];
  requestApprovalChanges: [payload: WriteApprovalRevisionRequest];
}>();

provide(proposalDraftKey, (proposal, text) =>
  setProposalDraft(props.messages, proposal, text)
);

// A paused run only resumes after its proposals are reviewed, so they stay
// reviewable although the reply is still streaming.
const waitingForWriteApproval = computed(
  () => props.userInputRequest?.source === "write_approval"
);

function handleComposerSend(attachments: UserPromptAttachment[]): void {
  if (!waitingForWriteApproval.value) {
    emit("send", attachments);
    return;
  }
  if (attachments.length) return;
  const request = props.userInputRequest;
  if (request?.source !== "write_approval") return;
  emit("requestApprovalChanges", {
    sessionId: request.sessionId,
    runId: request.runId,
    requestId: request.requestId,
    feedback: props.draft
  });
}

const {
  scroller,
  followsConversationTail,
  lockConversationTailForCurrentResponse,
  handleConversationWheel,
  handleConversationScroll
} = useConversationScrollFollow({
  messages: () => props.messages,
  responding: () => props.responding,
  currentSessionId: () => props.currentSessionId,
  longProposalItems: () => props.longProposalItems,
  pendingMessageIds: () =>
    props.followUps?.sentItems.value.map((item) => item.id) ?? [],
  onScroll: () => scheduleActiveConversationTurnUpdate()
});
const messageList = ref<HTMLElement>();

function setConversationScroller(element: unknown): void {
  scroller.value = element instanceof HTMLElement ? element : undefined;
}

function setConversationMessageList(element: unknown): void {
  messageList.value = element instanceof HTMLElement ? element : undefined;
}
const {
  composerReferences,
  insertConversationReference,
  clearComposerReferences,
  removeComposerReference,
  locateComposerReference
} = useConversationTextReferences({
  sessionId: () => props.currentSessionId,
  externalReferences: () => props.editorReferences,
  messageList,
  clearExternalReferences: () => emit("clearEditorReferences"),
  removeExternalReference: (referenceId) =>
    emit("removeEditorReference", referenceId),
  locateExternalReference: (reference) =>
    emit("locateEditorReference", reference),
  notifications: uiMessage
});
const {
  activeTurnId: activeConversationTurnId,
  scheduleActiveTurnUpdate: scheduleActiveConversationTurnUpdate,
  scrollToTurn: scrollToConversationTurn,
  turns: conversationTurns
} = useConversationTurnNavigator({
  messages: () => props.messages,
  currentSessionId: () => props.currentSessionId,
  scroller,
  messageList,
  followsTail: () => followsConversationTail.value,
  beforeNavigate: () => {
    lockConversationTailForCurrentResponse();
    followsConversationTail.value = false;
  }
});

const composer = ref<{ focusInput: () => void }>();
const pane = ref<HTMLElement>();
async function focusWorkflowTarget(
  kind: "review" | "question" | "model" | "composer" = "composer"
): Promise<void> {
  if (kind === "review") {
    const group = pane.value?.querySelector<HTMLButtonElement>(
      '.file-change-summary[data-review-pending="true"] .file-change-summary-header[aria-expanded="false"]'
    );
    if (group) {
      group.click();
      await nextTick();
    }
  }
  if (kind !== "composer") {
    const selector =
      kind === "model"
        ? ".conversation-model-config-trigger"
        : kind === "question"
          ? ".agent-user-input-option, .agent-user-input-submit"
          : '.file-change-row[data-review-status="action"] .file-change-row-toggle, .edit-proposal-card.is-pending .edit-review-button, .edit-proposal-card.is-conflict .edit-review-button, .edit-proposal-card.is-error .edit-review-button';
    const target = pane.value?.querySelector<HTMLElement>(selector);
    if (target) {
      target.scrollIntoView({ block: "center" });
      target.focus();
      if (
        kind === "model" ||
        target.matches('.file-change-row-toggle[aria-expanded="false"]')
      )
        target.click();
      return;
    }
  }
  composer.value?.focusInput();
}
defineExpose({ focusWorkflowTarget });
const welcomeContent = computed(() =>
  resolveAgentWelcome(
    props.agentId,
    props.libraryDomain,
    props.librarySkills,
    props.welcomeShortcuts,
    props.agentWorkspaceType
  )
);
const LongPlanningActions = defineAsyncComponent(
  () => import("./LongPlanningActions.vue")
);
const slots = useSlots();
const showRoleTabs = computed(
  () =>
    !props.libraryDomain &&
    (props.agentWorkspaceType === "long" ||
      Boolean(
        props.agentBookId &&
        (props.agentWorkspaceType === "short" ||
          props.agentWorkspaceType === "script")
      ))
);
const showLongGuide = computed(
  () =>
    props.agentWorkspaceType === "long" &&
    !props.userInputRequest &&
    !slots.workflow
);
const planningText = createScopedTranslator("components.longWorkspaceModule");
const pendingFusionDraft = computed(
  () =>
    showLongGuide.value &&
    props.conversationRole === "planning" &&
    !props.messages.length &&
    /^(?:【长篇向导 · 融梗试推】|\[Novel guide · Idea fusion\])(?:\s|$)/u.test(
      props.draft.trimStart()
    )
);
const webnovelGuide = computed(() =>
  props.agentWorkspaceType === "short"
    ? webnovelStarterGuide(props.agentWorkspaceType)
    : null
);
const webnovelGuideGenre = computed(
  () =>
    props.agentBookGenre ??
    (getActiveLocale() === "en-US" ? "unspecified genre" : "未指定题材")
);

const lastStarterStep = ref<string | null>(null);
const nextSuggestedStep = computed(() => {
  const n = Number(lastStarterStep.value ?? "00");
  return n < 5 ? String(n + 1).padStart(2, "0") : null;
});
watch(
  () => `${props.agentBookId ?? ""}:${props.currentSessionId ?? ""}`,
  () => {
    lastStarterStep.value = null;
  }
);

const starterStepLoading = ref(false);
const canRunGuide = computed(
  () =>
    !props.guideDraftOnly &&
    (props.canSend || props.canSendAttachments) &&
    props.runtimeAvailable
);
async function dispatchGuidePrompt(
  prompt: string,
  role: "planning" | "drafting" | "review" = "planning"
): Promise<boolean> {
  if (showRoleTabs.value) {
    const sendImmediately =
      props.agentWorkspaceType === "long" && canRunGuide.value;
    emit("workflowPrompt", { prompt, role, sendImmediately });
    return sendImmediately;
  }
  emit("update:draft", prompt);
  await nextTick();
  if (props.canSend && props.runtimeAvailable && !props.responding) {
    emit("send", []);
    return true;
  }
  composer.value?.focusInput();
  return false;
}
async function runPlanningPrompt(payload: {
  value: string;
  role: "planning" | "drafting" | "review";
}): Promise<void> {
  if (starterStepLoading.value || props.responding) return;
  starterStepLoading.value = true;
  try {
    await dispatchGuidePrompt(payload.value, payload.role);
  } finally {
    starterStepLoading.value = false;
  }
}
async function runStarterStep(step: { number: string }): Promise<void> {
  const requested = Number(step.number);
  if (
    starterStepLoading.value ||
    props.responding ||
    !Number.isInteger(requested) ||
    requested < 1 ||
    requested > 5
  )
    return;
  starterStepLoading.value = true;
  try {
    const { webnovelStarterGuide: loadPrompts } =
      await import("../utils/webnovelStarterPrompts");
    const prompt = loadPrompts(
      props.bookTitle,
      webnovelGuideGenre.value,
      props.agentWorkspaceType === "short" ? "short" : "long"
    ).steps[Number(step.number) - 1]?.prompt;
    if (!prompt) return;
    const sent = await dispatchGuidePrompt(
      prompt,
      step.number === "05" ? "drafting" : "planning"
    );
    if (sent) lastStarterStep.value = String(requested).padStart(2, "0");
  } finally {
    starterStepLoading.value = false;
  }
}

function applySuggestion(value: string): void {
  emit("suggestion", value);
  composer.value?.focusInput();
}

const {
  selectedModel,
  webSearchAvailable,
  availableThinkingOptions,
  modelOptions,
  showsTemperature,
  temperatureSelectOptions,
  approvalOptions,
  approvalModeIcon
} = useConversationModelOptions(props);
</script>

<template>
  <main
    ref="pane"
    class="conversation-pane"
    :class="{
      'has-workflow': Boolean($slots.workflow),
      'has-external-header': Boolean(headerTarget)
    }"
    :aria-label="t('agentConversation')"
  >
    <Teleport :to="headerTarget" :disabled="!headerTarget">
      <header
        class="conversation-header"
        :class="{ 'has-role-tabs': showRoleTabs }"
      >
        <div class="conversation-heading-start">
          <button
            v-if="leftCollapsed && !headerTarget"
            class="icon-button"
            type="button"
            :aria-label="t('expandSidebar')"
            @click="emit('toggleLeft')"
          >
            <AppIcon name="panel-left" :size="18" />
          </button>
          <button
            v-if="agentActivity"
            ref="agentActivityToggle"
            class="icon-button agent-activity-toggle"
            :class="{ 'is-collapsed': agentActivityCollapsed }"
            type="button"
            :aria-label="
              agentActivityCollapsed
                ? t('expandAgentActivityList')
                : t('collapseAgentActivityList')
            "
            :aria-expanded="!agentActivityCollapsed"
            aria-controls="agent-activity-panel"
            @click="agentActivity.toggleCollapsed()"
          >
            <AppIcon
              class="agent-activity-toggle-icon"
              name="panel-top"
              :size="18"
            />
            <span
              v-if="agentActivityCollapsed && agentActivityItems.length"
              class="agent-activity-toggle-badge"
              aria-hidden="true"
            >
              {{ Math.min(agentActivityItems.length, 9)
              }}{{ agentActivityItems.length > 9 ? "+" : "" }}
            </span>
          </button>
          <div
            v-if="
              !headerTarget ||
              conversationRole === 'review' ||
              conversationRole === 'auto'
            "
          >
            <strong
              v-if="!headerTarget"
              class="conversation-title"
              :title="conversationTitle"
              >{{ conversationTitle }}</strong
            >
            <LongConversationRoleBadge
              v-if="
                agentWorkspaceType === 'long' ||
                (showRoleTabs && conversationRole === 'review')
              "
              :role="conversationRole ?? 'auto'"
            />
            <span
              v-if="libraryDomain || !agentWorkspaceType"
              class="context-caption"
              >{{ contextTitle }}</span
            >
          </div>
        </div>
        <div class="conversation-header-actions">
          <LongConversationTabs
            v-if="showRoleTabs"
            compact
            :role="conversationRole ?? 'auto'"
            :screenplay="agentWorkspaceType === 'script'"
            :disabled="responding"
            @select="emit('openRoleConversation', $event)"
          />
          <ConversationHistoryMenu
            :conversation-history="conversationHistory"
            :current-session-id="currentSessionId"
            :responding="responding"
            :book-scoped="Boolean(agentWorkspaceType)"
            :long-scoped="showRoleTabs"
            @select-conversation="emit('selectConversation', $event)"
          />
          <LongConversationControls
            v-if="agentWorkspaceType === 'long'"
            @create="emit('newConversation', $event)"
          />
          <button
            v-else
            class="header-text-button"
            type="button"
            :aria-label="t('newConversation')"
            :title="t('newConversation')"
            @click="emit('newConversation')"
          >
            <AppIcon name="plus" :size="16" />
            <span>{{ t("newConversation") }}</span>
          </button>
          <button
            v-if="rightCollapsed && !rightPane"
            class="icon-button"
            type="button"
            :aria-label="t('expandTextPane')"
            :title="t('expandTextPane')"
            :aria-expanded="!rightCollapsed"
            @click="emit('toggleRight')"
          >
            <AppIcon name="panel-right" :size="18" />
          </button>
          <button
            v-if="rightPane"
            class="icon-button"
            type="button"
            :aria-label="
              rightCollapsed ? t('expandAgentPane') : t('collapseAgentPane')
            "
            :title="
              rightCollapsed ? t('expandAgentPane') : t('collapseAgentPane')
            "
            :aria-expanded="!rightCollapsed"
            @click="emit('toggleRight')"
          >
            <AppIcon name="panel-right" :size="18" />
          </button>
        </div>
      </header>
    </Teleport>

    <slot name="workflow" />

    <div
      class="conversation-body"
      :class="{
        'is-welcome':
          !showRoleTabs &&
          !showLongGuide &&
          messages.length === 0 &&
          !userInputRequest &&
          !conversationDrafts.length,
        'has-guide': showLongGuide,
        'is-start': showLongGuide && !messages.length
      }"
    >
      <section
        v-if="pendingFusionDraft"
        class="fusion-draft-ready"
        role="status"
      >
        <strong>{{ planningText("incDraftReady") }}</strong>
        <p>
          {{ planningText(selectedModel ? "incDraftReview" : "incDraftModel") }}
        </p>
      </section>
      <LongPlanningActions
        v-else-if="showLongGuide"
        :key="`${agentBookId}:${currentSessionId}:${conversationRole}`"
        :workspace-index="longWorkspaceIndex"
        :current-genre="agentBookGenre"
        :role="conversationRole ?? 'auto'"
        :model-ready="Boolean(selectedModel)"
        :disabled="responding || starterStepLoading"
        :active="messages.length > 0"
        :can-run="canRunGuide"
        @prompt="runPlanningPrompt"
      />
      <div class="conversation-scroll-shell">
        <AgentActivityFloatPanel
          v-if="agentActivity && !agentActivityCollapsed"
          id="agent-activity-panel"
          :items="agentActivityItems"
          :toggle-button="agentActivityToggle"
          @select="selectAgentActivity"
          @dismiss="collapseAgentActivity"
        />
        <ConversationMessageList
          :messages="messages"
          :responding="responding"
          :conversation-session-id="currentSessionId"
          :runtime-available="runtimeAvailable"
          :defer-history-rendering="deferHistoryRendering"
          :can-rewrite-history="canRewriteHistory"
          :submit-edited-message="submitEditedMessage"
          :allow-live-edit-review="
            allowLiveEditReview || waitingForWriteApproval
          "
          :long-proposal-items="longProposalItems"
          :long-workspace-index="longWorkspaceIndex"
          :pending-messages="followUps?.sentItems.value"
          :welcome-content="welcomeContent"
          :show-welcome-details="!agentWorkspaceType"
          :handle-conversation-wheel="handleConversationWheel"
          :handle-conversation-scroll="handleConversationScroll"
          :set-scroller="setConversationScroller"
          :set-message-list="setConversationMessageList"
          @suggestion="applySuggestion"
          @review-edit="emit('reviewEdit', $event)"
          @locate-edit-proposal="emit('locateEditProposal', $event)"
          @discard-edit-proposal="emit('discardEditProposal', $event)"
          @approve-long-proposal="emit('approveLongProposal', $event)"
          @reject-long-proposal="emit('rejectLongProposal', $event)"
          @retry-long-proposal-preview="
            emit('retryLongProposalPreview', $event)
          "
          @locate-long-proposal="emit('locateLongProposal', $event)"
          @insert-selection="insertConversationReference"
        >
          <template #empty>
            <div
              v-if="webnovelGuide && messages.length === 0 && !$slots.workflow"
              class="conversation-empty webnovel-starter-empty"
            >
              <div class="conversation-empty-heading">
                <AppIcon class="empty-agent-mark" name="logo" :size="36" />
                <h1>{{ welcomeContent.title }}</h1>
              </div>
              <div class="webnovel-starter-header">
                <p>{{ webnovelGuide.subtitle }}</p>
                <button
                  type="button"
                  class="subtle-button"
                  @click="emit('openWebnovelOnboarding')"
                >
                  {{ webnovelGuide.switchModels }}
                </button>
              </div>
              <div class="webnovel-starter-steps">
                <button
                  v-for="step in webnovelGuide.steps"
                  :key="step.number"
                  :data-starter-step="step.number"
                  class="webnovel-starter-step"
                  :class="{ 'is-next': nextSuggestedStep === step.number }"
                  type="button"
                  :disabled="responding || starterStepLoading"
                  @click="runStarterStep(step)"
                >
                  <span class="webnovel-starter-number">{{ step.number }}</span>
                  <strong>{{ step.title }}</strong>
                  <small>{{ step.description }}</small>
                </button>
              </div>
            </div>
            <div
              v-else-if="welcomeContent && !showLongGuide"
              class="conversation-empty"
            >
              <div class="conversation-empty-heading">
                <AppIcon class="empty-agent-mark" name="logo" :size="36" />
                <h1>{{ welcomeContent.title }}</h1>
              </div>
              <p v-if="!agentWorkspaceType">{{ welcomeContent.description }}</p>
              <div v-if="!agentWorkspaceType" class="empty-suggestions">
                <button
                  v-for="item in welcomeContent.questions"
                  :key="item"
                  type="button"
                  :disabled="!runtimeAvailable"
                  @click="applySuggestion(item)"
                >
                  {{ item }}
                </button>
              </div>
            </div>
          </template>
        </ConversationMessageList>

        <ConversationTurnNavigator
          v-if="conversationTurns.length"
          :turns="conversationTurns"
          :active-turn-id="activeConversationTurnId"
          @select="scrollToConversationTurn"
        />
      </div>

      <div
        v-if="
          !userInputRequest &&
          webnovelGuide &&
          messages.length > 0 &&
          agentWorkspaceType !== 'long' &&
          !$slots.workflow
        "
        class="webnovel-starter-inline"
      >
        <button
          v-for="step in webnovelGuide.steps"
          :key="step.number"
          :data-starter-step="step.number"
          class="webnovel-starter-pill"
          :class="{ 'is-next': nextSuggestedStep === step.number }"
          type="button"
          :disabled="responding || starterStepLoading"
          @click="runStarterStep(step)"
        >
          <span class="webnovel-starter-number">{{ step.number }}</span>
          <span>{{ step.title }}</span>
        </button>
      </div>

      <footer class="composer-wrap">
        <WebnovelOnboardingBanner
          v-if="!userInputRequest && agentWorkspaceType"
          @open="emit('openWebnovelOnboarding')"
        />
        <button
          v-if="!userInputRequest && draftScope?.value && draft.trim()"
          type="button"
          class="draft-fusion-scope"
          :title="t('removeFusionScope')"
          @click="draftScope.value = undefined"
        >
          {{ t("fusionScope", { count: draftScope.value.nodeIds.length }) }} ·
          {{ t("removeFusionScope") }} ×
        </button>
        <ContinuityStateDraftBar
          v-if="continuity && conversationDrafts.length"
          :drafts="conversationDrafts"
          :pending="continuity.saving.value"
          @confirm="continuity.confirm"
          @dismiss="continuity.dismiss"
        />
        <div v-if="userInputRequest" class="composer-stack">
          <AgentWriteApprovalCard
            v-if="waitingForWriteApproval"
            :items="writeApprovalItems"
            :submitting="userInputSubmitting"
            :submit-failed="writeApprovalSubmitFailed"
            @review-edit="emit('reviewEdit', $event)"
            @stop="emit('stop')"
            @retry="emit('retryWriteApproval')"
          />
          <SubagentDrawPickerCard
            v-else-if="userInputRequest.draw"
            :request="{ ...userInputRequest, draw: userInputRequest.draw }"
            :submitting="userInputSubmitting"
            :messages="messages"
            @submit="emit('submitUserInput', $event)"
          />
          <AgentUserInputCard
            v-else
            :request="userInputRequest"
            :submitting="userInputSubmitting"
            @submit="emit('submitUserInput', $event)"
          />
        </div>
        <ConversationComposer
          v-if="!userInputRequest || waitingForWriteApproval"
          ref="composer"
          @vue:mounted="emit('composerReady')"
          :draft="draft"
          :responding="responding"
          :can-send="
            canSend && (agentWorkspaceType !== 'long' || !!selectedModel)
          "
          :can-send-attachments="
            !waitingForWriteApproval &&
            canSendAttachments &&
            (agentWorkspaceType !== 'long' || !!selectedModel)
          "
          :can-stop="canStop"
          :follow-ups="followUps"
          :runtime-available="runtimeAvailable"
          :current-session-id="currentSessionId"
          :messages="messages"
          :messages-empty="messages.length === 0"
          :book-title="bookTitle"
          :stage-label="stageLabel"
          :selected-model-id="selectedModelId"
          :selected-model="selectedModel"
          :thinking-level="thinkingLevel"
          :web-search-enabled="webSearchEnabled"
          :web-search-available="webSearchAvailable"
          :web-search-disabled-reason="WORKSPACE_WEB_SEARCH_DISABLED_REASON"
          :temperature="temperature"
          :approval-mode="approvalMode"
          :approval-feedback="waitingForWriteApproval"
          :agent-id="agentId"
          :agent-book-id="agentBookId"
          :library-domain="libraryDomain"
          :available-skills="availableSkills"
          :available-materials="availableMaterials"
          :editor-references="composerReferences"
          :model-options="modelOptions"
          :available-thinking-options="availableThinkingOptions"
          :shows-temperature="showsTemperature"
          :temperature-select-options="temperatureSelectOptions"
          :approval-options="approvalOptions"
          :approval-mode-icon="approvalModeIcon"
          @update:draft="emit('update:draft', $event)"
          @send="handleComposerSend"
          @review-pending="focusWorkflowTarget('review')"
          @stop="emit('stop')"
          @clear-editor-references="clearComposerReferences"
          @remove-editor-reference="removeComposerReference"
          @locate-editor-reference="locateComposerReference"
          @select-model="emit('selectModel', $event)"
          @select-thinking="emit('selectThinking', $event)"
          @toggle-web-search="emit('toggleWebSearch', $event)"
          @select-temperature="emit('selectTemperature', $event)"
          @select-approval="emit('selectApproval', $event)"
        />
      </footer>
    </div>
  </main>
</template>

<style scoped>
.conversation-pane {
  grid-template-rows: 50px minmax(0, 1fr);
}

html[data-platform="darwin"] .conversation-pane {
  grid-template-rows: 52px minmax(0, 1fr);
}

.conversation-pane.has-external-header:not(.has-workflow) {
  grid-template-rows: minmax(0, 1fr);
}

.conversation-pane.has-workflow {
  grid-template-rows: 50px auto minmax(0, 1fr);
}
html[data-platform="darwin"] .conversation-pane.has-workflow {
  grid-template-rows: 52px auto minmax(0, 1fr);
}
.has-workflow > .conversation-body {
  grid-row: -2 / -1;
}
.has-workflow .conversation-body.is-welcome {
  grid-template-rows: minmax(0, 1fr) auto;
  row-gap: 0;
  padding-top: 0;
  overflow: hidden;
}
.has-workflow :deep(.conversation-empty) {
  display: none;
}

.conversation-body {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.fusion-draft-ready {
  align-self: end;
  overflow: auto;
  min-height: 0;
  padding: 10px 20px;
  color: var(--text-primary);
}
.fusion-draft-ready p {
  margin: 4px 0;
  color: var(--text-secondary);
}
.conversation-body.has-guide {
  grid-template-rows: auto minmax(0, 1fr) auto;
}
/* A folded tree guide has no visible row. Keep chat flexible and the composer at the bottom. */
.has-external-header .has-guide > .conversation-scroll-shell {
  grid-row: 2;
}
.has-external-header .has-guide > .composer-wrap {
  grid-row: 3;
}
.conversation-body.is-start {
  grid-template-rows: minmax(0, 1fr) 0 auto;
}
.is-start .conversation-scroll-shell {
  visibility: hidden;
  overflow: hidden;
}
.conversation-body.is-welcome {
  grid-template-rows: minmax(max-content, 1fr) auto minmax(0, 1fr);
  row-gap: 36px;
  overflow-y: auto;
  scrollbar-gutter: stable both-edges;
  padding-top: 72px;
}

.is-welcome .conversation-scroll-shell {
  position: static;
  align-self: end;
  width: 100%;
  overflow: visible;
}

.is-welcome :deep(.conversation-scroll) {
  height: auto;
  overflow: visible;
}

.is-welcome :deep(.conversation-empty) {
  min-height: 0;
  padding: 0;
}

.draft-fusion-scope {
  align-self: flex-start;
  margin: 4px 0;
  padding: 4px 8px;
  border: 1px solid var(--theme-line);
  background: var(--surface-muted);
  color: var(--text-secondary);
  border-radius: 6px;
  font-size: 0.8rem;
  cursor: pointer;
}
.composer-wrap:has(> .continuity-draft-bar),
.composer-wrap:has(> .draft-fusion-scope) {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.is-welcome .composer-wrap {
  width: 100%;
  padding-top: 0;
  padding-bottom: 0;
  background: none;
}

.is-welcome :deep(.composer textarea) {
  min-height: 74px;
}

.conversation-heading-start .conversation-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.conversation-header-actions {
  flex-shrink: 1;
}

/* Keep both writing areas legible while resizing either neighboring pane. */
.conversation-header.has-role-tabs {
  container: writing-header / inline-size;
}
.has-role-tabs .conversation-header-actions {
  min-width: max-content;
  gap: 4px;
}
.has-role-tabs .conversation-header-actions :deep(.header-text-button) {
  white-space: nowrap;
}
@container writing-header (max-width: max(530px, 42rem)) {
  .conversation-header-actions :deep(.header-text-button > span),
  .conversation-header-actions :deep(.popup-select.is-menu .popup-select-label),
  .conversation-heading-start :deep(.long-conversation-role) {
    display: none;
  }
  .conversation-header-actions :deep(.header-text-button),
  .conversation-header-actions
    :deep(.popup-select.is-menu .popup-select-trigger) {
    justify-content: center;
    width: 30px;
    padding-inline: 0;
  }
}

.webnovel-starter-empty {
  display: grid;
  gap: 14px;
  width: min(920px, 100%);
  margin: 0 auto;
}

.webnovel-starter-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-secondary);
}

.webnovel-starter-header p {
  margin: 0;
}

.webnovel-starter-steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(156px, 1fr));
  gap: 10px;
}

.webnovel-starter-step {
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
  min-height: 104px;
  padding: 11px 12px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--text-primary);
  text-align: left;
  cursor: pointer;
}

.webnovel-starter-step:hover:not(:disabled) {
  background: var(--surface-hover);
}

.webnovel-starter-step:disabled {
  cursor: wait;
}

.webnovel-starter-number {
  color: var(--accent);
  font-size: 0.75rem;
  font-weight: 700;
}

.webnovel-starter-step strong,
.webnovel-starter-step small {
  overflow-wrap: anywhere;
}

.webnovel-starter-step small {
  color: var(--text-secondary);
  line-height: 1.45;
}

.webnovel-starter-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 18px 2px;
}

.webnovel-starter-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 28px;
  padding: 4px 10px;
  border: 1px solid var(--theme-line);
  border-radius: 999px;
  background: var(--surface-raised);
  color: var(--text-primary);
  font-size: 0.78rem;
  cursor: pointer;
}

.webnovel-starter-pill.is-next {
  border-color: var(--accent);
  background: var(--accent-soft);
}

.webnovel-starter-pill:hover:not(:disabled) {
  background: var(--surface-hover);
}

.webnovel-starter-pill:disabled {
  opacity: 0.55;
  cursor: wait;
}

@media (max-width: 700px) {
  .webnovel-starter-steps {
    grid-template-columns: minmax(0, 1fr);
  }

  .webnovel-starter-step {
    min-height: 0;
  }
}
</style>
