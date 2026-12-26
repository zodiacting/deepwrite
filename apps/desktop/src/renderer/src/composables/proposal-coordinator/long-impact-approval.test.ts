import { describe, expect, it, vi } from "vitest";
import type { AgentConversationController } from "../useAgentConversation";
import type {
  LongWorkspaceImpactConfirmation,
  LongWorkspaceOperationBatch
} from "@maomaoxiezuo/contracts";
import { holdLongProposalForManualReview } from "./long-impact-approval";

const emptyImpact: LongWorkspaceImpactConfirmation = {
  impact: {
    createdEntityIds: [],
    updatedEntityIds: [],
    deletedEntityIds: [],
    createdFileIds: [],
    deletedFileIds: [],
    documentWriteProposalIds: []
  },
  entityChanges: [],
  relationshipChanges: [],
  fileIntents: [],
  ledgerRecordEdits: []
};

function holdInput(
  automatic: boolean,
  hadExpectedImpact: boolean,
  options: {
    operationType?: string;
    confirmation?: LongWorkspaceImpactConfirmation;
  } = {}
) {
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
      operations: [
        { type: options.operationType ?? "volume.delete", id: "volume_one" }
      ],
      documentWrites: []
    } as LongWorkspaceOperationBatch,
    confirmation: options.confirmation ?? emptyImpact,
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

  it("does not add an impact-confirmation step to accepted safe changes", () => {
    const result = holdInput(false, false, { operationType: "arc.update" });
    expect(result.held).toBe(false);
    expect(result.removeQueued).not.toHaveBeenCalled();
    expect(result.updateEditProposal).not.toHaveBeenCalled();
  });

  it("asks once for destructive impact, then allows the confirmed save", () => {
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

  it("gates destructive outcomes even when the operation itself is an update", () => {
    const destructiveImpact: LongWorkspaceImpactConfirmation = {
      ...emptyImpact,
      impact: {
        ...emptyImpact.impact,
        deletedEntityIds: ["arc_one"]
      },
      entityChanges: [
        {
          kind: "arc",
          id: "arc_one",
          action: "delete",
          before: { title: "旧剧情线" },
          after: null
        }
      ]
    };
    const first = holdInput(false, false, {
      operationType: "arc.update",
      confirmation: destructiveImpact
    });
    expect(first.held).toBe(true);

    const confirmed = holdInput(false, true, {
      operationType: "arc.update",
      confirmation: destructiveImpact
    });
    expect(confirmed.held).toBe(false);
  });

  it("does not gate a safe automatic proposal on unrelated-impact review", () => {
    const result = holdInput(true, false, { operationType: "arc.update" });
    expect(result.held).toBe(false);
    expect(result.removeQueued).not.toHaveBeenCalled();
  });
});
