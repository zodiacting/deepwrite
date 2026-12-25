import { PROPOSAL_EVENT_TYPES } from "./kernel/write-approval-gate";
import type { AgentRunKernel } from "./kernel/run-kernel";
import type { AgentRunInput, AgentRuntimeEvent } from "./runtime-types";
import {
  planWorkspaceRun,
  type WorkspaceRunPlanOptions
} from "./workspace-run-plan";
import { otherWritingRole, type WritingTransfer } from "./writing-handoff";

function receivingInput(
  input: AgentRunInput,
  transfer: WritingTransfer
): AgentRunInput {
  const {
    conversationCheckpoint: _checkpoint,
    conversationHistory: _source,
    contextCompaction: _manual,
    proposalSettlements: _settlements,
    writingHandoffHistory,
    bookPlotFusionRun,
    ...current
  } = input;
  const prefix = bookPlotFusionRun?.handoffPrefix;
  return {
    ...current,
    conversationRole: transfer.role,
    conversationHistory: transfer.continuePrevious
      ? (writingHandoffHistory ?? [])
      : [],
    conversationHistoryMode: "replace",
    writeApprovalMode: "request-approval",
    ...(bookPlotFusionRun
      ? {
          bookPlotFusionRun: prefix
            ? { ...bookPlotFusionRun, ...prefix, corpusMode: "base" }
            : bookPlotFusionRun
        }
      : {})
  };
}

/** One public run (and approval owner), at most one independent receiving agent. */
export async function* runWritingWorkspace(
  kernel: Pick<AgentRunKernel, "run">,
  input: AgentRunInput,
  options: WorkspaceRunPlanOptions
): AsyncIterable<AgentRuntimeEvent> {
  const role = otherWritingRole(input);
  if (!role) {
    yield* kernel.run(planWorkspaceRun(input, options));
    return;
  }
  let pending: WritingTransfer | undefined;
  let receipt:
    Extract<AgentRuntimeEvent, { type: "agent.tool_completed" }> | undefined;
  let completed = false;
  let changedWorkspace = false;
  let proposed = false;
  const plan = planWorkspaceRun(input, {
    ...options,
    offerTransfer: {
      role,
      request(transfer) {
        if (proposed)
          throw new Error("本轮已有修改提案，请先完成当前交付，不再交接。");
        if (changedWorkspace || pending)
          throw new Error("本轮已经交接，不能再次转交。");
        pending = transfer;
      }
    }
  });
  for await (const event of kernel.run(plan)) {
    if (PROPOSAL_EVENT_TYPES.has(event.type)) proposed = true;
    if (event.type === "agent.tool_completed" && !event.payload.isError) {
      if (event.payload.toolName === "open_adaptation_workspace")
        changedWorkspace = true;
      if (
        pending &&
        pending.callId === event.payload.toolCallId &&
        event.payload.toolName === `handoff_to_${role}`
      ) {
        receipt = event;
        continue;
      }
    }
    if (
      receipt &&
      (event.type === "agent.turn_started" ||
        event.type === "agent.steering_delivered" ||
        event.type === "agent.error")
    ) {
      yield {
        ...receipt,
        payload: {
          ...receipt.payload,
          isError: true,
          resultSummary: "本轮交接已取消。"
        }
      };
      receipt = undefined;
      pending = undefined;
    }
    if (receipt && event.type === "agent.completed") {
      completed = true;
      continue;
    }
    yield event;
  }
  if (!completed || !receipt || !pending) return;
  if (!input.signal?.aborted && !changedWorkspace) yield receipt;
  if (input.signal?.aborted || changedWorkspace) {
    yield {
      type: "agent.error",
      runId: input.runId,
      sessionId: input.sessionId,
      payload: {
        code: "pi_agent.aborted",
        message: "本轮交接已取消。",
        runtime: receipt.payload.runtime
      }
    };
    return;
  }
  // Rebuild from the original authorized workspace, not the first role's filtered view.
  const receiver = planWorkspaceRun(receivingInput(input, pending), {
    ...options,
    receivedTask: pending.task
  });
  delete receiver.agentKey;
  for await (const event of kernel.run(receiver)) {
    // This checkpoint describes a private context, not the visible source transcript.
    if (event.type !== "agent.context_compaction") yield event;
  }
}
