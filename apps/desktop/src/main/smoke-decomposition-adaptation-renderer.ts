import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts";

/** Real saved-task controls -> persisted purpose -> original's screenplay, without a model run. */
export async function decompositionAdaptationUiSmoke() {
  const api = (globalThis as unknown as { maomaoxiezuo: MaomaoxiezuoApi })
    .maomaoxiezuo;
  async function until<T>(
    read: () => T | Promise<T>,
    label: string
  ): Promise<NonNullable<T>> {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      document
        .querySelector<HTMLButtonElement>(".startup-alert-close")
        ?.click();
      const value = await read();
      if (value) return value as NonNullable<T>;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(
      `Adaptation mode UI: ${label}; ${[...document.querySelectorAll(".toast-message__content")].map((node) => node.textContent).join("; ")}; selected=${[...document.querySelectorAll<HTMLElement>(".tree-row.is-selected")].map((row) => row.dataset.resourceId).join(",")}; analysis=${document.querySelectorAll(".analysis-workbench").length}; composers=${document.querySelectorAll(".composer textarea").length}`
    );
  }
  async function click(selector: string) {
    const node = await until(() => {
      const value = document.querySelector<HTMLButtonElement>(selector);
      return value && !value.disabled ? value : undefined;
    }, selector);
    node.click();
  }
  async function option(label: string) {
    const node = await until(
      () =>
        [
          ...document.querySelectorAll<HTMLButtonElement>(
            ".popup-select-option"
          )
        ].find((node) => node.textContent?.includes(label)),
      label
    );
    node.click();
    await until(
      () => !document.querySelector(".popup-select-menu"),
      "option saved"
    );
  }
  async function selectJob(title: string) {
    const more = await until(
      () => document.querySelector<HTMLButtonElement>('[data-nav-id="more"]'),
      "more"
    );
    if (more.getAttribute("aria-expanded") !== "true") more.click();
    await click('[data-feature-id="long-book-decomposition"]');
    await click('.popup-select-trigger[aria-label="已保存任务"]');
    await option(title);
    await until(() => {
      const trigger = document.querySelector<HTMLButtonElement>(
        '.popup-select-trigger[aria-label="已保存任务"]'
      );
      return trigger?.textContent?.includes(title) && !trigger.disabled;
    }, `saved task loaded: ${title}`);
    await until(() => {
      const buttons = [
        ...document.querySelectorAll<HTMLButtonElement>(
          ".decomposition-progress .analysis-run-actions button"
        )
      ];
      return (
        buttons.length === 2 &&
        ["续写或改编", "进入关联剧本"].includes(
          buttons[0]?.textContent?.trim() ?? ""
        ) &&
        buttons[1]?.textContent?.trim() === "转为素材库"
      );
    }, "two completion actions");
  }
  const jobs = await api.longBookDecomposition.listJobs();
  const adaptation = jobs.find(
    (job) =>
      job.writingIntent === "screenplay_adaptation" &&
      job.target?.kind === "long" &&
      job.status === "completed"
  );
  const legacy = jobs.find(
    (job) =>
      job.mode === "continuation" &&
      job.writingIntent !== "screenplay_adaptation" &&
      job.status === "completed"
  );
  const material = jobs.find(
    (job) => job.mode === "materials" && job.status === "completed"
  );
  if (!adaptation || !legacy || !material)
    throw new Error("Adaptation mode UI: missing fixtures");
  const runs: string[] = [];
  const unsubscribe = api.events.subscribe((event) => {
    if (event.type === "agent.turn_started") runs.push(event.id);
  });
  const results = [];
  try {
    for (const job of [adaptation, legacy, material]) {
      const { bookId } = await api.longBookDecomposition.openWritingSource(
        job.id
      );
      const source = await api.long.open({ bookId });
      const fileId = source.book.workspaceIndex.chapters[0]!.body.id;
      const before = await api.long.readDocument({
        bookId,
        fileId,
        offset: 0,
        maxCharacters: 12000
      });
      const existing = (await api.catalog.index()).books.find(
        (book) =>
          book.bookType === "script" && book.adaptationSource?.bookId === bookId
      );
      for (let visit = 0; visit < 2; visit++) {
        await selectJob(
          job.targetSelection.action === "create"
            ? job.targetSelection.title
            : job.source.title
        );
        if (job.id !== adaptation.id) {
          await click('.popup-select-trigger[aria-label="后续写作"]');
          await option("改编为剧本");
          await until(
            async () =>
              (await api.longBookDecomposition.getJob(job.id)).writingIntent ===
              "screenplay_adaptation",
            "legacy intent persisted"
          );
        }
        await until(
          () =>
            document
              .querySelector(
                ".decomposition-progress .analysis-run-actions button:first-child"
              )
              ?.textContent?.trim() === "进入关联剧本",
          "linked screenplay action"
        );
        await click(
          ".decomposition-progress .analysis-run-actions button:first-child"
        );
        const script = await until(
          async () =>
            (await api.catalog.index()).books.find(
              (book) =>
                book.bookType === "script" &&
                book.adaptationSource?.bookId === bookId
            ),
          "screenplay persisted"
        );
        const selected = await until(() => {
          const row = document.querySelector<HTMLElement>(
            ".tree-row.is-selected"
          );
          return !document.querySelector(".analysis-workbench") &&
            row?.dataset.resourceId?.includes(script.id) &&
            document.querySelector(".composer textarea")
            ? row
            : undefined;
        }, `direct screenplay conversation: ${job.id}, visit ${visit}`);
        const root = document.querySelector(
          `[data-resource-id="long-book:${bookId}"]`
        );
        if (!root?.closest("li")?.contains(selected))
          throw new Error("Adaptation mode UI: screenplay not under original");
        const scripts = (await api.catalog.index()).books.filter(
          (book) =>
            book.bookType === "script" &&
            book.adaptationSource?.bookId === bookId
        );
        if (scripts.length !== 1 || (existing && existing.id !== script.id))
          throw new Error("Adaptation mode UI: duplicated screenplay");
        if (script.bookType !== "script")
          throw new Error("Adaptation mode UI: wrong target");
        for (const section of script.draft.sections) {
          const body = await api.catalog.readDocument({
            projectId: script.id,
            target: "document",
            documentId: section.body.id
          });
          if (body.content.trim())
            throw new Error(
              "Adaptation mode UI: wrote an episode without instruction"
            );
        }
        results.push({ jobId: job.id, scriptBookId: script.id });
      }
      const after = await api.long.readDocument({
        bookId,
        fileId,
        offset: 0,
        maxCharacters: 12000
      });
      if (after.content !== before.content)
        throw new Error("Adaptation mode UI: original changed");
    }
    if (runs.length)
      throw new Error("Adaptation mode UI: opening invoked a model");
    return {
      status: "ok",
      directScreenplay: true,
      legacyReused: true,
      materialReused: true,
      twoActions: true,
      noModelRun: true,
      originalPreserved: true,
      results
    };
  } finally {
    unsubscribe();
    // Keep the legacy fixture available to repeat the same test after Renderer reload.
    await api.longBookDecomposition.control({
      jobId: legacy.id,
      action: "set-writing-intent",
      writingIntent: "continuation"
    });
    await api.longBookDecomposition.control({
      jobId: material.id,
      action: "set-writing-intent",
      writingIntent: "continuation"
    });
  }
}
