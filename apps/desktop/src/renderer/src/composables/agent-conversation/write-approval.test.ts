import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, shallowRef } from "vue";
import {
  WRITE_APPROVAL_QUESTION_ID,
  type AgentUserInputRequestedPayload,
  type AgentWriteApprovalResponse
} from "@maomaoxiezuo/contracts";
import type { AgentEditProposal, ChatMessage } from "../../types/conversation";
import type { AgentUserInputController } from "./user-input";
import {
  createWriteApprovalWatcher,
  registerWriteApprovalSource,
  type WriteApprovalItem
} from "./write-approval";

const request: AgentUserInputRequestedPayload = {
  sessionId: "session",
  runId: "run",
  requestId: "run:user-input:1",
  toolCallId: "call_2",
  source: "write_approval",
  questions: [{ id: "write_approval", question: "等待审批" }],
  writeApproval: { toolCallIds: ["call_1", "call_2"] },
  runtime: { mode: "local-faux", provider: "example", model: "fixture" }
};

function proposal(
  id: string,
  toolCallId: string,
  overrides: Partial<AgentEditProposal> = {}
): AgentEditProposal {
  return {
    id,
    runId: "run",
    workspaceId: "book",
    stageId: "draft",
    documentId: id,
    title: `文档${id}`,
    summary: "改写，等待用户审阅。",
    status: "pending",
    toolCallIds: [toolCallId],
    additions: 1,
    deletions: 0,
    hunks: [],
    createdAt: "2026-11-12T00:00:00.000Z",
    updatedAt: "2026-11-12T00:00:00.000Z",
    ...overrides
  };
}

function setup(proposals: AgentEditProposal[], graceMs = 5_000) {
  const messages = ref<ChatMessage[]>([
    {
      id: "assistant",
      role: "assistant",
      content: "",
      status: "streaming",
      createdAt: "2026-11-12T00:00:00.000Z",
      runId: "run",
      editProposals: proposals
    } as ChatMessage
  ]);
  const pending = shallowRef<AgentUserInputRequestedPayload | null>(request);
  const submit = vi.fn(
    async (_answers: unknown, _report?: AgentWriteApprovalResponse) => {
      pending.value = null;
      return true;
    }
  );
  const userInput = {
    request: pending,
    submitting: ref(false),
    submit
  } as unknown as AgentUserInputController;
  const watcher = createWriteApprovalWatcher({ messages, userInput }, graceMs);
  const update = (id: string, patch: Partial<AgentEditProposal>) => {
    const message = messages.value[0]!;
    message.editProposals = message.editProposals!.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
  };
  return { watcher, submit, update, pending };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("write approval watcher", () => {
  it("reports only after every proposal of the step is settled", async () => {
    const { watcher, submit, update } = setup([
      proposal("a", "call_1", { proposedText: "可读的候选正文" }),
      proposal("b", "call_2"),
      proposal("other", "call_9")
    ]);
    expect(watcher.items.value?.map(({ key }) => key)).toEqual([
      "proposal:a",
      "proposal:b"
    ]);
    expect(watcher.items.value?.[0]?.proposal).toEqual(
      expect.objectContaining({ id: "a", proposedText: "可读的候选正文" })
    );

    update("a", { status: "accepted", userEditedText: "我的版本" });
    await nextTick();
    expect(submit).not.toHaveBeenCalled();

    update("b", { status: "error" });
    await nextTick();
    expect(submit).not.toHaveBeenCalled();

    update("b", { status: "rejected" });
    await nextTick();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]![1]).toEqual({
      items: [
        {
          title: "文档a",
          summary: "改写",
          status: "saved",
          detail: "用户修改了你的版本后再保存，以作品中的内容为准。",
          edited: true,
          editedText: "我的版本",
          toolCallIds: ["call_1"]
        },
        {
          title: "文档b",
          summary: "改写",
          status: "rejected",
          toolCallIds: ["call_2"]
        }
      ]
    });
    watcher.stop();
  });

  it("treats a queue item that disappears as rejected", async () => {
    const queue = ref<WriteApprovalItem[]>([
      { key: "long:1", state: "waiting", result: { title: "剧情结构" } }
    ]);
    const unregister = registerWriteApprovalSource(() => queue.value);
    const { watcher, submit } = setup([]);
    await nextTick();
    expect(submit).not.toHaveBeenCalled();
    queue.value = [];
    await nextTick();
    expect(submit.mock.calls[0]![1]).toEqual({
      items: [{ title: "剧情结构", status: "rejected" }]
    });
    unregister();
    watcher.stop();
  });

  it("continues with an empty report when no card ever arrives", async () => {
    vi.useFakeTimers();
    const { watcher, submit } = setup([], 1_000);
    vi.advanceTimersByTime(999);
    expect(submit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(submit.mock.calls[0]![1]).toEqual({ items: [] });
    watcher.stop();
  });

  it("rejects pending proposals and resumes with the user's revision instructions", async () => {
    const { watcher, submit, update } = setup([
      proposal("a", "call_1"),
      proposal("b", "call_2")
    ]);
    const accepted = await watcher.requestChanges(
      "把两项都改得更具体。",
      async (items) => {
        expect(items.map((item) => item.target)).toEqual([
          { kind: "edit-proposal", runId: "run", proposalId: "a" },
          { kind: "edit-proposal", runId: "run", proposalId: "b" }
        ]);
        for (const item of items) {
          if (item.target?.kind !== "edit-proposal") return false;
          update(item.target.proposalId, { status: "rejected" });
        }
        await nextTick();
        return true;
      }
    );

    expect(accepted).toBe(true);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toEqual([
      { id: WRITE_APPROVAL_QUESTION_ID, text: "把两项都改得更具体。" }
    ]);
    expect(submit.mock.calls[0]?.[1]?.items.map((item) => item.status)).toEqual(
      ["rejected", "rejected"]
    );
    watcher.stop();
  });

  it("does not resume when a revision cannot settle every pending proposal", async () => {
    const { watcher, submit, update } = setup([
      proposal("a", "call_1"),
      proposal("b", "call_2")
    ]);
    const accepted = await watcher.requestChanges("请重写。", async (items) => {
      const first = items[0];
      if (first?.target?.kind === "edit-proposal")
        update(first.target.proposalId, { status: "rejected" });
      await nextTick();
      return false;
    });

    expect(accepted).toBe(false);
    expect(submit).not.toHaveBeenCalled();
    watcher.stop();
  });

  it("does not resubmit by itself after a failed report", async () => {
    const { watcher, submit, update, pending } = setup([
      proposal("a", "call_1", { toolCallIds: ["call_1", "call_2"] })
    ]);
    submit.mockImplementationOnce(async () => {
      // A failed submission restores the request before it returns.
      pending.value = null;
      pending.value = request;
      return false;
    });
    update("a", { status: "accepted" });
    await nextTick();
    await nextTick();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(watcher.submitFailed.value).toBe(true);

    watcher.retry();
    await nextTick();
    expect(submit).toHaveBeenCalledTimes(2);
    watcher.stop();
  });
});

