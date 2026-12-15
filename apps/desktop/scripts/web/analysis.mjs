import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { effectScope, watch } from "vue";

// Keep a single reviewable analysis per account. A reboot never reissues paid work.
export function backgroundAnalysis(api, directory) {
  const path = join(directory, "last-analysis.json");
  let state,
    preparing = false;
  function snapshot() {
    if (!state) {
      let saved;
      try {
        saved = JSON.parse(readFileSync(path, "utf8"));
      } catch (e) {
        if (e.code === "ENOENT") return null;
        throw e;
      }
      for (const item of saved.items)
        if (item.status !== "completed") {
          item.status = "error";
          item.error = "分析已中断，请检查已完成的结果再重新发起。";
        }
      return saved;
    }
    const { id, sourceId, revision, range, controller } = state;
    return {
      id,
      sourceId,
      revision,
      range,
      items: controller.batch.items.value.map(
        ({ preset, runner, state: status, failure }) => ({
          preset: {
            id: preset.id,
            name: preset.name,
            description: preset.description,
            output: preset.output,
            builtin: preset.builtin
          },
          status,
          result: runner.result.value,
          error: failure || runner.error.value,
          activity: runner.activity.value,
          progress: runner.progressText?.value,
          live: runner.liveOutput.value,
          entries: runner.entries.value.slice(-30)
        })
      )
    };
  }
  function save() {
    const data = snapshot();
    // Final/partial results only. Never persist source excerpts from transient progress logs.
    data.items = data.items.map(({ preset, status, result, error }) => ({
      preset,
      status,
      result,
      error
    }));
    writeFileSync(path + ".tmp", JSON.stringify(data), { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
  function dispose() {
    state?.controller.dispose();
    state?.scope.stop();
    state = undefined;
  }
  async function command(input) {
    const { action, id } = input;
    if (action === "status") return snapshot();
    if (preparing) throw new Error("正在准备分析，请稍后再试。");
    if (action === "clear") {
      if (snapshot()?.id !== id || state?.controller.isBusy.value) return false;
      dispose();
      rmSync(path, { force: true });
      return true;
    }
    if (action === "start") {
      if (state?.controller.isBusy.value)
        throw new Error("已有分析正在进行，请先查看或停止。");
      const { sourceId, revision } = input;
      const { startOrder, endOrder, presetIds, modelId, thinkingLevel } =
        input.range ?? {};
      const range = { startOrder, endOrder, presetIds, modelId, thinkingLevel };
      if (
        typeof sourceId !== "string" ||
        !Number.isSafeInteger(revision) ||
        !Array.isArray(range?.presetIds) ||
        !range.presetIds.length ||
        range.presetIds.length > 6 ||
        new Set(range.presetIds).size !== range.presetIds.length ||
        !Number.isSafeInteger(range.startOrder) ||
        !Number.isSafeInteger(range.endOrder) ||
        range.startOrder < 1 ||
        range.endOrder < range.startOrder ||
        typeof range.modelId !== "string" ||
        range.modelId.length > 256 ||
        (thinkingLevel !== undefined &&
          (typeof thinkingLevel !== "string" || thinkingLevel.length > 32))
      )
        throw new Error("分析参数无效");
      preparing = true;
      const scope = effectScope();
      let controller;
      try {
        const [{ useLongBookAnalysis }, models] = await Promise.all([
          import("../../src/renderer/src/extras/long-book-analysis/useLongBookAnalysis.ts"),
          api.models.list()
        ]);
        controller = scope.run(() => useLongBookAnalysis({ api: () => api }));
        controller.setConfiguredModels(
          models.models.filter((m) => m.enabled !== false)
        );
        await Promise.all([
          controller.loadPresets(),
          controller.loadSavedSource(sourceId)
        ]);
        if (
          controller.source.value?.revision !== revision ||
          controller.source.value?.id !== sourceId ||
          range.endOrder > controller.source.value.chapters.length ||
          !range.presetIds.every((id) =>
            controller.presets.value.some((p) => p.id === id)
          )
        )
          throw new Error("原著或预设已更新，请重新加载。");
        const old = state;
        state = {
          id: randomUUID(),
          sourceId,
          revision,
          range,
          controller,
          scope
        };
        try {
          if (!(await controller.start(range))) throw new Error("启动分析失败");
        } catch (error) {
          state = old;
          throw error;
        }
        old?.controller.dispose();
        old?.scope.stop();
        scope.run(() =>
          watch(
            () => controller.batch.items.value.map((item) => item.state),
            () => {
              if (state?.controller === controller) {
                try {
                  save();
                } catch {
                  console.warn("Analysis checkpoint unavailable");
                }
              }
            },
            { immediate: true }
          )
        );
      } catch (error) {
        controller?.dispose();
        scope.stop();
        throw error;
      } finally {
        preparing = false;
      }
    } else {
      if (!state || state.id !== id)
        throw new Error("原任务已结束，请检查现有分析记录。");
      const { batch } = state.controller;
      if (action === "stop") await batch.stopItem(input.presetId);
      else if (action === "retry") batch.retryItem(input.presetId);
      else throw new Error("无效的分析操作");
    }
    return snapshot();
  }
  return {
    command,
    async mutateSource(sourceId, apply) {
      if (preparing) throw new Error("正在处理原著，请稍后再试。");
      const matches = snapshot()?.sourceId === sourceId;
      if (matches && state?.controller.isBusy.value)
        throw new Error("分析尚未结束，请先停止任务再修改原著。");
      preparing = true;
      try {
        const result = await apply();
        if (matches) {
          dispose();
          rmSync(path, { force: true });
        }
        return result;
      } finally {
        preparing = false;
      }
    },
    busy: () => preparing || Boolean(state?.controller.isBusy.value),
    handle: (event) => state?.controller.handleEvent(event),
    async close() {
      if (state) await state.controller.stop();
      dispose();
    }
  };
}
