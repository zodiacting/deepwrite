import { computed, onBeforeUnmount, ref, shallowRef } from "vue";
import {
  assertExtrasAgentBudget,
  type ExtrasAgentRunRequest,
  type MaomaoxiezuoApi,
  type ModelConfig,
  type PlotFusionSliceTaskInput,
  type PlotFusionTaskInput,
  type PlotFusionTurnUsage
} from "@maomaoxiezuo/contracts/renderer";
import {
  startExtrasAgentTask,
  type ExtrasAgentTaskHandle
} from "../agent-runtime/extrasAgentTask";
import { uiMessage } from "../../ui-feedback";
import { t } from "./messages";

export function report(error: unknown) {
  uiMessage.error(
    error instanceof Error && error.message ? error.message : t("failed")
  );
}
export function usePlotFusionRun(api: MaomaoxiezuoApi) {
  const handle = shallowRef<ExtrasAgentTaskHandle>();
  const live = ref({ message: "", text: "", thinking: "" });
  const usage = ref<PlotFusionTurnUsage>();
  const slicing = ref(false);
  const running = computed(() => !!handle.value);
  let disposed = false;
  const unsubscribe = api.events.subscribe((event) =>
    handle.value?.handleEvent(event)
  );
  onBeforeUnmount(() => {
    disposed = true;
    unsubscribe();
    handle.value?.dispose();
  });

  async function execute(
    request: Omit<ExtrasAgentRunRequest, "sessionId">,
    model: ModelConfig,
    onAccepted?: () => void
  ) {
    if (disposed) return;
    if (handle.value) throw new Error(t("busy"));
    const { task } = request;
    if (task.agentId !== "plot-fusion" && task.agentId !== "plot-fusion-slice")
      throw new Error(t("failed"));
    assertExtrasAgentBudget(task, model);
    const seen = new Set<string>();
    usage.value = undefined;
    live.value = {
      message: request.conversation?.message ?? "",
      text: "",
      thinking: ""
    };
    slicing.value = task.agentId === "plot-fusion-slice";
    try {
      const active = startExtrasAgentTask(api, request, {
        ...(onAccepted ? { onAccepted } : {}),
        onThinkingDelta(delta) {
          live.value.thinking += delta;
        },
        onDelta(delta) {
          live.value.text += delta;
        },
        onUsage({ observationId, usage: next }) {
          if (seen.has(observationId)) return;
          seen.add(observationId);
          const total = usage.value ?? {
            requests: 0,
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0
          };
          total.requests++;
          for (const k of [
            "inputTokens",
            "outputTokens",
            "cacheReadTokens",
            "cacheWriteTokens"
          ] as const)
            total[k] += next[k];
          usage.value = total;
        }
      });
      handle.value = active;
      const outcome = await active.outcome;
      if (outcome.status === "completed")
        return { ...outcome, runId: active.runId };
    } finally {
      handle.value = undefined;
      slicing.value = false;
    }
  }
  async function stop() {
    try {
      await handle.value?.stop();
    } catch (error) {
      report(error);
    }
  }
  async function chat(
    input: PlotFusionTaskInput,
    message: string,
    model: ModelConfig,
    thinkingLevel: string,
    temperature?: number,
    onAccepted?: () => void
  ) {
    return execute(
      {
        modelId: model.id,
        thinkingLevel,
        ...(temperature !== undefined ? { temperature } : {}),
        task: { agentId: "plot-fusion", profileId: "default", input },
        conversation: { message }
      },
      model,
      onAccepted
    );
  }
  async function slice(input: PlotFusionSliceTaskInput, model: ModelConfig) {
    const result = await execute(
      {
        modelId: model.id,
        task: { agentId: "plot-fusion-slice", profileId: "default", input }
      },
      model
    );
    if (!result) return;
    const output = result.outputs.at(-1);
    if (output?.kind !== "plot-fusion-slice") throw new Error(t("badSlice"));
    const c = output.truncated
      ? { ...output.catalog, truncated: true }
      : output.catalog;
    if (
      c.sourceId !== input.sourceId ||
      c.revision !== input.revision ||
      c.startChapterIndex !== input.startChapterIndex ||
      c.endChapterIndex !== input.endChapterIndex
    )
      throw new Error(t("badSlice"));
    return api.plotFusion!.saveSlices(c);
  }
  return { live, usage, running, slicing, stop, chat, slice };
}
