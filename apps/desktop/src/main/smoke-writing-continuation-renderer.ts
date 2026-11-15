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
  await feature("long-book-transformation");
  await until(
    () => document.querySelector(".transformation-page"),
    "transformation entry"
  );
  if (document.querySelector(".transformation-model-card"))
    throw new Error("Writing continuation UI: batch mode was the default");
  await click('.popup-select-trigger[aria-label="选择来源作品…"]');
  await option("创作空间长篇");
  await button("续写或改编");
  await until(
    () =>
      !document.querySelector(".analysis-workbench") &&
      document.querySelector(".long-agent-column .composer textarea"),
    "more-feature normal conversation"
  );
  if ((await api.longBookTransformation.list()).length !== batchCount)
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
    moreFeatureEntry: true,
    noBatchCreated: true,
    noScriptCreated: true,
    twoActions: true,
    bothModes: true,
    materialEntry: true
  };
}
