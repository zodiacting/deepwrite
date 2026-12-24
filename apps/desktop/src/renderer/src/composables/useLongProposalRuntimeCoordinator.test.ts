import { ref } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LongWorkspaceProposalItem } from "./useLongWorkspaceProposals";

const state = vi.hoisted(() => ({
  items: [] as LongWorkspaceProposalItem[],
  approve: vi.fn(async (_bookId: string, eventId: string) => {
    state.items = state.items.map((item) =>
      item.event.id === eventId ? { ...item, status: "accepted" } : item
    );
  }),
  reject: vi.fn(),
  retryPreview: vi.fn(),
  dispose: vi.fn()
}));

vi.mock("./useLazyLongWorkspaceProposals", () => ({
  useLazyLongWorkspaceProposals: () => ({
    queues: ref({}),
    itemsForBook: () => state.items,
    approve: state.approve,
    reject: state.reject,
    retryPreview: state.retryPreview,
    dispose: state.dispose,
    activateBook: vi.fn(),
    discardBook: vi.fn(),
    quarantineSession: vi.fn()
  })
}));
vi.mock("./agent-conversation/write-approval", () => ({
  clipWriteApprovalTitle: (value: string) => value,
  registerWriteApprovalSource: () => vi.fn()
}));

import { useLongProposalRuntimeCoordinator } from "./useLongProposalRuntimeCoordinator";

function proposal(): LongWorkspaceProposalItem {
  return {
    event: {
      id: "proposal-1",
      type: "long.mutation_proposal",
      payload: {
        bookId: "book-1",
        sessionId: "session-1",
        runId: "run-1",
        summary: "更新全书大纲"
      }
    } as LongWorkspaceProposalItem["event"],
    approvalMode: "request-approval",
    status: "ready"
  };
}

function coordinator() {
  const activeBookId = ref<string | null>("book-1");
  const conversation = {
    sessionId: ref("session-1"),
    conversationRole: ref("planning"),
    acceptsRunEvent: vi.fn(() => true),
    approvalModeForRun: vi.fn(() => "request-approval")
  };
  const navigateToAcceptedProposal = vi.fn(async () => true);
  const controller = useLongProposalRuntimeCoordinator({
    state: {
      activeBookId,
      activeBookSummary: ref(null),
      workspaceIndex: ref(null),
      proposalApprovalPending: ref(false)
    },
    api: () => undefined,
    conversations: {
      byKey: new Map([["long:book-1:session-1", conversation]]),
      remove: vi.fn(),
      active: () => conversation
    } as never,
    workspace: {
      saveActiveEditorChanges: vi.fn(async () => true),
      refreshActiveWorkspace: vi.fn(async () => true),
      refreshBookList: vi.fn(async () => undefined)
    },
    removeAgentRunPreferences: vi.fn(),
    navigateToAcceptedProposal,
    notifications: {
      error: vi.fn(),
      info: vi.fn(),
      success: vi.fn(),
      warning: vi.fn()
    }
  });
  return { controller, navigateToAcceptedProposal };
}

describe("long proposal approval navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.items = [proposal()];
  });

  it("opens the saved target after a planning proposal is accepted", async () => {
    const { controller, navigateToAcceptedProposal } = coordinator();
    await controller.approveProposal("proposal-1");
    expect(state.approve).toHaveBeenCalledWith("book-1", "proposal-1");
    expect(navigateToAcceptedProposal).toHaveBeenCalledWith(
      expect.objectContaining({ status: "accepted" })
    );
    controller.dispose();
  });

  it("does not navigate when the proposal was not actually accepted", async () => {
    state.approve.mockImplementationOnce(async () => undefined);
    const { controller, navigateToAcceptedProposal } = coordinator();
    await controller.approveProposal("proposal-1");
    expect(navigateToAcceptedProposal).not.toHaveBeenCalled();
    controller.dispose();
  });
});
