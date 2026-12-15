// One serial transformation per account. Jobs, outputs, approved plans and
// revisions remain owned by Core, so polling never launches a model request.
export function backgroundTransformation(api) {
  let current;
  const failures = new Map();
  const view = (jobId) =>
    current?.id === jobId
      ? { running: true, unitId: current.runner?.activeUnitId.value || "" }
      : { running: false, error: failures.get(jobId) ?? null };
  async function command({ jobId, action }) {
    if (
      typeof jobId !== "string" ||
      !jobId ||
      jobId.length > 240 ||
      !["start", "status", "stop"].includes(action)
    )
      throw new Error("无效的改编请求");
    if (action === "status") return view(jobId);
    if (action === "stop") {
      const run = current;
      if (run?.id === jobId) {
        run.cancelled = true;
        await run.ready;
        await run.runner?.stop();
        await run.done;
      }
      return view(jobId);
    }
    if (current) {
      if (current.id !== jobId) throw new Error("请先停止已有改编任务。");
      await current.ready;
      return view(jobId);
    }
    const run = { id: jobId };
    current = run;
    failures.delete(jobId);
    run.ready = (async () => {
      const [{ createTransformationRun }, selected] = await Promise.all([
        import("../../src/renderer/src/extras/long-book-transformation/run.ts"),
        api.longBookTransformation.get({ jobId })
      ]);
      if (
        run.cancelled ||
        ["plan_review", "completed"].includes(selected.phase) ||
        selected.units.some((unit) => unit.status === "conflict")
      )
        return;
      let job = selected;
      const runner = createTransformationRun({
        api: () => api,
        current: () => job,
        update: (next) => {
          job = next;
        }
      });
      run.runner = runner;
      run.done = runner
        .start()
        .catch(() => {
          failures.set(jobId, "改编已暂停，请核对任务进度、模型和账户状态。");
          if (failures.size > 64) failures.delete(failures.keys().next().value);
        })
        .finally(() => {
          runner.dispose();
          if (current === run) current = undefined;
        });
    })();
    try {
      await run.ready;
    } finally {
      if (!run.runner && current === run) current = undefined;
    }
    return view(jobId);
  }
  return {
    command,
    busy: () => Boolean(current),
    handle: (event) => current?.runner?.handleEvent(event),
    async close() {
      if (current) await command({ action: "stop", jobId: current.id });
    }
  };
}
