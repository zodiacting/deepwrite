<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import { computed, inject, ref, watch } from "vue";
import type { AgentEditProposal, ChatMessage } from "../types/conversation";
import {
  longDestructiveImpactDetails,
  longImpactSummary
} from "../utils/longImpactSummary";
import { useLongWorkspaceStore } from "../stores/longWorkspaceStore";
import AppIcon from "./AppIcon.vue";
import AgentEditProposalDiff from "./AgentEditProposalDiff.vue";
import AgentEditProposalEditor from "./AgentEditProposalEditor.vue";
import ApprovalDiscardButton from "./ApprovalDiscardButton.vue";
import MarkdownContent from "./MarkdownContent.vue";
import ConversationDetails from "./ConversationDetails.vue";
import {
  proposalDraftKey,
  proposalEditBaseText
} from "../utils/agentProposalEdit";
import { useBookPlotFusionLocalScan } from "../composables/useBookPlotFusionLocalScan";
import FusionLocalScanBadge from "../features/book-plot-fusion/FusionLocalScanBadge.vue";
import {
  isStaleProposal,
  longExpectedImpact as proposalExpectedImpact,
  proposalAcceptLabel,
  proposalDiscardState,
  proposalReviewDisabled,
  proposalStatusLabel,
  proposalStatusMessage,
  proposalVisualStatus,
  showDiscardButton,
  showProposalReviewActions
} from "./agentEditProposalPresentation";

const t = createScopedTranslator("components.agentEditProposalCard");
const longWorkspace = useLongWorkspaceStore();

const props = withDefaults(
  defineProps<{
    proposal: AgentEditProposal;
    messageStatus: ChatMessage["status"];
    allowLiveEditReview?: boolean;
    discardable?: boolean;
    /** Received through device sync: reviewed on that device, read-only here. */
    remoteDevice?: string | undefined;
    /** `row`: body of a file-change summary row, whose header shows the title. */
    variant?: "card" | "row";
    expandPendingDiff?: boolean;
  }>(),
  {
    allowLiveEditReview: false,
    discardable: false,
    variant: "card",
    expandPendingDiff: false
  }
);

const emit = defineEmits<{
  review: [
    payload: {
      runId: string;
      proposalId: string;
      decision: "accept" | "reject";
      /** Accept the user's rewrite instead of the agent's text. */
      editedText?: string;
    }
  ];
  locate: [payload: { runId: string; proposalId: string }];
  discard: [payload: { runId: string; proposalId: string }];
}>();

const isStale = computed(() => isStaleProposal(props.proposal));
const isStructuredLongPlotDesignProposal = computed(() => {
  const target = props.proposal.longPlotDesignTarget;
  if (!target) return false;
  const proposedText = props.proposal.proposedText;
  return (
    proposedText === undefined ||
    proposedText !== target.batch.documentWrites[0]?.content
  );
});
const longExpectedImpact = computed(() =>
  proposalExpectedImpact(props.proposal)
);
const localScan = useBookPlotFusionLocalScan(
  () => props.proposal.fusionBook ?? null,
  () => props.proposal.fusionSourceNodeIds
);
const localScanResult = computed(() =>
  localScan.scan(props.proposal.proposedText ?? "")
);
const longExpectedImpactSummary = computed(() =>
  longExpectedImpact.value
    ? longImpactSummary(
        longExpectedImpact.value,
        longWorkspace.workspaceIndex?.bookId === props.proposal.workspaceId
          ? longWorkspace.workspaceIndex
          : undefined
      )
    : ""
);
const longDestructiveDetails = computed(() => {
  const confirmation = longExpectedImpact.value;
  if (!confirmation) return [];
  const index =
    longWorkspace.workspaceIndex?.bookId === props.proposal.workspaceId
      ? longWorkspace.workspaceIndex
      : undefined;
  return longDestructiveImpactDetails(confirmation, index);
});
const canLocate = computed(
  () => props.proposal.status === "accepted" && !props.remoteDevice
);
const showFooter = computed(() => {
  const discardStatus = proposalDiscardState(props.proposal)?.status;
  return (
    props.variant !== "row" ||
    props.proposal.status !== "accepted" ||
    discardStatus === "conflict" ||
    discardStatus === "error"
  );
});

function review(decision: "accept" | "reject", editedText?: string): void {
  if (proposalReviewDisabled(props, decision)) return;
  emit("review", {
    runId: props.proposal.runId,
    proposalId: props.proposal.id,
    decision,
    ...(editedText === undefined ? {} : { editedText })
  });
}

// Edit mode: the user rewrites the agent's text on the card, then saves it.
const editing = ref(false);
const cacheDraft = inject(proposalDraftKey, undefined);
const editedText = ref("");
const hasDraft = computed(
  () =>
    props.proposal.status === "pending" &&
    props.proposal.reviewDraft !== undefined &&
    !props.remoteDevice
);
function edit(text: string) {
  if (!canEdit.value) return;
  editedText.value = text;
  cacheDraft?.(props.proposal, text);
}
watch(
  () =>
    [
      props.proposal.runId,
      props.proposal.id,
      props.proposal.generation,
      props.proposal.proposedText
    ] as const,
  (next, prev) => {
    if (next.some((value, i) => value !== prev[i])) editing.value = false;
  }
);
const canEdit = computed(
  () =>
    !props.remoteDevice &&
    !isStale.value &&
    !proposalReviewDisabled(props, "accept") &&
    proposalEditBaseText(props.proposal) !== undefined
);
watch(canEdit, (value) => {
  if (!value) editing.value = false;
});

