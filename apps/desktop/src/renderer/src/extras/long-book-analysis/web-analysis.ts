import { ref, shallowRef } from "vue";
import type {
  LongBookAnalysisPreset,
  LongBookAnalysisResult,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import type {
  LongBookAnalysisBatch,
  LongBookAnalysisStartInput
} from "./useLongBookAnalysis";
import type { AnalysisProcessEntry } from "../analysis-ui/analysis-process";
import type { PresetRunStatus } from "../analysis-ui/preset-runner";
interface Snapshot {
  id: string;
  sourceId: string;
  revision: number;
  range: LongBookAnalysisStartInput;
  items: {
    preset: Omit<LongBookAnalysisPreset, "systemPrompt">;
    status: PresetRunStatus | "queued";
    error?: string;
    result?: LongBookAnalysisResult;
    entries?: AnalysisProcessEntry[];
    progress?: string;
    activity?: string;
    live?: string;
  }[];
}
type Command = (input: Record<string, unknown>) => Promise<Snapshot | null>;
export function analysisCommand(api: MaomaoxiezuoApi) {
  return (api.longBookAnalysis as { background?: Command } | undefined)
    ?.background;
}
// The server owns the batch and controls its concurrency. Each observer below
// only displays one item. A new page can attach without starting it again.
export function observeAnalysis(
  command: Command,
  batch: LongBookAnalysisBatch,
  snapshot: Snapshot,
  context: string
) {
  let timer: ReturnType<typeof setTimeout> | undefined,
    closed = 0,
    ticket = 0;
  const rows = snapshot.items.map(({ preset }) => {
    const status = ref<PresetRunStatus>("idle");
    const result = shallowRef<LongBookAnalysisResult | null>(null);
    const entries = shallowRef<AnalysisProcessEntry[]>([]);
    const activity = ref(""),
      liveOutput = ref(""),
      error = ref<string | null>(null),
      progressText = ref("");
    return {
      preset: { ...preset, systemPrompt: "" },
      runner: {
        status,
        result,
        entries,
        activity,
        liveOutput,
        error,
        progressText,
        errorCode: () => undefined,
        start() {
          status.value = "running";
        },
        retry() {
          status.value = "running";
          void update("retry", preset.id);
        },
        async stop() {
          status.value = "stopping";
          await update("stop", preset.id);
        },
        handleEvent() {},
        dispose() {
          if (++closed === rows.length) clearTimeout(timer);
        }
      }
    };
  });
  function apply(data: Snapshot) {
    if (closed || data.id !== snapshot.id) return;
    for (const { preset, runner } of rows) {
      const item = data.items.find((i) => i.preset.id === preset.id);
      if (!item) continue;
      runner.entries.value = item.entries ?? [];
      runner.liveOutput.value = item.live ?? "";
      runner.activity.value = item.activity ?? "";
      runner.progressText.value = item.progress ?? "";
      runner.error.value = item.error ?? null;
      runner.result.value = item.result ?? null;
      runner.status.value = item.status === "queued" ? "running" : item.status;
    }
    if (
      rows.some(({ runner }) =>
        ["running", "stopping"].includes(runner.status.value)
      )
    )
      timer = setTimeout(() => void update("status"), 1500);
  }
  async function update(action: string, presetId?: string) {
    clearTimeout(timer);
    const seq = ++ticket;
    try {
      const data = await command({ action, id: snapshot.id, presetId });
      if (closed || seq !== ticket) return;
      if (!data || data.id !== snapshot.id)
        throw new Error("任务已更新，请重新打开分析。");
      apply(data);
    } catch (cause) {
      if (closed || seq !== ticket) return;
      for (const { runner } of rows)
        if (["running", "stopping"].includes(runner.status.value)) {
          runner.error.value =
            cause instanceof Error ? cause.message : "读取任务失败";
          runner.status.value = "error";
        }
    }
  }
  batch.start(rows, context);
  apply(snapshot);
}
