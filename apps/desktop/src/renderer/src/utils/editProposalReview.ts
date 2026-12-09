import type { AgentEditProposal } from "../types/conversation";

type ReviewState = Pick<AgentEditProposal, "status" | "approvalMode">;

/**
 * Whether this proposal holds the conversation until the user decides.
 *
 * This is the single source of truth for both the send gate and the file-change
 * rows. A proposal that blocks sending must also render a review affordance;
 * anything else is a dead end the user cannot escape. Automatic edits that have
 * not reached the commit queue settle on their own (or are recovered), so they
 * never block — the run's own busy state already covers the live window.
 */
export function proposalAwaitsReview(proposal: ReviewState): boolean {
  if (proposal.status === "accepting") return true;
  return (
    proposal.status === "pending" && proposal.approvalMode !== "auto-approve"
  );
}