function startEditing(): void {
  editedText.value =
    props.proposal.reviewDraft ?? props.proposal.proposedText ?? "";
  editing.value = true;
}

function saveEdited(): void {
  const text = editedText.value;
  editing.value = false;
  review("accept", text === props.proposal.proposedText ? undefined : text);
}

function locate(): void {
  emit("locate", {
    runId: props.proposal.runId,
    proposalId: props.proposal.id
  });
}

function discard(): void {
  emit("discard", {
    runId: props.proposal.runId,
    proposalId: props.proposal.id
  });
}
</script>

<template>
  <article
    class="edit-proposal-card"
    :class="[`is-${proposalVisualStatus(proposal)}`, `is-${variant}-variant`]"
    :aria-busy="
      proposal.status === 'accepting' ||
      proposalDiscardState(proposal)?.status === 'discarding'
    "
  >
    <header v-if="variant === 'card'" class="edit-proposal-header">
      <span class="edit-proposal-icon" aria-hidden="true">
        <AppIcon name="file" :size="17" />
      </span>
      <div class="edit-proposal-heading">
        <div class="edit-proposal-title-row">
          <strong>{{ proposal.title }}</strong>
          <span
            class="edit-proposal-status"
            :class="`is-${proposalVisualStatus(proposal)}`"
          >
            {{ proposalStatusLabel(props) }}
          </span>
          <button
            v-if="proposal.status === 'accepted' && !remoteDevice"
            class="approval-target-button"
            type="button"
            :title="t('goToTargetFile')"
            :aria-label="t('goToTargetFile')"
            @click.stop="locate"
          >
            {{ t("goToTargetFile") }}
          </button>
          <ApprovalDiscardButton
            v-if="showDiscardButton(props)"
            :discarding="
              proposalDiscardState(proposal)?.status === 'discarding'
            "
            @discard="discard"
          />
        </div>
        <p v-if="proposal.libraryTarget">
          {{
            t("targetMessage", {
              arg0:
                (proposal.libraryTarget.domain === "skill"
                  ? t("skillLibrary")
                  : t("materialLibrary")) ?? "",
              arg1:
                proposal.libraryTarget.libraryTitle ??
                proposal.libraryTarget.libraryId ??
                ""
            })
          }}
        </p>
        <p>{{ proposal.summary }}</p>
      </div>
      <div
        v-if="!isStructuredLongPlotDesignProposal"
        class="edit-proposal-stats"
        :aria-label="
          t('valueLinesAddedValueLinesRemoved', {
            arg0: proposal.additions,
            arg1: proposal.deletions
          })
        "
      >
        <span class="is-addition">+{{ proposal.additions }}</span>
        <span class="is-deletion">−{{ proposal.deletions }}</span>
      </div>
    </header>
    <div
      v-else-if="proposal.summary || canLocate || showDiscardButton(props)"
      class="edit-proposal-row-toolbar"
    >
      <p v-if="proposal.summary" class="edit-proposal-row-summary">
        {{ proposal.summary }}
      </p>
      <div
        v-if="canLocate || showDiscardButton(props)"
        class="edit-proposal-actions"
      >
        <button
          v-if="canLocate"
          class="approval-target-button"
          type="button"
          @click.stop="locate"
        >
          {{ t("goToTargetFile") }}
        </button>
        <ApprovalDiscardButton
          v-if="showDiscardButton(props)"
          :discarding="proposalDiscardState(proposal)?.status === 'discarding'"
          @discard="discard"
        />
      </div>
    </div>

    <AgentEditProposalEditor
      v-if="editing"
      :model-value="editedText"
      @update:model-value="edit"
      :label="t('editProposalText', { title: proposal.title })"
    />
    <ConversationDetails
      v-else-if="hasDraft && !isStructuredLongPlotDesignProposal"
      :detail-id="`${proposal.id}:review-draft`"
      :open="proposal.status === 'pending'"
      class="edit-proposal-readable-preview"
    >
      <template #summary>{{ t("readProposal") }}</template>
      <MarkdownContent :content="proposal.reviewDraft ?? ''" />
    </ConversationDetails>
    <ConversationDetails
      v-else-if="isStructuredLongPlotDesignProposal"
      :detail-id="`${proposal.id}:structured-proposal`"
      :open="proposal.approvalMode === 'request-approval'"
      class="edit-proposal-readable-preview"
    >
      <template #summary>{{ t("reviewStructureProposal") }}</template>
      <p class="long-plot-design-batch-summary">
        {{
          t("longPlotDesignBatchSummary", {
            arg0: proposal.longPlotDesignTarget?.batch.operations.length ?? 0,
            arg1:
              proposal.longPlotDesignTarget?.batch.documentWrites.length ?? 0
          })
        }}
      </p>
      <section
        v-for="write in proposal.longPlotDesignTarget?.batch.documentWrites ??
        []"
        :key="write.proposalId"
        class="long-plot-design-write-preview"
      >
        <strong>{{ write.reason }}</strong>
        <MarkdownContent :content="write.content" />
      </section>
    </ConversationDetails>
    <ConversationDetails
      v-else-if="
        !isStructuredLongPlotDesignProposal &&
        proposal.proposedText &&
        proposal.status === 'pending'
      "
      :detail-id="`${proposal.id}:readable-proposal`"
      :open="proposal.approvalMode === 'request-approval'"
      class="edit-proposal-readable-preview"
    >
      <template #summary>{{ t("readProposal") }}</template>
      <MarkdownContent :content="proposal.proposedText" />
    </ConversationDetails>
    <AgentEditProposalDiff
      v-if="!editing && !isStructuredLongPlotDesignProposal"
      :proposal="proposal"
      :inline="variant === 'row' && !proposal.proposedText"
      :expand="
        expandPendingDiff &&
        proposal.status === 'pending' &&
        !proposal.proposedText
      "
    />

    <FusionLocalScanBadge
      v-if="proposal.fusionBook"
      :result="localScanResult"
      :loading="localScan.loading.value"
      :source-count="localScan.sources.value.length"
      @locate="locate"
    />

    <section
      v-if="longExpectedImpact"
      class="long-proposal-impact"
      :aria-label="t('exactImpactOfThisNovelChange')"
    >
      <strong>{{ t("structuralAndLinkChanges") }}</strong>
      <p>{{ longExpectedImpactSummary }}</p>
      <div v-if="longDestructiveDetails.length" class="long-impact-review">
        <strong>{{ t("highRiskImpactDetails") }}</strong>
        <ul>
          <li v-for="(detail, index) in longDestructiveDetails" :key="index">
            {{ detail }}
          </li>
        </ul>
        <small>{{ t("ordinaryRelatedChangesAreCheckedAutomatically") }}</small>
      </div>
    </section>

    <footer v-if="showFooter" class="edit-proposal-footer">
      <span class="edit-proposal-message">{{
        editing
          ? t("editHint")
          : hasDraft
            ? t("notAdopted")
            : proposalStatusMessage(props)
      }}</span>
      <div v-if="editing" class="edit-proposal-actions">
        <button
          class="edit-review-button"
          type="button"
          @click="editing = false"
        >
          {{ t("cancelEdit") }}
        </button>
        <button
          class="edit-review-button is-accept"
          type="button"
          :disabled="!canEdit"
          @click="saveEdited"
        >
          {{ t("saveEdited") }}
        </button>
      </div>
      <div
        v-else-if="showProposalReviewActions(props)"
        class="edit-proposal-actions"
      >
        <button
          class="edit-review-button is-reject"
          type="button"
          :disabled="proposalReviewDisabled(props, 'reject')"
          @click="review('reject')"
        >
          {{ isStale ? t("keepMine") : t("reject") }}
        </button>
        <button
          v-if="canEdit"
          class="edit-review-button"
          type="button"
          @click="startEditing"
        >
          {{ t("edit") }}
        </button>
        <button
          v-if="proposal.status !== 'conflict'"
          class="edit-review-button is-accept"
          type="button"
          :disabled="proposalReviewDisabled(props, 'accept')"
          @click="review('accept', proposal.reviewDraft)"
        >
          {{ hasDraft ? t("saveEdited") : proposalAcceptLabel(proposal) }}
        </button>
      </div>
    </footer>
  </article>
