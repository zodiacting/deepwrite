import {
  LONG_BOOK_LINE_FILE_ID,
  LongMutationProposalEventEnvelopeSchema,
  createEnvelope
} from "@maomaoxiezuo/contracts";
import {
  createDeferredApi,
  runtime,
  useAgentConversation
} from "./useAgentConversation.test-support";
import { longWorkspaceScaleFixture } from "../utils/longWorkspaceScale.test-support";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentEditProposal } from "../types/conversation";
import { parseStoredEditProposal } from "./agent-conversation/parse-proposal";
import { createLongProposalRecoveryFixture } from "./useProposalCoordinator.long-recovery.test-support";

const firstId = "proposal-long-delete";
const laterId = "proposal-long-delete:second";
const runId = "run-long-delete";
const chain: Partial<AgentEditProposal>[] = [
  {},
  { id: laterId, generation: 2, predecessorProposalId: firstId }
];

afterEach(() => vi.unstubAllGlobals());

async function accept(
  fixture: ReturnType<typeof createLongProposalRecoveryFixture>,
  proposalId: string,
  run = runId
) {
  const request = { runId: run, proposalId, decision: "accept" as const };
  await fixture.coordinator.reviewLongAgentEdit(request);
  await fixture.coordinator.drain();
  if (
    fixture.proposal(proposalId).status === "pending" &&
    fixture.proposal(proposalId).longPlotDesignTarget?.expectedImpact
  ) {
    await fixture.coordinator.reviewLongAgentEdit(request);
    await fixture.coordinator.drain();
  }
}

