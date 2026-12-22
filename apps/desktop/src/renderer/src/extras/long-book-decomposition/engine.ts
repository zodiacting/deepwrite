import { computed, ref, shallowRef, watch } from "vue";
import {
  readyDecompositionUnitIds,
  assertExtrasAgentBudget,
  decompositionInputBudget,
  type MaomaoxiezuoApi,
  type LongBookDecompositionJob,
  type ModelConfig,
  type SystemEventEnvelope
} from "@maomaoxiezuo/contracts/renderer";
import type { ExtrasAgentTaskHandle } from "../agent-runtime/extrasAgentTask";
import { createSubagentRunTracker } from "../agent-runtime/subagentRunTracker";
import { createDecompositionModelCapacities } from "./model-capacity";
import {
  decompositionFailureMessage as failureMessage,
  startDecompositionPackage
} from "./package-runner";

/** The page can unmount; this controller belongs to the workspace feature host. */
export function createDecompositionEngine(
  api: () => MaomaoxiezuoApi,
  models: () => readonly ModelConfig[]
) {
  const modelCapacities = createDecompositionModelCapacities(api);
  const job = shallowRef<LongBookDecompositionJob | null>(null);
  const running = ref(false);
  const error = ref<string | null>(null);
  const waitingForSlot = ref(false);
  let wakeSlot: (() => void) | undefined;
  // Children of the latest packages: who runs, who waits, what they did.
  const subtasks = createSubagentRunTracker();
  // Another task's board is not this one's; a running package keeps its own.
  const stopSubtaskReset = watch(
    () => job.value?.id,
    () => {
      if (!running.value) subtasks.reset();
    }
  );
  let handle: ExtrasAgentTaskHandle | undefined;
  let generation = 0;
  let refreshSequence = 0;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  let refreshing = false;
  let refreshPending = false;
  function reportBlockedUnit() {
    const blocked = Object.values(job.value?.units ?? {}).find(
      (unit) => ["conflict", "failed"].includes(unit.status) && unit.lastError
    );
    if (blocked?.lastError) error.value = blocked.lastError;
  }
  async function refresh() {
    const id = job.value?.id;
    const sequence = ++refreshSequence;
    if (!id) return;
    const latest = await api().longBookDecomposition.getJob(id);
    if (job.value?.id === id && sequence === refreshSequence) {
      job.value = latest;
      reportBlockedUnit();
    }
  }
  function queueRefresh() {
    refreshPending = true;
    if (refreshTimer || refreshing) return;
    refreshTimer = setTimeout(async () => {
      refreshTimer = undefined;
      refreshPending = false;
      refreshing = true;
      try {
        await refresh();
      } catch {
        /* The package boundary reports persistent errors. */
      } finally {
        refreshing = false;
        if (refreshPending) queueRefresh();
      }
    }, 400);
  }
  async function control(
    action: Parameters<
      MaomaoxiezuoApi["longBookDecomposition"]["control"]
    >[0]["action"],
    unitId?: string,
    conflictChoice?: "keep-user" | "regenerate"
  ) {
    if (!job.value) return;
    refreshSequence++;
    job.value = await api().longBookDecomposition.control({
      jobId: job.value.id,
      action,
      ...(unitId ? { unitId } : {}),
      ...(conflictChoice ? { conflictChoice } : {})
    });
    reportBlockedUnit();
  }
  type RemoteState = {
    running: boolean;
    waiting?: boolean;
    error?: string;
    packages?: typeof subtasks.packages.value;
    parent?: typeof subtasks.parent.value;
  };
  function remoteCommand() {
    return (
      api()
        .longBookDecomposition as MaomaoxiezuoApi["longBookDecomposition"] & {
        background?: (input: {
          jobId: string;
          action: "start" | "status" | "stop";
        }) => Promise<RemoteState>;
      }
    ).background;
  }
  // A web page only observes the account worker. Navigating away must not
  // release its package or send another model request on reconnection.
  let poll: ReturnType<typeof setTimeout> | undefined;
  let releasePoll: (() => void) | undefined;
  async function observe(action: "start" | "status") {
    const remote = remoteCommand();
    if (!remote || !job.value || running.value) return;
    const jobId = job.value.id;
    const epoch = ++generation;
    running.value = true;
    error.value = null;
    try {
      while (epoch === generation && job.value?.id === jobId) {
        const state = await remote({ jobId, action });
        if (epoch !== generation || job.value?.id !== jobId) return;
        action = "status";
        if (state.parent) subtasks.parent.value = state.parent;
        if (state.packages) subtasks.packages.value = state.packages;
        waitingForSlot.value = Boolean(state.waiting);
        await refresh();
        if (!state.running) {
          if (state.error) error.value = state.error;
          return;
        }
        if (epoch !== generation) return;
        await new Promise<void>((resolve) => {
          releasePoll = resolve;
          poll = setTimeout(resolve, 1400);
        });
      }
    } catch (cause) {
      if (epoch === generation) error.value = failureMessage(cause);
    } finally {
      if (epoch === generation) {
        running.value = false;
        waitingForSlot.value = false;
      }
    }
  }
  function cancelObservation() {
    if (poll) clearTimeout(poll);
    releasePoll?.();
    releasePoll = undefined;
    poll = undefined;
  }
  async function run() {
    if (running.value || !job.value) return;
    if (remoteCommand()) return observe("start");
    running.value = true;
    error.value = null;
    const epoch = ++generation;
    try {
      await control("resume");
      while (epoch === generation && job.value && job.value.phase !== "done") {
        const current: LongBookDecompositionJob = job.value;
        if (current.phase === "registry_review") break;
        const unitIds = readyDecompositionUnitIds(current);
        if (!unitIds.length) {
          const previous: LongBookDecompositionJob["phase"] = current.phase;
          await control("advance");
          if (
            job.value?.phase === previous &&
            !readyDecompositionUnitIds(job.value).length
          )
            break;
          continue;
        }
        const phase = current.phase as
          "read" | "registry" | "integrate" | "review";
        const chosen =
          phase === "read"
            ? current.models.reading
            : current.models.integration;
        const model = models().find(({ id }) => id === chosen.modelId);
        if (!model) throw new Error("请选择可用的拆解模型。");
        const modelCapacity = await modelCapacities.resolve(model);
        if (epoch !== generation) break;
        assertExtrasAgentBudget(
          {
            agentId: "long-book-decomposition",
            profile: current.profile,
            input: {
              jobId: current.id,
              phase,
              unitIds,
              outputVersion: current.outputVersion,
              mode: current.mode,
              attemptId: "ldattempt_preflight",
              modelId: chosen.modelId,
              thinkingLevel: chosen.thinkingLevel,
              units: current.units,
              inputBudget: decompositionInputBudget(
                chosen,
                current.profile.systemPrompt.length
              ),
              contextWindow: chosen.contextWindow,
              ...(chosen.maxTokens ? { maxTokens: chosen.maxTokens } : {})
            }
          },
          modelCapacity
        );
        const pkg = startDecompositionPackage(
          api(),
          current,
          phase,
          unitIds,
          subtasks,
          {
            onAccepted: (acceptedJob) => {
              const sequence = ++refreshSequence;
              // Claimed units show as running now, not after the first save.
              acceptedJob.then(
                (latest) => {
                  if (
                    job.value?.id === latest.id &&
                    sequence === refreshSequence
                  )
                    job.value = latest;
                },
                () => undefined
              );
            },
            onOutput: () => {
              queueRefresh();
            }
          }
        );
        handle = pkg.handle;
        const { failure, capacity, quota } = await pkg.outcome;
        if (epoch !== generation) break;
        if (quota) {
          error.value = failure ?? null;
          refreshSequence++;
          job.value = await api().longBookDecomposition.control({
            jobId: current.id,
            action: "stop",
            ...(failure ? { error: failure.slice(0, 2000) } : {})
          });
          break;
        }
        if (capacity && epoch === generation) {
          waitingForSlot.value = true;
          await new Promise<void>((resolve) => {
            const timer = setTimeout(() => {
              wakeSlot = undefined;
              resolve();
            }, 5000);
            wakeSlot = () => {
              clearTimeout(timer);
              wakeSlot = undefined;
              resolve();
            };
          });
          waitingForSlot.value = false;
          handle = undefined;
          if (epoch !== generation) break;
          await refresh();
          continue;
        }
        const snapshot = await pkg.claimedJob();
        const attemptId =
          snapshot &&
          unitIds.map((id) => snapshot.units[id]?.attemptId).find(Boolean);
        if (epoch !== generation) break;
        if (attemptId)
          job.value = await api().longBookDecomposition.control({
            jobId: current.id,
            action: "finish-package",
            attemptId,
            ...(failure ? { error: failure, failed: true } : {})
          });
        else await refresh();
        reportBlockedUnit();
        handle = undefined;
        if (job.value?.status === "failed") break;
        // Core pauses once usage passes the accepted limit; continuing is
        // the user's call.
        if (job.value?.status === "stopped") {
          if (job.value.lastError) error.value = job.value.lastError;
          break;
        }
        if (failure && !attemptId) throw new Error(failure);
      }
    } catch (cause) {
      error.value = failureMessage(cause);
    } finally {
      handle = undefined;
      running.value = false;
    }
  }
  return {
    job,
    error,
    subtasks,
    waitingForSlot,
    modelCapacity: modelCapacities.peek,
    resolveModelCapacity: modelCapacities.resolve,
    isBusy: computed(() => running.value),
    refresh,
    control,
    run,
    reconnect() {
      if (remoteCommand()) void observe("status");
    },
    async stop() {
      const remote = remoteCommand();
      if (remote && job.value) {
        await remote({ jobId: job.value.id, action: "stop" });
        generation++;
        cancelObservation();
        running.value = false;
        waitingForSlot.value = false;
        await refresh();
        return;
      }
      generation++;
      wakeSlot?.();
      waitingForSlot.value = false;
      await handle?.stop();
      await control("stop");
      running.value = false;
    },
    handleEvent(event: SystemEventEnvelope) {
      if (
        event.type === "agent.message_completed" ||
        event.type === "agent.error"
      )
        wakeSlot?.();
      handle?.handleEvent(event);
    },
    dispose() {
      cancelObservation();
      stopSubtaskReset();
      subtasks.dispose();
      modelCapacities.dispose();
      generation++;
      refreshSequence++;
      refreshPending = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = undefined;
      wakeSlot?.();
      waitingForSlot.value = false;
      handle?.dispose();
      handle = undefined;
      running.value = false;
    }
  };
}