</template>

<style scoped>
.edit-proposal-readable-preview {
  max-height: 38vh;
  margin: 8px 14px 0;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 8px;
  color: var(--text-primary);
  background: var(--surface-main);
}

.edit-proposal-readable-preview :deep(.markdown-content) {
  overflow-wrap: anywhere;
}

.edit-proposal-readable-preview :deep(.markdown-content > :first-child) {
  margin-top: 0;
}

.long-plot-design-batch-summary {
  margin: 0;
  color: var(--text-secondary);
}

.long-plot-design-write-preview {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--theme-line-soft);
}

.long-plot-design-write-preview > strong {
  display: block;
  margin-bottom: 6px;
}

.edit-proposal-readable-preview :deep(.markdown-content > :last-child) {
  margin-bottom: 0;
}

.long-proposal-impact {
  display: grid;
  gap: 6px;
  margin: 10px 14px 0;
  padding: 10px 12px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 8px;
  background: var(--surface-muted);
  color: var(--text-secondary);
  font-size: 0.785714rem;
  line-height: 1.5;
}

.long-proposal-impact strong {
  color: var(--text-primary);
}

.long-proposal-impact p {
  margin: 0;
}

.long-impact-review {
  display: grid;
  gap: 4px;
  margin-top: 3px;
  padding-top: 7px;
  border-top: 1px solid var(--theme-line-soft);
}

.long-impact-review ul {
  display: grid;
  gap: 3px;
  margin: 0;
  padding-left: 18px;
}

.long-impact-review small {
  color: var(--text-secondary);
}
</style>