describe("long proposal dependency recovery", () => {
  it("retains a follower after a save failure and resumes it after the predecessor is retried", async () => {
    const fixture = createLongProposalRecoveryFixture(chain);
    try {
      fixture.applyOperations.mockRejectedValueOnce({
        code: "catalog.command_failed",
        message: "Temporary storage failure"
      });
      fixture.coordinator.resumeRecoveredAutomaticAgentEdits();
      await fixture.coordinator.drain();

      expect(fixture.applyOperations).not.toHaveBeenCalled();
      await accept(fixture, firstId);
      await accept(fixture, laterId);
      expect(fixture.proposal().status).toBe("error");
      expect(fixture.proposal(laterId)).toMatchObject({
        status: "pending",
        proposedText: "更新第一卷"
      });
      expect(fixture.proposal(laterId).statusMessage).toContain(
        fixture.proposal().statusMessage!
      );

      // The first click previews fresh impact; the second confirms that impact.
      const request = {
        runId,
        proposalId: firstId,
        decision: "accept" as const
      };
      await fixture.coordinator.reviewLongAgentEdit(request);
      await fixture.coordinator.drain();
      await fixture.coordinator.reviewLongAgentEdit(request);
      await fixture.coordinator.drain();
      expect(fixture.proposal().status).toBe("accepted");
      expect(fixture.proposal(laterId)).toMatchObject({
        status: "pending",
        approvalMode: "request-approval"
      });
      await accept(fixture, laterId);
      expect(fixture.proposal(laterId).status).toBe("accepted");
      expect(fixture.applyOperations).toHaveBeenCalledTimes(3);
    } finally {
      await fixture.coordinator.dispose();
    }
  });

  it("keeps a legacy manual hold reviewable and requires separate approval for a legacy automatic follower", async () => {
    const fixture = createLongProposalRecoveryFixture([
      { approvalMode: "request-approval" },
      chain[1]!
    ]);
    try {
      fixture.coordinator.resumeRecoveredAutomaticAgentEdits();
      await fixture.coordinator.drain();
      expect(fixture.applyOperations).not.toHaveBeenCalled();
      await accept(fixture, laterId);
      expect(fixture.proposal(laterId).statusMessage).toContain("剧情设计变更");

      const request = {
        runId,
        proposalId: firstId,
        decision: "accept" as const
      };
      await fixture.coordinator.reviewLongAgentEdit(request);
      await fixture.coordinator.drain();
      expect(fixture.applyOperations).not.toHaveBeenCalled();
      await fixture.coordinator.reviewLongAgentEdit(request);
      await fixture.coordinator.drain();
      expect(fixture.proposal().status).toBe("accepted");
      expect(fixture.proposal(laterId)).toMatchObject({
        status: "pending",
        approvalMode: "request-approval"
      });
      await accept(fixture, laterId);
      expect(fixture.proposal(laterId).status).toBe("accepted");
    } finally {
      await fixture.coordinator.dispose();
    }
  });

  it("does not block a new conversation in the same book behind an old failed run", async () => {
    const newId = "proposal-new-conversation";
    const fixture = createLongProposalRecoveryFixture([
      { status: "error", statusMessage: "Old save failed" },
      { id: newId, runId: "run-new-conversation" }
    ]);
    try {
      fixture.coordinator.resumeRecoveredAutomaticAgentEdits();
      await fixture.coordinator.drain();
      expect(fixture.proposal().status).toBe("error");
      expect(fixture.applyOperations).not.toHaveBeenCalled();
      await accept(fixture, newId, "run-new-conversation");
      expect(fixture.proposal(newId).status).toBe("accepted");
      expect(fixture.applyOperations).toHaveBeenCalledTimes(1);
    } finally {
      await fixture.coordinator.dispose();
    }
  });

  it("recovers an old dependent conflict from persisted long proposal targets", async () => {
    const fixture = createLongProposalRecoveryFixture(chain);
    try {
      // Older clients discarded proposedText when the predecessor merely failed.
      const restored = parseStoredEditProposal({
        ...fixture.proposal(laterId),
        status: "conflict",
        proposedText: undefined
      });
      expect(restored).toMatchObject({ status: "pending" });
      fixture.conversation.updateEditProposal(runId, laterId, restored!);
      fixture.coordinator.resumeRecoveredAutomaticAgentEdits();
      await fixture.coordinator.drain();
      expect(fixture.applyOperations).not.toHaveBeenCalled();
      await accept(fixture, firstId);
      await accept(fixture, laterId);
      expect(fixture.proposal().status).toBe("accepted");
      expect(fixture.proposal(laterId).status).toBe("accepted");
      expect(fixture.applyOperations).toHaveBeenCalledTimes(2);
    } finally {
      await fixture.coordinator.dispose();
    }
  });

  it("never writes a follower when its predecessor was rejected", async () => {
    const fixture = createLongProposalRecoveryFixture([
      { status: "rejected" },
      chain[1]!
    ]);
    try {
      fixture.coordinator.resumeRecoveredAutomaticAgentEdits();
      await fixture.coordinator.drain();
      await accept(fixture, laterId);
      expect(fixture.proposal(laterId).status).toBe("conflict");
      expect(fixture.applyOperations).not.toHaveBeenCalled();
    } finally {
      await fixture.coordinator.dispose();
    }
  });
});

