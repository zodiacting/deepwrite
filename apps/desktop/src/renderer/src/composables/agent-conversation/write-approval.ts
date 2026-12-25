import {
  computed,
  effectScope,
  nextTick,
  shallowReactive,
  shallowRef,
  watch,
  type Ref
} from "vue";
import type {
  AgentUserInputRequestedPayload,
  AgentWriteApprovalResponse,
  AgentWriteApprovalResult,
  ProposalSettlementStatus
} from "@maomaoxiezuo/contracts";
import {
  PROPOSAL_SETTLEMENT_MAX_ITEMS,
  PROPOSAL_SETTLEMENT_TITLE_MAX_LENGTH,
  WRITE_APPROVAL_QUESTION_ID
} from "@maomaoxiezuo/contracts/renderer";
import type { AgentEditProposal, ChatMessage } from "../../types/conversation";
import type { AgentUserInputController } from "./user-input";
import { settlementStatus, toSettlement } from "./proposal-settlements";

/** One proposal the paused run waits for; `waiting` still needs the user. */
export interface WriteApprovalItem {
  key: string;
  state: "waiting" | ProposalSettlementStatus;
  result: Omit<AgentWriteApprovalResult, "status">;
  /** Exact content proposal for the inline paused-run review. */
  proposal?: AgentEditProposal;
  /** Conversation edit proposals, which the waiting card can review in bulk. */
  target?:
    | { kind: "edit-proposal"; runId: string; proposalId: string }
    | { kind: "long-proposal"; eventId: string };
  review?: { runId: string; proposalId: string; reviewable: boolean };
}

export type WriteApprovalRequest = AgentUserInputRequestedPayload & {
  writeApproval: NonNullable<AgentUserInputRequestedPayload["writeApproval"]>;
};

export interface WriteApprovalRevisionRequest {
  sessionId: string;
  runId: string;
  requestId: string;
  feedback: string;
}

/**
 * Proposals outside conversation messages (the long-form review queue)
 * report through a source; an item that disappears was rejected.
 */
export type WriteApprovalSource = (
  request: WriteApprovalRequest
) => WriteApprovalItem[];

const sources = shallowReactive(new Set<WriteApprovalSource>());

export function registerWriteApprovalSource(
  source: WriteApprovalSource
): () => void {
  sources.add(source);
  return () => sources.delete(source);
}

export function clipWriteApprovalTitle(title: string): string {
  return title.trim().slice(0, PROPOSAL_SETTLEMENT_TITLE_MAX_LENGTH) || "—";
}

function proposalItems(
  messages: readonly ChatMessage[],
  request: WriteApprovalRequest
): WriteApprovalItem[] {
  const toolCallIds = new Set(request.writeApproval.toolCallIds);
  const items: WriteApprovalItem[] = [];
  for (const message of messages) {
    if (message.role !== "assistant") continue;
    for (const proposal of message.editProposals ?? []) {
      if (
        proposal.runId !== request.runId ||
        !proposal.toolCallIds.some((id) => toolCallIds.has(id))
      )
        continue;
      // Manual review can retry a failed save. Automatic runs need the failure receipt now.
      const status =
        proposal.status === "error" && proposal.approvalMode !== "auto-approve"
          ? undefined
          : settlementStatus(proposal);
      const { status: _status, ...settlement } = toSettlement(
        proposal,
        status ?? "saved"
      );
      const edited =
        status === "saved" && proposal.userEditedText !== undefined;
      items.push({
        key: `proposal:${proposal.id}`,
        state: status ?? "waiting",
        result: {
          ...settlement,
          toolCallIds: proposal.toolCallIds.filter((id) => toolCallIds.has(id)),
          ...(edited
            ? {
                edited: true,
                editedText: proposal.userEditedText,
                ...(proposal.userEditedTextTruncated
                  ? { editedTextTruncated: true }
                  : {})
              }
            : {})
        },
        proposal,
        target: {
          kind: "edit-proposal",
          runId: proposal.runId,
          proposalId: proposal.id
        },
        review: {
          runId: proposal.runId,
          proposalId: proposal.id,
          reviewable: proposal.status === "pending" && !proposal.staleBase
        }
      });
    }
  }
  return items;
}

function isWaiting(item: WriteApprovalItem): boolean {
  return item.state === "waiting";
}

function response(
  items: readonly WriteApprovalItem[]
): AgentWriteApprovalResponse {
  const listed = items.slice(0, PROPOSAL_SETTLEMENT_MAX_ITEMS);
  return {
    items: listed.map((item) => ({
      ...item.result,
      status: item.state === "waiting" ? "failed" : item.state
    })),
    ...(items.length > listed.length
      ? { omittedCount: items.length - listed.length }
      : {})
  };
}

/**
 * Keeps a paused user-review run on hold until every proposal of the step is
 * settled, then reports the outcomes and lets the run continue.
 */
