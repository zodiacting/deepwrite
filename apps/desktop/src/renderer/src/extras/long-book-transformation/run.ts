import { ref } from "vue";
import type {
  MaomaoxiezuoApi,
  SystemEventEnvelope,
  TransformationJob
} from "@maomaoxiezuo/contracts/renderer";
import {
  startExtrasAgentTask,
  type ExtrasAgentTaskHandle
} from "../agent-runtime/extrasAgentTask";
import { transformationT as t } from "./labels";

/** One serial durable unit at a time. Main authorizes and Core saves its output. */
export function createTransformationRun(options: {
  api(): MaomaoxiezuoApi;
  current(): TransformationJob | null;
  update(job: TransformationJob): void;
}) {
  const running = ref(false);
  const stopping = ref(false);
  const activeUnitId = ref("");
  let task: ExtrasAgentTaskHandle | null = null;
  let epoch = 0;
  let disposed = false;
  type Mode = "start" | "stop" | "status";
  type State = { running: boolean; unitId?: string; error?: string };
  function background() {
    return (
      options.api()
        .longBookTransformation as MaomaoxiezuoApi["longBookTransformation"] & {
        background?: (request: {
          jobId: string;
          action: Mode;
        }) => Promise<State>;
      }
    ).background;
  }
  let wake: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function endObservation() {
    if (timer) clearTimeout(timer);
    wake?.();
    timer = undefined;
    wake = undefined;
  }
  async function start(action: "status" | "start" = "start") {
    const selected = options.current();
    if (running.value || disposed || !selected) return;
    const remote = background();
    if (action === "status" && !remote) return;
    const jobId = selected.id;
    const thisEpoch = ++epoch;
    running.value = true;
    stopping.value = false;
    try {
      if (remote) {
        while (!disposed && thisEpoch === epoch && !stopping.value) {
          const state = await remote({ jobId, action });
          if (disposed || thisEpoch !== epoch || stopping.value) break;
          action = "status";
          activeUnitId.value = state.unitId ?? "";
          const latest = await options
            .api()
            .longBookTransformation.get({ jobId });
          if (disposed || thisEpoch !== epoch || stopping.value) break;
          options.update(latest);
          if (state.error) throw new Error(state.error);
          if (!state.running) break;
          await new Promise<void>((resolve) => {
            wake = resolve;
            timer = setTimeout(resolve, 1400);
          });
        }
        return;
      }
      let job = selected;
      if (job.status === "stopped" || job.status === "failed") {
        const resumed = await options.api().longBookTransformation.control({
          jobId,
          action: "resume"
        });
        if (resumed) job = resumed;
      }
      while (!disposed && thisEpoch === epoch && !stopping.value) {
        job = await options.api().longBookTransformation.get({ jobId });
        if (disposed || thisEpoch !== epoch || stopping.value) break;
        options.update(job);
        if (
          job.phase === "plan_review" ||
          job.phase === "completed" ||
          !job.nextUnitId ||
          job.units.some(({ status }) => status === "conflict")
        )
          break;
        activeUnitId.value = job.nextUnitId;
        const beforeRevision = job.revision;
        task = startExtrasAgentTask(options.api(), {
          modelId: job.modelId,
          thinkingLevel: job.thinkingLevel,
          task: {
            agentId: "long-book-transformation",
            profileId: job.profileId,
            input: { jobId, unitId: job.nextUnitId }
          }
        });
        const outcome = await task.outcome;
        task = null;
        if (disposed || thisEpoch !== epoch || stopping.value) break;
        job = await options.api().longBookTransformation.get({ jobId });
        if (disposed || thisEpoch !== epoch || stopping.value) break;
        options.update(job);
        if (outcome.status === "stopped") break;
        if (
          job.revision === beforeRevision ||
          job.units.some(
            (unit) => unit.id === activeUnitId.value && unit.status !== "done"
          )
        )
          throw new Error(job.lastError || t("noOutput"));
      }
    } finally {
      if (thisEpoch === epoch) {
        task = null;
        running.value = false;
        stopping.value = false;
        activeUnitId.value = "";
      }
    }
  }
  return {
    running,
    stopping,
    activeUnitId,
    start,
    async stop() {
      const job = options.current();
      if (!job || stopping.value) return;
      stopping.value = true;
      try {
        const remote = background();
        if (remote) {
          await remote({ jobId: job.id, action: "stop" });
          endObservation();
          const next = await options
            .api()
            .longBookTransformation.get({ jobId: job.id });
          if (!disposed) options.update(next);
          return;
        }
        await task?.stop();
        const next = await options.api().longBookTransformation.control({
          jobId: job.id,
          action: "stop"
        });
        if (next && !disposed) options.update(next);
      } finally {
        stopping.value = false;
      }
    },
    handleEvent(event: SystemEventEnvelope) {
      task?.handleEvent(event);
    },
    dispose() {
      disposed = true;
      epoch++;
      endObservation();
      const current = options.current();
      task?.dispose();
      task = null;
      if (running.value && current && !background())
        void options
          .api()
          .longBookTransformation.control({
            jobId: current.id,
            action: "stop"
          })
          .catch(() => undefined);
      running.value = false;
      stopping.value = false;
      activeUnitId.value = "";
    }
  };
}
