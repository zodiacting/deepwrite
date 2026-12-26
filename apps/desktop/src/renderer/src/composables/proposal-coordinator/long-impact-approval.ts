import { getErrorCode } from "../../i18n/errors";
import { t } from "../../i18n";
import type {
  LongWorkspaceImpactConfirmation,
  LongWorkspaceOperationBatch
} from "@maomaoxiezuo/contracts";
import { longWorkspaceOperationsRequireImpactConfirmation } from "@maomaoxiezuo/contracts/renderer";
import type { AgentEditProposal } from "../../types/conversation";
import type { LongWorkspaceRendererApi } from "../../types/longWorkspace";
import type { AgentConversationController } from "../useAgentConversation";

interface ManualReviewInput {
  conversation: AgentConversationController;
  runId: string;
  proposalId: string;
  patch: Partial<AgentEditProposal>;
  statusMessage: string;
  notificationMessage: string;
  removeQueued(
    conversation: AgentConversationController,
    runId: string,
    proposalId: string
  ): void;
  notify(message: string): void;
}

interface HoldForManualReviewInput extends ManualReviewInput {
  automatic: boolean;
  hadExpectedImpact: boolean;
  batch: LongWorkspaceOperationBatch;
  confirmation: LongWorkspaceImpactConfirmation;
}

export function moveLongProposalToManualReview(input: ManualReviewInput): void {
  input.removeQueued(input.conversation, input.runId, input.proposalId);
  input.conversation.updateEditProposal(input.runId, input.proposalId, {
    ...input.patch,
    status: "pending",
    approvalMode: "request-approval",
    statusMessage: input.statusMessage
  });
  input.notify(input.notificationMessage);
}

/**
 * Ordinary related updates are checked by the same fresh preview and applied
 * with the proposal the author already accepted. Only destructive outcomes
 * need a separate confirmation; automatic runs must always stop for that gate.
 */
export function holdLongProposalForManualReview(
  input: HoldForManualReviewInput
): boolean {
  const requiresConfirmation = longWorkspaceOperationsRequireImpactConfirmation(
    input.batch.operations,
    input.confirmation
  );
  const shouldHold =
    requiresConfirmation && (input.automatic || !input.hadExpectedImpact);
  if (!shouldHold) return false;
  moveLongProposalToManualReview(input);
  return true;
}

export function isLongImpactMismatch(error: unknown): boolean {
  return getErrorCode(error) === "long.operation.impact_mismatch";
}

export async function previewLongProposalImpact(
  api: Pick<LongWorkspaceRendererApi, "previewOperations">,
  bookId: string,
  batch: LongWorkspaceOperationBatch,
  label: string
): Promise<LongWorkspaceImpactConfirmation> {
  const preview = await api.previewOperations({ bookId, batch });
  if (preview.bookId !== bookId) {
    throw new Error(
      t(
        "workspace.longImpactApproval.theImpactPreviewForDoesNotMatchTheCurrent",
        { label: label }
      )
    );
  }
  return preview.preview.confirmation;
}