it("reports failed automatic writes without waiting for manual rejection", async () => {
  const { watcher, submit, update } = setup([
    proposal("a", "call_1", {
      approvalMode: "auto-approve",
      status: "accepting"
    }),
    proposal("b", "call_2", {
      approvalMode: "auto-approve",
      status: "accepted"
    })
  ]);
  expect(submit).not.toHaveBeenCalled();
  update("a", { status: "error", statusMessage: "保存失败" });
  await nextTick();
  expect(submit.mock.calls[0]?.[1]?.items.map((item) => item.status)).toEqual([
    "failed",
    "saved"
  ]);
  watcher.stop();
});

it("waits for late proposal lanes and reports missing writes as unconfirmed", async () => {
  vi.useFakeTimers();
  const queue = ref<WriteApprovalItem[]>([]);
  const unregister = registerWriteApprovalSource(() => queue.value);
  try {
    const first = setup(
      [proposal("a", "call_1", { status: "accepted" })],
      1000
    );
    expect(first.submit).not.toHaveBeenCalled();
    queue.value = [
      {
        key: "long:b",
        state: "failed",
        result: { title: "第二份文件", toolCallIds: ["call_2"] }
      }
    ];
    await nextTick();
    expect(
      first.submit.mock.calls[0]?.[1]?.items.map((item) => item.status)
    ).toEqual(["saved", "failed"]);
    first.watcher.stop();
    queue.value = [];
    const second = setup(
      [proposal("a", "call_1", { status: "accepted" })],
      1000
    );
    vi.advanceTimersByTime(1000);
    expect(second.submit.mock.calls[0]?.[1]?.omittedCount).toBe(1);
    second.watcher.stop();
  } finally {
    unregister();
  }
});
