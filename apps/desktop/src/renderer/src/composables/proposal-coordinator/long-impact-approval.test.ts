import { describe, expect, it, vi } from "vitest";
import type { AgentConversationController } from "../useAgentConversation";
import type {
  LongWorkspaceImpactConfirmation,
  LongWorkspaceOperationBatch
} from "@maomaoxiezuo/contracts";
import { holdLongProposalForManualReview } from "./long-impact-approval";

function holdInput(automatic: boolean, hadExpectedImpact: boolean) {
  const updateEditProposal = vi.fn();
  const removeQueued = vi.fn();
  const notify = vi.fn();
  const held = holdLongProposalForManualReview({
    automatic,
    hadExpectedImpact,
    conversation: {
      updateEditProposal
    } as unknown as AgentConversationController,
    runId: "run_1",
    proposalId: "proposal_1",
    patch: {},
    statusMessage: "review impact",
    notificationMessage: "review impact",
    batch: {
      updatedAt: "2026-11-13T00:00:00.000Z",
      operations: [{ type: "volume.delete", id: "volume_one" }],
      documentWrites: []
    } as LongWorkspaceOperationBatch,
    confirmation: {} as LongWorkspaceImpactConfirmation,
    removeQueued,
    notify
  });
  return { held, updateEditProposal, removeQueued, notify };
}

describe("holdLongProposalForManualReview", () => {
  it("holds destructive automatic proposals for manual review", () => {
    const result = holdInput(true, false);
    expect(result.held).toBe(true);
    expect(result.removeQueued).toHaveBeenCalledOnce();
    expect(result.updateEditProposal).toHaveBeenCalledWith(
      "run_1",
      "proposal_1",
      expect.objectContaining({
        status: "pending",
        approvalMode: "request-approval"
      })
    );
  });

  it("shows a manual proposal's impact once before confirmation", () => {
    const first = holdInput(false, false);
    expect(first.held).toBe(true);
    expect(first.removeQueued).toHaveBeenCalledOnce();
    expect(first.updateEditProposal).toHaveBeenCalledWith(
      "run_1",
      "proposal_1",
      expect.objectContaining({
        status: "pending",
        approvalMode: "request-approval"
      })
    );

    const confirmed = holdInput(false, true);
    expect(confirmed.held).toBe(false);
  });
});
