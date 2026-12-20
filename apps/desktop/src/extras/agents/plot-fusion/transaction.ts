import {
  SystemEventEnvelopeSchema,
  type SystemEventEnvelope,
  type AgentUsageObservedPayload,
  type PlotFusionTurnUsage
} from "@maomaoxiezuo/contracts";
import type { PendingTurn } from "./task-resolution";

export class PlotFusionTransaction {
  private seen = new Set<string>();
  private usage: PlotFusionTurnUsage = {
    requests: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0
  };
  private settled = false;
  committing?: Promise<void>;
  constructor(private pending: PendingTurn) {}
  observe({ observationId, usage }: AgentUsageObservedPayload) {
    if (this.settled || this.seen.has(observationId)) return;
    this.seen.add(observationId);
    this.usage.requests++;
    for (const field of [
      "inputTokens",
      "outputTokens",
      "cacheReadTokens",
      "cacheWriteTokens"
    ] as const)
      this.usage[field] += usage[field];
  }
  finish(
    event: Extract<
      SystemEventEnvelope,
      { type: "agent.message_completed" | "agent.error" }
    >,
    deliver: Deliver
  ) {
    if (this.settled) return;
    this.settled = true;
    if (
      event.type === "agent.error" ||
      event.payload.stopReason === "aborted" ||
      !event.payload.content.trim()
    ) {
      deliver(event);
      return;
    }
    const { store, sessionId, expected, turn, reset, profilePromptHash } =
      this.pending;
    const { content, runId, runtime } = event.payload;
    this.committing = store
      .commitTurn(
        sessionId,
        { ...turn, runId, assistantContent: content, usage: this.usage },
        expected,
        reset,
        profilePromptHash,
        this.pending.accountEpoch
      )
      .then(
        () => deliver(event),
        () =>
          deliver(
            SystemEventEnvelopeSchema.parse({
              ...event,
              type: "agent.error",
              payload: {
                runId,
                sessionId,
                runtime,
                code: "plot_fusion.commit_failed",
                message: "融梗回复未能保存，请重新载入会话后重试。"
              }
            })
          )
      );
  }
}
interface Run {
  sessionId: string;
  correlationId: string;
  accepted: boolean;
  plotFusion?: PlotFusionTransaction;
}
type LifecycleEvent = Extract<
  SystemEventEnvelope,
  {
    type:
      | "agent.message_completed"
      | "agent.error"
      | "agent.run_drained"
      | "agent.usage_observed";
  }
>;
type Deliver = (event: SystemEventEnvelope) => void;
// A utility may emit before its acceptance reply. Buffer only that request's
// lifecycle events; never commit until Main has verified the accepted run ID.
const starting = new WeakMap<
  object,
  Map<
    string,
    { sessionId: string; queued: LifecycleEvent[]; deliver?: Deliver }
  >
>();
export function awaitFusionAcceptance(
  runs: ReadonlyMap<string, Run>,
  sessionId: string,
  correlationId: string
) {
  const gates = starting.get(runs) ?? new Map();
  starting.set(runs, gates);
  if (gates.has(correlationId)) throw new Error("重复的融梗请求。");
  const gate: {
    sessionId: string;
    queued: LifecycleEvent[];
    deliver?: Deliver;
  } = { sessionId, queued: [] };
  gates.set(correlationId, gate);
  return () => {
    gates.delete(correlationId);
    for (const event of gate.queued) {
      if (!gate.deliver) continue;
      const run = runs.get(event.payload.runId);
      if (
        event.type === "agent.run_drained" ||
        (run?.plotFusion && run.correlationId === correlationId)
      )
        dispatchFusionEvent(runs, event, gate.deliver);
    }
  };
}
export function dispatchFusionEvent(
  runs: ReadonlyMap<string, Run>,
  event: SystemEventEnvelope,
  deliver: Deliver
): void {
  if (
    event.type !== "agent.message_completed" &&
    event.type !== "agent.error" &&
    event.type !== "agent.run_drained" &&
    event.type !== "agent.usage_observed"
  )
    return deliver(event);
  const { sessionId, runId } = event.payload;
  const gate = starting.get(runs)?.get(event.context.correlationId);
  if (gate?.sessionId === sessionId) {
    gate.queued.push(event);
    gate.deliver = deliver;
    return;
  }
  const run = runs.get(runId),
    transaction = run?.plotFusion;
  if (!run || !transaction) return deliver(event);
  if (
    run.sessionId !== sessionId ||
    run.correlationId !== event.context.correlationId
  )
    return;
  if (event.type === "agent.run_drained") {
    if (transaction.committing) {
      void transaction.committing.then(() => deliver(event));
      return;
    }
    return deliver(event);
  }
  if (event.type === "agent.usage_observed") {
    transaction.observe(event.payload);
    return deliver(event);
  }
  run.accepted = false;
  transaction.finish(event, deliver);
}