export function createWriteApprovalWatcher(
  options: {
    messages: Ref<ChatMessage[]>;
    userInput: AgentUserInputController;
  },
  /** How long to wait for proposals that have not reached the window. */
  missingGraceMs = 5_000
) {
  const scope = effectScope(true);
  const items = shallowRef<WriteApprovalItem[] | null>(null);
  const submitFailed = shallowRef(false);
  let seen = new Map<string, WriteApprovalItem>();
  let seenRequestId = "";
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  // A failed submission restores the request before `submit` returns.
  let submitting = false;
  let revisionRequesting = false;
  let revisionPending = false;

  const request = computed((): WriteApprovalRequest | null => {
    const pending = options.userInput.request.value;
    return pending?.source === "write_approval" && pending.writeApproval
      ? (pending as WriteApprovalRequest)
      : null;
  });

  function clearGrace(): void {
    if (graceTimer) clearTimeout(graceTimer);
    graceTimer = undefined;
  }

  async function submit(list: readonly WriteApprovalItem[]): Promise<void> {
    clearGrace();
    submitting = true;
    try {
      const report = response(list);
      const ids = new Set(
        list.flatMap((item) => item.result.toolCallIds ?? [])
      );
      const missing = request.value?.writeApproval.toolCallIds.filter(
        (id) => !ids.has(id)
      ).length;
      if (ids.size && missing)
        report.omittedCount = (report.omittedCount ?? 0) + missing;
      const ok = await options.userInput.submit(
        [{ id: WRITE_APPROVAL_QUESTION_ID, text: "settled" }],
        report
      );
      submitFailed.value = !ok;
    } finally {
      submitting = false;
    }
  }

  scope.run(() => {
    const current = computed(() => {
      const pending = request.value;
      if (!pending) return null;
      return [
        ...proposalItems(options.messages.value, pending),
        ...[...sources].flatMap((source) => source(pending))
      ];
    });
    watch(
      current,
      (list) => {
        const pending = request.value;
        if (!pending || !list) {
          clearGrace();
          items.value = null;
          return;
        }
        if (seenRequestId !== pending.requestId) {
          clearGrace();
          seen = new Map();
          seenRequestId = pending.requestId;
          submitFailed.value = false;
          revisionPending = false;
        }
        const present = new Set(list.map(({ key }) => key));
        for (const item of list) seen.set(item.key, item);
        const merged = [...seen.values()].map((item) =>
          present.has(item.key) || !isWaiting(item)
            ? item
            : { ...item, state: "rejected" as const }
        );
        items.value = merged;
        if (
          submitFailed.value ||
          submitting ||
          revisionRequesting ||
          revisionPending
        )
          return;
        clearGrace();
        if (merged.some(isWaiting)) return;
        // A lazy proposal lane may arrive after an earlier write already settled.
        const reported = new Set(
          merged.flatMap((item) => item.result.toolCallIds ?? [])
        );
        if (
          !merged.length ||
          (reported.size &&
            pending.writeApproval.toolCallIds.some((id) => !reported.has(id)))
        ) {
          graceTimer = setTimeout(() => {
            graceTimer = undefined;
            if (request.value === pending) void submit(merged);
          }, missingGraceMs);
          return;
        }
        void submit(merged);
      },
      { immediate: true }
    );
  });

  return {
    /** The paused step's proposals; null while no write approval is pending. */
    items,
    submitFailed,
    /** Retries reporting after a failed submission. */
    retry(): void {
      if (items.value && !items.value.some(isWaiting)) void submit(items.value);
    },
    /** Rejects the paused step's outstanding proposals, then resumes with feedback. */
    async requestChanges(
      feedback: string,
      settlePending: (items: readonly WriteApprovalItem[]) => Promise<boolean>
    ): Promise<boolean> {
      const pending = request.value;
      const currentItems = items.value;
      const text = feedback.trim();
      if (
        !pending ||
        !currentItems?.length ||
        !text ||
        text.length > 4_000 ||
        revisionRequesting
      )
        return false;
      const toolCallIds = new Set(pending.writeApproval.toolCallIds);
      const reportedToolCallIds = new Set(
        currentItems.flatMap((item) => item.result.toolCallIds ?? [])
      );
      if (
        pending.writeApproval.toolCallIds.some(
          (toolCallId) => !reportedToolCallIds.has(toolCallId)
        ) ||
        currentItems.some((item) => isWaiting(item) && !item.target)
      )
        return false;

      revisionRequesting = true;
      revisionPending = true;
      try {
        const waiting = currentItems.filter(isWaiting);
        if (!(await settlePending(waiting))) {
          await nextTick();
          if ((items.value ?? []).some(isWaiting)) revisionPending = false;
          return false;
        }
        await nextTick();
        const settledItems = items.value;
        if (
          request.value !== pending ||
          !settledItems?.length ||
          settledItems.some(isWaiting) ||
          settledItems.some((item) =>
            (item.result.toolCallIds ?? []).some(
              (toolCallId) => !toolCallIds.has(toolCallId)
            )
          )
        )
          return false;
        const report = response(settledItems);
        const accepted = await options.userInput.submit(
          [{ id: WRITE_APPROVAL_QUESTION_ID, text }],
          report
        );
        return accepted;
      } finally {
        revisionRequesting = false;
      }
    },
    stop(): void {
      clearGrace();
      scope.stop();
    }
  };
}
