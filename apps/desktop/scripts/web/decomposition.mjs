// The controller is the same one used by desktop. Only its process lifetime changes.
export function backgroundDecomposition(api) {
  let current;
  const errors = new Map();
  const view = (jobId) => {
    if (current?.id !== jobId)
      return { running: false, error: errors.get(jobId) ?? null };
    const engine = current.engine;
    const snapshot = engine
      ? {
          packages: engine.subtasks.packages.value,
          parent: engine.subtasks.parent.value
        }
      : {};
    const serialized = JSON.stringify(snapshot);
    return {
      running: true,
      waiting: Boolean(engine?.waitingForSlot.value),
      ...(Buffer.byteLength(serialized) <= 2 * 1024 * 1024
        ? JSON.parse(serialized)
        : {})
    };
  };
  async function command({ action, jobId }) {
    if (
      typeof jobId !== "string" ||
      !jobId ||
      jobId.length > 240 ||
      !["start", "status", "stop"].includes(action)
    )
      throw new Error("无效的拆解请求");
    if (action === "status") return view(jobId);
    if (action === "stop") {
      const run = current;
      if (run?.id === jobId) {
        run.cancelled = true;
        await run.ready;
        await run.engine?.stop();
        await run.done;
      }
      return view(jobId);
    }
    if (current) {
      if (current.id !== jobId)
        throw new Error("已有拆解任务正在执行，请先停止原任务。");
      await current.ready;
      return view(jobId);
    }
    const run = { id: jobId };
    current = run;
    errors.delete(jobId);
    run.ready = (async () => {
      const [{ createDecompositionEngine }, job, models] = await Promise.all([
        import("../../src/renderer/src/extras/long-book-decomposition/engine.ts"),
        api.longBookDecomposition.getJob(jobId),
        api.models.list()
      ]);
      if (
        run.cancelled ||
        job.phase === "done" ||
        job.phase === "registry_review"
      )
        return;
      const engine = createDecompositionEngine(
        () => api,
        () => models.models.filter((m) => m.enabled !== false)
      );
      engine.job.value = job;
      run.engine = engine;
      run.done = engine.run().finally(() => {
        if (engine.error.value) {
          errors.set(jobId, engine.error.value);
          if (errors.size > 64) errors.delete(errors.keys().next().value);
        }
        engine.dispose();
        if (current === run) current = undefined;
      });
    })();
    try {
      await run.ready;
      if (!run.engine && current === run) current = undefined;
      return view(jobId);
    } finally {
      if (!run.engine && current === run) current = undefined;
    }
  }
  return {
    command,
    busy: () => Boolean(current),
    handle: (event) => current?.engine?.handleEvent(event),
    async close() {
      if (current) await command({ action: "stop", jobId: current.id });
    }
  };
}
