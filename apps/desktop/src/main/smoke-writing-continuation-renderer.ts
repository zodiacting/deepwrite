import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts";

/** Check the two completion actions in both modes and open the original conversation. */
export async function writingContinuationUiSmoke() {
  const api = (globalThis as unknown as { maomaoxiezuo: MaomaoxiezuoApi })
    .maomaoxiezuo;
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 50));
  async function until<T>(
    read: () => T,
    label: string
  ): Promise<NonNullable<T>> {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      document
        .querySelector<HTMLButtonElement>(".startup-alert-close")
        ?.click();
      const value = read();
      if (value) return value as NonNullable<T>;
      await pause();
    }
    throw new Error(
      `Writing continuation UI: ${label}; ${[...document.querySelectorAll(".toast-message__content")].map((node) => node.textContent).join("; ")}`
    );
  }
  async function click(selector: string) {
    const node = await until(() => {
      const button = document.querySelector<HTMLButtonElement>(selector);
      return button && !button.disabled ? button : undefined;
    }, selector);
    node.click();
    await pause();
  }
  async function button(label: string) {
    const node = await until(
      () =>
        [
          ...document.querySelectorAll<HTMLButtonElement>(
            ".analysis-workbench button"
          )
        ].find((node) => node.textContent?.trim() === label && !node.disabled),
      label
    );
    node.scrollIntoView({ block: "center" });
    node.click();
    await pause();
  }
  async function option(text: string) {
    const node = await until(
      () =>
        [
          ...document.querySelectorAll<HTMLButtonElement>(
            ".popup-select-option"
          )
        ].find((node) => node.textContent?.includes(text)),
      text
    );
    node.click();
    await pause();
  }
  async function feature(id: string) {
    const more = await until(
      () => document.querySelector<HTMLButtonElement>('[data-nav-id="more"]'),
      "more features"
    );
    if (more.getAttribute("aria-expanded") !== "true") more.click();
    if (document.querySelector('[data-feature-id="long-book-transformation"]'))
      throw new Error(
        "Writing continuation UI: retired standalone entry is still visible"
      );
    await click(`[data-feature-id="${id}"]`);
  }
  async function completedActions() {
    await until(() => {
      const labels = [
        ...document.querySelectorAll<HTMLButtonElement>(
          ".decomposition-progress .analysis-run-actions button"
        )
      ].map((node) => node.textContent?.trim());
      return (
        labels.length === 2 &&
        labels[0] === "续写或改编" &&
        labels[1] === "转为素材库"
      );
    }, "exactly two completion actions");
  }
  async function selectJob(mode: string) {
    await feature("long-book-decomposition");
    await click('.popup-select-trigger[aria-label="已保存任务"]');
    await option(mode);
    await completedActions();
  }
  const jobs = await api.longBookDecomposition.listJobs();
  const material = jobs.find(
    (job) => job.mode === "materials" && job.status === "completed"
  );
  if (!material)
    throw new Error("Writing continuation UI: missing material fixture");
  const batchCount = (await api.longBookTransformation.list()).length;
  const scriptCount = (await api.catalog.index()).books.filter(
    ({ bookType }) => bookType === "script"
  ).length;
  let sourceBookId: string | undefined;
  for (const mode of ["素材模式", "素材模式", "续写模式"]) {
    await selectJob(mode);
    await button("续写或改编");
    await until(
      () =>
        !document.querySelector(".analysis-workbench") &&
        document.querySelector(".long-agent-column .composer textarea"),
      "original writing conversation"
    );
    const { bookId } = await api.longBookDecomposition.openWritingSource(
      material.id
    );
    if (sourceBookId && sourceBookId !== bookId)
      throw new Error(
        "Writing continuation UI: repeat created a second original"
      );
    sourceBookId = bookId;
  }
  await selectJob("续写模式");
  await button("转为素材库");
  await until(
    () => document.querySelector(".long-material-pack-page"),
    "material conversion"
  );
  await selectJob("素材模式");
  await button("转为素材库");
  await until(
    () =>
      !document.querySelector(".analysis-workbench") &&
      document.querySelector(".tree-row.is-selected"),
    "existing material group"
  );
  await selectJob("素材模式");
  if (document.querySelector('[data-action="legacy-transformation"]'))
    throw new Error(
      "Writing continuation UI: history entry shown without legacy tasks"
    );
  if ((await api.longBookTransformation.list()).length !== batchCount)
    throw new Error(
      "Writing continuation UI: normal continuation created a batch task"
    );
  const legacyJob = await api.longBookTransformation.create({
    source: { kind: "long", bookId: sourceBookId! },
    kind: "condensation",
    options: {
      targetTitle: "旧版精编接续验证",
      brief: "仅在隔离环境验证旧任务入口和接续，不调用模型。",
      fidelity: "faithful",
      preserveCharacters: [],
      preservePlotLines: [],
      targetUnits: 1,
      targetCharacters: 5000
    },
    modelId: "decomposition_smoke_model",
    thinkingLevel: "off",
    profileId: "transformation-general"
  });
  await button("转为素材库");
  await until(
    () => !document.querySelector(".analysis-workbench"),
    "leave decomposition before history check"
  );
  await selectJob("素材模式");
  await click('[data-action="legacy-transformation"]');
  await until(
    () => document.querySelector(".transformation-model-card"),
    "legacy task selected automatically"
  );
  if (
    document.querySelector(
      '.transformation-page .popup-select-trigger[aria-label="选择来源作品…"]'
    ) ||
    [...document.querySelectorAll(".transformation-page button")].some(
      (node) => node.textContent?.trim() === "新任务"
    )
  )
    throw new Error(
      "Writing continuation UI: history still offers new batch tasks"
    );
  await button("返回整书拆解");
  await until(
    () => document.querySelector(".long-book-decomposition-page"),
    "return to decomposition"
  );
  await click('[data-action="legacy-transformation"]');
  await button("携带规划和稿件进入写作");
  await until(
    () =>
      !document.querySelector(".analysis-workbench") &&
      document.querySelector(".long-agent-column .composer textarea"),
    "legacy task writing conversation"
  );
  if ((await api.longBookTransformation.list()).length !== batchCount + 1)
    throw new Error(
      "Writing continuation UI: entering chat created a batch task"
    );
  if (
    (await api.catalog.index()).books.filter(
      ({ bookType }) => bookType === "script"
    ).length !== scriptCount
  )
    throw new Error(
      "Writing continuation UI: opening the original created a screenplay"
    );
  const { bookId } = await api.longBookDecomposition.openWritingSource(
    material.id
  );
  await selectJob("素材模式");
  return {
    status: "ok",
    materialJobId: material.id,
    sourceBookId: bookId,
    repeatEntry: true,
    standaloneEntryRemoved: true,
    conditionalLegacyEntry: true,
    legacyTaskId: legacyJob.id,
    legacyContinuation: true,
    noBatchCreated: true,
    noScriptCreated: true,
    twoActions: true,
    bothModes: true,
    materialEntry: true
  };
}
