import type {
  MaomaoxiezuoApi,
  SystemEventEnvelope
} from "@maomaoxiezuo/contracts";

/** Real composer -> Main -> Pi tools -> Renderer -> Core -> nested screenplay. */
export async function scriptAdaptationUiSmoke(sourceBookId: string) {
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
      `Adaptation UI: ${label}; ${[...document.querySelectorAll(".toast-message__content")].map((item) => item.textContent).join("; ")}`
    );
  }
  async function original() {
    const root = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          `[data-resource-id="long-book:${sourceBookId}"]`
        ),
      "original tree"
    );
    if (root.getAttribute("aria-expanded") !== "true") root.click();
    const draft = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          `[data-resource-id="long-book:${sourceBookId}:root:draft"]`
        ),
      "original body root"
    );
    draft.click();
    await until(
      () => document.querySelector(".long-agent-column .composer textarea"),
      "original composer"
    );
  }
  const source = await api.long.open({ bookId: sourceBookId });
  const bodyId = source.book.workspaceIndex.chapters[0]!.body.id;
  const originalText = await api.long.readDocument({
    bookId: sourceBookId,
    fileId: bodyId,
    offset: 0,
    maxCharacters: 12000
  });
  const events: SystemEventEnvelope[] = [];
  const unsubscribe = api.events.subscribe((event) => events.push(event));
  async function send(text: string, scope: string) {
    const start = events.length;
    const textarea = await until(
      () =>
        document.querySelector<HTMLTextAreaElement>(
          `${scope} .composer textarea`
        ),
      "composer"
    );
    textarea.value = text;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    const button = await until(() => {
      const node = document.querySelector<HTMLButtonElement>(
        `${scope} .composer .send-button`
      );
      return node && !node.disabled ? node : undefined;
    }, "send enabled");
    button.click();
    await until(
      () =>
        events
          .slice(start)
          .some(
            (event) =>
              event.type === "agent.message_completed" ||
              event.type === "agent.error"
          ),
      "completed tool round"
    );
    const round = events.slice(start);
    const failure = round.find((event) => event.type === "agent.error");
    if (failure?.type === "agent.error")
      throw new Error(
        `Adaptation UI: ${failure.payload.code}: ${failure.payload.message}`
      );
    return round;
  }
  try {
    await original();
    await send(
      "先确认改编规划：保留铜铃对白，第1集雨夜开场，暂不写正文。",
      ".long-agent-column"
    );
    const handoff = await send(
      "先进入关联剧本，等我命令",
      ".long-agent-column"
    );
    if (
      !handoff.some(
        (event) =>
          event.type === "tool.execution_completed" &&
          event.payload.toolName === "open_adaptation_workspace" &&
          !event.payload.isError
      )
    )
      throw new Error("Adaptation UI: no actual handoff tool");
    const script = await until(
      async () =>
        (await api.catalog.index()).books.find(
          (book) =>
            book.bookType === "script" &&
            book.adaptationSource?.bookId === sourceBookId
        ),
      "persisted associated screenplay"
    );
    if (script.bookType !== "script" || !script.adaptationSource?.preparedAt)
      throw new Error("Adaptation UI: missing persisted source handoff");
    if (script.characterStructure.format !== "list")
      throw new Error("Adaptation UI: missing native character list");
    for (const id of ["adaptation_sources", "adaptation_progress"]) {
      if (!script.plotStages.some((stage) => stage.id === id && stage.enabled))
        throw new Error(
          "Adaptation UI: missing native adaptation document " + id
        );
      const content = await api.catalog.readDocument({
        projectId: script.id,
        target: "document",
        documentId: id
      });
      if (!content.content.trim())
        throw new Error("Adaptation UI: empty adaptation document " + id);
    }
    const selected = await until(() => {
      const node = document.querySelector<HTMLButtonElement>(
        ".tree-row.is-selected"
      );
      return node?.getAttribute("data-resource-id")?.includes(script.id)
        ? node
        : undefined;
    }, "selected screenplay");
    const originalRow = document.querySelector(
      `[data-resource-id="long-book:${sourceBookId}"]`
    )!;
    if (!originalRow.closest("li")?.contains(selected))
      throw new Error("Adaptation UI: screenplay is not under original");
    const characterDirectory = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          `[data-resource-id="catalog:book-category:${script.id}:character"]`
        ),
      "native screenplay character directory"
    );
    if (characterDirectory.getAttribute("aria-expanded") !== "true")
      characterDirectory.click();
    for (const character of source.book.workspaceIndex.characters) {
      const card = script.characterStructure.items.find(
        (item) => item.title === character.name
      );
      if (!card)
        throw new Error(
          "Adaptation UI: missing source character " + character.name
        );
      await until(
        () =>
          document.querySelector(
            `[data-resource-id="catalog:book-document:${script.id}:${card.id}"]`
          ),
        "visible native character card"
      );
    }
    for (const id of ["adaptation_sources", "adaptation_progress", "outline"]) {
      const row = await until(
        () =>
          document.querySelector<HTMLButtonElement>(
            `[data-resource-id="catalog:book-document:${script.id}:${id}"]`
          ),
        "visible screenplay document " + id
      );
      if (!originalRow.closest("li")?.contains(row))
        throw new Error("Adaptation UI: screenplay document escaped original");
      if (id === "outline") row.click();
    }
    await until(
      () =>
        document.querySelector(
          `[data-resource-id="catalog:book-document:${script.id}:outline"].is-selected`
        ),
      "outline restored after native cards"
    );
    const outline = await api.catalog.readDocument({
      projectId: script.id,
      target: "document",
      documentId: "outline"
    });
    if (
      !outline.content.includes("已确认规划：保留原著铜铃对白") ||
      !outline.content.includes("先进入关联剧本，等我命令")
    )
      throw new Error("Adaptation UI: planning transcript missing");
    const readback = await send("回读关联原书规划，暂不写正文。", "");
    if (
      !readback.some(
        (event) =>
          event.type === "tool.execution_completed" &&
          event.payload.toolName === "read_adaptation_source" &&
          !event.payload.isError
      )
    )
      throw new Error("Adaptation UI: script could not read handed-off plan");
    await original();
    await send("再次进入关联剧本，等我命令", ".long-agent-column");
    await until(
      () =>
        document
          .querySelector(".tree-row.is-selected")
          ?.getAttribute("data-resource-id")
          ?.includes(script.id),
      "reused screenplay selected"
    );
    const beforeMenu = (
      await api.catalog.readDocument({
        projectId: script.id,
        target: "document",
        documentId: "outline"
      })
    ).content;
    let restoredOriginal = false;
    const observer = new MutationObserver(() => {
      if (document.querySelector(".long-agent-column .composer textarea"))
        restoredOriginal = true;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    try {
      const sourceRow = document.querySelector(
        `[data-resource-id="long-book:${sourceBookId}"]`
      )!;
      sourceRow
        .closest("li")!
        .querySelector<HTMLButtonElement>(".tree-node-action")!
        .click();
      const menu = await until(
        () =>
          [
            ...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
          ].find((node) => node.textContent?.trim() === "改编为剧本"),
        "inactive original menu"
      );
      menu.click();
      await until(
        () =>
          restoredOriginal &&
          document
            .querySelector(".tree-row.is-selected")
            ?.getAttribute("data-resource-id")
            ?.includes(script.id),
        "menu restored planning before screenplay"
      );
    } finally {
      observer.disconnect();
    }
    if (
      (
        await api.catalog.readDocument({
          projectId: script.id,
          target: "document",
          documentId: "outline"
        })
      ).content !== beforeMenu
    )
      throw new Error("Menu duplicated the same planning snapshot");
    const scripts = (await api.catalog.index()).books.filter(
      (book) =>
        book.bookType === "script" &&
        book.adaptationSource?.bookId === sourceBookId
    );
    if (scripts.length !== 1)
      throw new Error("Adaptation UI: duplicate screenplay");
    for (const section of scripts[0]!.draft.sections) {
      const body = await api.catalog.readDocument({
        projectId: script.id,
        target: "document",
        documentId: section.body.id
      });
      if (body.content.trim())
        throw new Error("Adaptation UI: wrote body despite wait command");
    }
    const after = await api.long.readDocument({
      bookId: sourceBookId,
      fileId: bodyId,
      offset: 0,
      maxCharacters: 12000
    });
    if (after.content !== originalText.content)
      throw new Error("Adaptation UI: original changed");
    return {
      status: "ok",
      scriptBookId: script.id,
      sourceFileId: bodyId,
      toolHandoff: true,
      nestedScript: true,
      planningReadback: true,
      nativeSourceCardsVisible: true,
      repeatReused: true,
      inactiveMenuReused: true,
      originalPreserved: true,
      waitsWithoutWriting: true
    };
  } finally {
    unsubscribe();
  }
}
