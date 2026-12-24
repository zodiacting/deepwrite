import type {
  ContinuityStateDraft,
  ContinuityStateTaskInput,
  MaomaoxiezuoApi, ModelConfig
} from "@maomaoxiezuo/contracts/renderer";
import {
  startExtrasAgentTask,
  type ExtrasAgentTaskApi
} from "../extras/agent-runtime/extrasAgentTask";

export async function extractContinuityStateDraft(
  api: ExtrasAgentTaskApi & Pick<MaomaoxiezuoApi,"events">,
  model: ModelConfig,
  input: ContinuityStateTaskInput,signal:AbortSignal
): Promise<ContinuityStateDraft | undefined> {
  const handle = startExtrasAgentTask(
    api,
    {
      modelId: model.id,
      task: {
        agentId: "continuity-state",
        profileId: "default",
        input
      }
    }
  );
  const unsubscribe = api.events.subscribe(handle.handleEvent);
  const abort=()=>handle.dispose();
  signal.addEventListener("abort",abort,{once:true});
  if(signal.aborted) abort();
  try {
    const outcome = await handle.outcome;
    if (outcome.status !== "completed") return undefined;
    return outcome.outputs.find(
      (output): output is Extract<typeof output, { kind: "continuity-state-draft" }> =>
        output.kind === "continuity-state-draft"
    )?.draft;
  } finally {
    signal.removeEventListener("abort",abort);
    unsubscribe();
    handle.dispose();
  }
}