it.each(["reject", "accept", "conflict", "unverified"] as const)(
  "holds the fusion storyline diff across automatic recovery and manual review: %s",
  async (outcome) => {
    const deferred = createDeferredApi();
    const conversation = useAgentConversation({ api: () => deferred.api });
    const f = createLongProposalRecoveryFixture([], conversation);
    const { book } = longWorkspaceScaleFixture(1);
    const bookId = book.id;
    const updatedAt = book.updatedAt;
    const before = "母女守店。\n旧债到期。";
    const content = "母女守店。\n债主成了合伙人。";
    const fileId = LONG_BOOK_LINE_FILE_ID;
    const sessionId = conversation.sessionId.value;
    const batch = {
      updatedAt,
      operations: [],
      documentWrites: [
        {
          fileId,
          updatedAt,
          content,
          mode: "replace",
          expectedSha256: "a".repeat(64),
          proposalId: "proposal_fusion",
          reason: "修改债务走向"
        }
      ]
    };
    try {
      conversation.conversationRole.value = "planning";
      conversation.selectApprovalMode("auto-approve");
      conversation.overrideNextApprovalMode("request-approval");
      conversation.messages.value.push({
        id: "start",
        role: "user",
        content: "根据融梗编排，生成剧情卡提案。",
        createdAt: updatedAt
      });
      conversation.draft.value = "确认长线，整理提案";
      const sending = conversation.sendLongMessage({
        bookId,
        title: book.title,
        activeAgentId: "long",
        activeRoot: "plot_design",
        navigation: book.navigation
      });
      await vi.waitFor(() => expect(deferred.prompts).toHaveLength(1));
      deferred.resolveAccepted(0, {
        sessionId,
        runId,
        acceptedAt: updatedAt,
        runtime
      });
      await sending;
      const event = LongMutationProposalEventEnvelopeSchema.parse(
        createEnvelope(
          "long.mutation_proposal",
          {
            sessionId,
            runId,
            toolCallId: "tool_fusion",
            bookId,
            agentId: "long",
            summary: "确认的长线",
            runtime,
            bookLineBeforeText: before,
            batch
          },
          { id: "event_fusion", context: { sessionId, runId } }
        )
      );
      f.coordinator.stageLongPlotDesignEditProposal(event);
      f.coordinator.resumeRecoveredAutomaticAgentEdits();
      await f.coordinator.drain();
      const proposal = conversation.listEditProposals(runId)[0]!;
      expect(proposal).toMatchObject({
        status: "pending",
        approvalMode: "request-approval",
        title: "全书故事线",
        proposedText: content,
        additions: 1,
        deletions: 1
      });
      expect(proposal.hunks[0]?.lines).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "deletion", text: "旧债到期。" }),
          expect.objectContaining({
            type: "addition",
            text: "债主成了合伙人。"
          })
        ])
      );
      expect(f.applyOperations).not.toHaveBeenCalled();
      const review = async (decision: "accept" | "reject") => {
        await f.coordinator.reviewLongAgentEdit({
          runId,
          proposalId: proposal.id,
          decision
        });
        await f.coordinator.drain();
      };
      const current = () => conversation.getEditProposal(runId, proposal.id)!;
      await review("accept");
      expect(f.previewOperations).toHaveBeenCalledOnce();
      expect(f.applyOperations).not.toHaveBeenCalled();
      if (outcome === "reject") {
        await review("reject");
        expect(current().status).toBe("rejected");
        expect(f.applyOperations).not.toHaveBeenCalled();
      } else {
        if (outcome === "conflict")
          f.applyOperations.mockRejectedValueOnce({
            code: "long.operation.document_changed",
            message: "已手改",
            details: { fileId, actualSha256: "b".repeat(64) }
          });
        f.readDocument.mockResolvedValue({
          bookId,
          file: { id: fileId, updatedAt },
          offset: 0,
          nextOffset: null,
          content: outcome === "unverified" ? before : content
        });
        await review("accept");
        f.coordinator.resumeRecoveredAutomaticAgentEdits();
        await f.coordinator.drain();
        expect(f.applyOperations).toHaveBeenCalledOnce();
        expect(f.applyOperations).toHaveBeenCalledWith(
          expect.objectContaining({
            bookId,
            captureRestorePoint: true,
            batch: expect.objectContaining(batch)
          })
        );
        if (outcome === "conflict") {
          expect(current()).toMatchObject({
            status: "pending",
            approvalMode: "request-approval",
            staleBase: { currentSha256ByFileId: { [fileId]: "b".repeat(64) } }
          });
          expect(f.readDocument).not.toHaveBeenCalled();
        } else {
          expect(f.readDocument).toHaveBeenCalledOnce();
          expect(current().status).toBe(
            outcome === "unverified" ? "conflict" : "accepted"
          );
        }
      }
    } finally {
      await f.coordinator.dispose();
      conversation.dispose();
    }
  }
);
