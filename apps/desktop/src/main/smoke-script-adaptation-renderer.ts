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
  async function original(checkOutline = false) {
    const root = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          `[data-resource-id="long-book:${sourceBookId}"]`
        ),
      "original tree"
    );
    if (root.getAttribute("aria-expanded") !== "true") root.click();
    if (checkOutline) {
      const target = `long-book:${sourceBookId}:plot-design:book-line`;
      const shortcut = await until(
        () =>
          document.querySelector<HTMLButtonElement>(
            `[data-outline-target="${target}"]`
          ),
        "long outline shortcut"
      );
      shortcut.scrollIntoView({ block: "nearest" });
      await until(() => {
        const box = shortcut.getBoundingClientRect();
        return (
          box.width &&
          box.height &&
          shortcut.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2
            )
          )
        );
      }, "clickable long outline shortcut");
      shortcut.click();
      await until(
        () =>
          document.querySelector(`[data-resource-id="${target}"].is-selected`),
        "selected full book outline"
      );
    }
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
    await original(true);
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
      outline.content.includes("已确认规划：保留原著铜铃对白") ||
      outline.content.includes("先进入关联剧本，等我命令")
    )
      throw new Error(
        "Adaptation UI: discussion silently adopted as an outline"
      );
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
      const existing = await until(
        () =>
          [
            ...document.querySelectorAll<HTMLButtonElement>(
              ".creation-actions dialog[open] section button"
            )
          ].find((button) => button.textContent?.includes(script.title)),
        "choose an existing screenplay"
      );
      existing.click();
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
    const action = (label: string) =>
      until(
        () =>
          [
            ...document.querySelectorAll<HTMLButtonElement>(
              ".creation-actions > button"
            )
          ].find(
            (button) =>
              button.textContent?.trim() === label &&
              button.getBoundingClientRect().width > 0
          ),
        label
      );
    const guide = await action("改编方案");
    const guideRect = guide.getBoundingClientRect();
    if (
      guideRect.right > window.innerWidth ||
      !guide.contains(
        document.elementFromPoint(
          guideRect.left + guideRect.width / 2,
          guideRect.top + guideRect.height / 2
        )
      )
    )
      throw new Error("Adaptation guide is offscreen or obscured");
    guide.click();
    const opened = await until(() => {
      const element = document.querySelector<HTMLElement>(".adaptation-guide");
      return element?.getBoundingClientRect().height ? element : null;
    }, "visible adaptation guide");
    guide.click();
    await until(
      () => opened.isConnected && !opened.getBoundingClientRect().height,
      "guide folded in place"
    );
    const scriptDocument = document
      .querySelector(".tree-row.is-selected")
      ?.getAttribute("data-resource-id");
    (await action("智能融梗")).click();
    await until(
      () => document.querySelector("#fusion-tree .fusion-empty-state"),
      "associated screenplay plot tree"
    );
    (
      await until(
        () =>
          document.querySelector<HTMLButtonElement>(".creation-actions .back"),
        "return to screenplay"
      )
    ).click();
    await until(
      () =>
        scriptDocument &&
        document
          .querySelector(".tree-row.is-selected")
          ?.getAttribute("data-resource-id") === scriptDocument &&
        !document.querySelector("#fusion-tree"),
      "same screenplay document after tree"
    );
    const back = await until(
      () =>
        document.querySelector<HTMLButtonElement>(".creation-actions .back"),
      "return to novel"
    );
    back.click();
    await until(
      () => document.querySelector(".long-agent-column .composer textarea"),
      "returned to original"
    );
    await original();
    const chapter = source.book.workspaceIndex.chapters[0]!;
    const rowId = `long-book:${sourceBookId}:chapter:${chapter.chapterCardId}`;
    const chapterRow = await until(() => {
      const row = document.querySelector<HTMLButtonElement>(
        `[data-resource-id="${rowId}"]`
      );
      if (row) return row;
      const volume = document.querySelector<HTMLButtonElement>(
        `[data-resource-id^="long-book:${sourceBookId}:volume:"][aria-expanded="false"]`
      );
      if (volume) volume.click();
      else
        document
          .querySelector<HTMLButtonElement>(
            `[data-resource-id="long-book:${sourceBookId}:root:draft"][aria-expanded="false"]`
          )
          ?.click();
      return null;
    }, "open chapter before fusion");
    chapterRow.click();
    const activeChapter = () =>
      document.querySelector(`[data-resource-id="${rowId}"].is-selected`);
    await until(activeChapter, "chapter selected");
    (await action("智能融梗")).click();
    await until(
      () => document.querySelector(".book-plot-fusion-workspace"),
      "fusion workspace"
    );
    (
      await until(
        () =>
          document.querySelector<HTMLButtonElement>(".creation-actions .back"),
        "return to chapter"
      )
    ).click();
    await until(
      () =>
        activeChapter() &&
        !document.querySelector(".book-plot-fusion-workspace"),
      "same chapter after fusion"
    );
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
      guideKeptMounted: true,
      returnedToChapter: true,
      originalPreserved: true,
      waitsWithoutWriting: true
    };
  } finally {
    unsubscribe();
  }
}

/** Exercise standalone writing entries with the optional analysis page hidden. */
export async function writingEntrySmoke(input: {
  reference: string;
  novel: string;
  short: string;
  script: string;
}) {
  const api = (globalThis as unknown as { maomaoxiezuo: MaomaoxiezuoApi })
    .maomaoxiezuo;
  async function wait<T>(
    label: string,
    read: () => T
  ): Promise<NonNullable<T>> {
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      document
        .querySelector<HTMLButtonElement>(".startup-alert-close")
        ?.click();
      const candidate = read();
      if (candidate) return candidate as NonNullable<T>;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(
      `Writing entry: ${label}; selected=${document.querySelector(".is-selected[data-resource-id]")?.getAttribute("data-resource-id")}`
    );
  }
  const row = (id: string) =>
    wait(id, () =>
      document.querySelector<HTMLButtonElement>(`[data-resource-id="${id}"]`)
    );
  const click = async (
    label: string,
    selector = ".creation-actions > button"
  ) => {
    const button = await wait(label, () =>
      [...document.querySelectorAll<HTMLButtonElement>(selector)].find((el) => {
        const r = el.getBoundingClientRect();
        return (
          el.textContent?.includes(label) &&
          !el.disabled &&
          r.width &&
          r.right <= innerWidth &&
          r.left >= 0 &&
          el.contains(
            document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2
            )
          )
        );
      })
    );
    button.click();
  };
  const book = { projectType: "script" as const, projectId: input.script };
  const episode = (await api.catalog.index()).books.find(
    (item) => item.id === input.script
  )?.draft.sections[0];
  if (!episode) throw new Error("Missing screenplay starting episode");
  const add = async (start: number, end: number) => {
    const current = await api.bookPlotFusion.getState({ book });
    const blocks = { ...current.blocks };
    const tree = [...current.tree];
    for (let i = start; i <= end; i++) {
      const blockId = `event_${i}`;
      const title = `事件${i}`;
      blocks[blockId] = {
        blockId,
        title,
        summary: title,
        charCount: title.length,
        estimatedTokens: 4,
        sourceRef: {
          kind: "paste",
          pasteId: blockId,
          title,
          chapterLabel: "第一章",
          text: title
        }
      };
      tree.push({
        nodeId: `node_${i}`,
        blockId,
        parentId: null,
        order: i - 1,
        enabled: true,
        relation: "sequence",
        rawTextOverride: "inherit",
        instruction: "",
        styleAnchor: false,
        targetLinks:
          i <= 8
            ? [
                {
                  kind: "catalog_stage_doc",
                  targetId: "outline",
                  relation: "source"
                },
                ...(i === 1
                  ? [
                      {
                        kind: "catalog_draft_section" as const,
                        targetId: episode.id
                      }
                    ]
                  : [])
              ]
            : []
      });
    }
    return api.bookPlotFusion.updateState({
      book,
      expectedRevision: current.revision,
      patch: { tree, blocks }
    });
  };
  const composer = () =>
    [
      ...document.querySelectorAll<HTMLTextAreaElement>(
        ".conversation-pane .composer textarea"
      )
    ].find((input) => {
      const r = input.getBoundingClientRect();
      return (
        r.height &&
        r.width &&
        r.bottom <= innerHeight + 1 &&
        input ===
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      );
    });
  const switchRole = async (label: string, expected: string) => {
    await click(label, ".long-conversation-tabs .mode-option");
    await wait(
      `restore ${label}`,
      () =>
        [
          ...document.querySelectorAll(
            ".long-conversation-tabs .mode-option.is-active"
          )
        ].some((el) => el.textContent?.includes(label)) &&
        composer()?.value === expected
    );
  };
  const writeDraft = async (value: string) => {
    const input = await wait("visible composer", composer);
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  };
  // Independent sources. Only explicit sends may reach the loopback fixture.
  const novel = { projectType: "long" as const, projectId: input.novel };
  const empty = await api.bookPlotFusion.getState({ book: novel });
  const novelRoot = await row(`long-book:${input.novel}`);
  if (novelRoot.getAttribute("aria-expanded") !== "true") novelRoot.click();
  const originalRow = await row(`long-book:${input.novel}:root:draft`);
  originalRow.click();
  await wait("novel composer", () =>
    document.querySelector(".long-agent-column .composer textarea")
  );
  await wait("ordinary guide", () =>
    document.querySelector('[data-step="idea"]')
  );
  (await row(`long-book:${input.novel}:root:plot-fusion`)).click();
  await click("选择剧情块", ".fusion-conversation-panel .guide-start");
  await wait(
    "open sources from empty guide",
    () => document.querySelector(".fusion-books")?.getClientRects().length
  );
  if (
    (await api.bookPlotFusion.getState({ book: novel })).revision !==
    empty.revision
  )
    throw new Error("Source selection edited the tree");
  originalRow.click();
  await wait(
    "back from empty tree",
    () =>
      !document.querySelector(".book-plot-fusion-workspace") &&
      document.querySelector('[data-step="idea"]')
  );
  const blocks = await Promise.all(
    ["甲书追债", "乙书寻人"].map(async (title, i) => {
      const { block } = await api.bookPlotFusion.previewBlock({
        title,
        summary: title,
        sourceRef: {
          kind: "paste",
          pasteId: `book_${i}`,
          title,
          chapterLabel: "第一章",
          text: i ? "乙书原文：找失踪的伙计。" : "甲书原文：去客栈讨债。"
        }
      });
      return block;
    })
  );
  const seeded = await api.bookPlotFusion.updateState({
    book: novel,
    expectedRevision: empty.revision,
    patch: {
      mainSourceId: "paste:book_0",
      blocks: Object.fromEntries(blocks.map((b) => [b.blockId, b])),
      tree: blocks.map(({ blockId }, order) => ({
        nodeId: `novel_${order}`,
        blockId,
        parentId: null,
        order,
        enabled: true,
        relation: "sequence",
        rawTextOverride: "inherit",
        instruction: "",
        styleAnchor: false,
        targetLinks: order
          ? []
          : [{ kind: "long_outline", targetId: input.novel }]
      }))
    }
  });
  await switchRole("正文栏", "");
  await writeDraft("保留我的正文草稿");
  await click("智能融梗");
  const commands = async (label: string) => {
    await click("创作指令", ".fusion-quick-actions .popup-select-trigger");
    await click(label, ".popup-select-menu .popup-select-option");
  };
  const checkToolbar = async (shortcuts?: number) => {
    const bar = await wait("fusion toolbar", () =>
      document.querySelector<HTMLElement>(
        ".fusion-status-bar:has(.fusion-records .mode-option)"
      )
    );
    const bounds = bar.getBoundingClientRect();
    const chat = document.querySelector(
      ".fusion-conversation-panel .conversation-body"
    );
    if (
      Math.abs(bounds.height - 44) > 1 ||
      !chat ||
      Math.abs(chat.getBoundingClientRect().top - bounds.bottom) > 1 ||
      document.querySelector(".fusion-conversation-panel .conversation-header")
    )
      throw new Error(
        `Fusion toolbar height ${bounds.height}, chat starts ${chat?.getBoundingClientRect().top} vs ${bounds.bottom}`
      );
    const visibleShortcuts = [
      ...bar.querySelectorAll<HTMLElement>(".fusion-quick-actions > button")
    ].filter((el) => el.getClientRects().length);
    if (shortcuts !== undefined && visibleShortcuts.length !== shortcuts)
      throw new Error(
        `Expected ${shortcuts} shortcuts at ${bounds.width}, got ${visibleShortcuts.length}`
      );
    const controls = [
      ...visibleShortcuts,
      ...bar.querySelectorAll<HTMLElement>(
        [
          ".fusion-settings-trigger",
          ".fusion-quick-actions .popup-select-trigger",
          ".fusion-focus-toggle .popup-select-trigger",
          ".agent-activity-toggle",
          ".mode-option",
          ".conversation-history-control > button",
          ".conversation-header-actions > button",
          ".conversation-header-actions > .popup-select > button",
          ".fusion-shelf-toggle"
        ].join(",")
      )
    ];
    if (
      controls.length < 8 + visibleShortcuts.length ||
      bar.querySelectorAll(".mode-option").length !== 2
    )
      throw new Error(`Missing toolbar actions: ${controls.length}`);
    for (const button of controls) {
      const rect = button.getBoundingClientRect();
      const text = button.querySelector(
        ".mode-copy strong, .fusion-quick-actions .popup-select-label, .fusion-focus-toggle .popup-select-label"
      );
      if (
        !rect.width ||
        rect.left < bounds.left ||
        rect.right > bounds.right + 1 ||
        rect.top < bounds.top - 1 ||
        rect.bottom > bounds.bottom + 1 ||
        (text && text.scrollWidth > text.clientWidth + 1) ||
        !button.contains(
          document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2
          )
        )
      )
        throw new Error(
          `Hidden toolbar control ${button.textContent?.trim()} at ${bounds.width}: ${rect.x}, ${rect.width}, text ${text?.clientWidth}/${text?.scrollWidth}`
        );
    }
    return bounds.height;
  };
  const hasScope = (n: number) =>
    document
      .querySelector(".draft-fusion-scope")
      ?.textContent?.includes(`${n} 件事件`);
  await wait("novel guide", () =>
    document.querySelector(
      '.fusion-conversation-panel [data-step="tree_book_plan"]'
    )
  );
  const workspace = document.querySelector<HTMLElement>(
    ".book-plot-fusion-workspace"
  )!;
  const settle = () =>
    new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
  const rootStyle = document.documentElement.style;
  const previousFont = rootStyle.getPropertyValue("--ui-font-size");
  try {
    for (const font of ["14px", "24px"]) {
      rootStyle.setProperty("--ui-font-size", font);
      for (const [width, shortcuts] of [
        [480, 0],
        [560, 0],
        [720, 0],
        [760, 1],
        [820, 1],
        [940, 2],
        [1170, 2]
      ] as const) {
        workspace.style.maxWidth = `${width}px`;
        await settle();
        await checkToolbar(shortcuts);
      }
    }
  } finally {
    workspace.style.removeProperty("max-width");
    rootStyle.setProperty("--ui-font-size", previousFont);
  }
  await settle();
  const fusionToolbarHeight = await checkToolbar();
  await click("", ".fusion-settings-trigger");
  const settings = await wait("visible settings", () =>
    document.querySelector<HTMLElement>(
      ".fusion-settings-panel:not([hidden]):has(.fusion-channel-picker)"
    )
  );
  const escape = (el: Element) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true
      })
    );
  await click(
    "",
    ".fusion-settings-panel .fusion-anchor-select .popup-select-trigger"
  );
  await wait("nested setting", () =>
    document.querySelector(".popup-select-menu")
  );
  escape(settings.querySelector(".popup-select-trigger")!);
  await wait(
    "nested menu closed only",
    () =>
      !document.querySelector(".popup-select-menu") &&
      settings.getClientRects().length
  );
  escape(settings);
  await wait("settings closed", () => !settings.getClientRects().length);
  await click("", ".fusion-records .conversation-history-control > button");
  const history = await wait("visible history in the same workspace", () => {
    const el = document.querySelector<HTMLElement>(
      ".fusion-records .conversation-history-panel"
    );
    const r = el?.getBoundingClientRect();
    return r &&
      r.top >= 40 &&
      r.right <= innerWidth &&
      el?.contains(document.elementFromPoint(r.left + 20, r.top + 20))
      ? el
      : null;
  });
  escape(history);
  await wait(
    "close history",
    () => !document.querySelector(".conversation-history-panel")
  );
  await commands("融梗成书方案");
  const proposal = await wait("two-source planning request", () => {
    const text = composer()?.value;
    return text?.includes("成书方案") &&
      hasScope(2) &&
      document
        .querySelector(".fusion-focus-toggle")
        ?.textContent?.includes("全树参考") &&
      document
        .querySelector(".fusion-records .mode-option.is-active")
        ?.textContent?.includes("规划栏")
      ? text
      : null;
  });
  const edited = `${proposal}\n先聊这两件事。`;
  await writeDraft(edited);
  await click("续纲与设定（1）", ".fusion-quick-actions > button");
  await wait("occupied planning draft", () =>
    document.body.innerText.includes("当前对话有未发送的草稿")
  );
  if (composer()?.value !== edited || !hasScope(2))
    throw new Error(
      "Continuation overwrote the novel plan or changed its scope"
    );
  await click("返回");
  await wait(
    "novel plan after returning",
    () =>
      !document.querySelector(".book-plot-fusion-workspace") &&
      composer()?.value === edited &&
      hasScope(2)
  );
  await switchRole("正文栏", "保留我的正文草稿");
  if (document.querySelector(".draft-fusion-scope"))
    throw new Error("Novel plan leaked to drafting");
  await switchRole("规划栏", edited);
  if (!hasScope(2)) throw new Error("Lost novel scope on role switch");
  await click(
    "",
    ".long-agent-column .composer .send-button:not(.stop-button)"
  );
  await wait(
    "edited plan sent after leaving fusion",
    () =>
      document
        .querySelector(".long-agent-column")
        ?.textContent?.includes("讨债时发现欠条上有失踪伙计的签名") &&
      !document.querySelector(".long-agent-column .stop-button") &&
      composer()?.value === "" &&
      !hasScope(2)
  );
  await click("智能融梗");
  await wait(
    "ongoing novel chat",
    () =>
      document.querySelector(
        ".fusion-conversation-panel .long-workflow-card.is-active"
      ) && !document.querySelector(".fusion-conversation-panel .guide-panel")
  );
  await settle();
  const activeChat = document.querySelector(
    ".fusion-conversation-panel .conversation-body"
  )!;
  const bottom = activeChat.getBoundingClientRect().bottom;
  const composerBottom = activeChat
    .querySelector(".composer")!
    .getBoundingClientRect().bottom;
  if (bottom - composerBottom > 35 || composerBottom > bottom + 1)
    throw new Error("Collapsed guide displaced the composer");
  await commands("展开创作向导");
  await wait("guide in current conversation", () =>
    document
      .querySelector(".fusion-conversation-panel .guide-start")
      ?.textContent?.includes("续纲与设定（1）")
  );
  await commands("收起创作向导");
  if (
    !document
      .querySelector(".fusion-conversation-panel")
      ?.textContent?.includes("讨债时发现欠条上有失踪伙计的签名")
  )
    throw new Error("Guide replaced the current conversation");
  // A second drop must not require opening a preview. The loopback also
  // requests a cold read before returning the new plan.
  const transfer = new DataTransfer();
  const text = "丙书原文：账簿里夹着半张船票。";
  transfer.setData(
    "application/x-book-plot-fusion-block",
    JSON.stringify({
      kind: "source_block",
      block: {
        blockId: "novel_ticket",
        title: "丙书查账",
        summary: "查账",
        charCount: text.length,
        estimatedTokens: 8,
        sourceRef: {
          kind: "paste",
          pasteId: "book_2",
          title: "丙书查账",
          chapterLabel: "第二章",
          text
        }
      }
    })
  );
  const end = await wait("novel drop target", () =>
    document.querySelector(".fusion-root-end-drop")
  );
  end.dispatchEvent(
    new DragEvent("drop", {
      dataTransfer: transfer,
      bubbles: true,
      cancelable: true
    })
  );
  await wait(
    "new event in default full tree",
    () =>
      document
        .querySelector(".fusion-focus-toggle")
        ?.textContent?.includes("全树参考") &&
      !document.querySelector(".draft-fusion-scope") &&
      [...document.querySelectorAll(".fusion-outline-card")].some((el) =>
        el.textContent?.includes("丙书查账")
      )
  );
  const added = await api.bookPlotFusion.getState({ book: novel });
  if (
    added.revision !== seeded.revision + 1 ||
    document.querySelector(".fusion-inspector-scroll")
  )
    throw new Error("Expected a single drop without opening the inspector");
  await writeDraft("用刚拖入的事件继续规划，并核验原文。");
  await click(
    "",
    ".fusion-conversation-panel .composer .send-button:not(.stop-button)"
  );
  await wait(
    "second plan and verified tool result",
    () =>
      document
        .querySelector(".fusion-conversation-panel")
        ?.textContent?.includes("核验后续纲：沿船票追查伙计的去向") &&
      !document.querySelector(".fusion-conversation-panel .stop-button")
  );
  const scopeTrigger = ".fusion-focus-toggle .popup-select-trigger";
  const focusDraft = "先看第二件的衔接";
  await writeDraft(focusDraft);
  await click("全树参考", scopeTrigger);
  await click("02 乙书寻人", ".popup-select-menu .popup-select-option");
  await wait("explicit focus on one event", () => hasScope(1));
  await click("重点 1 件", scopeTrigger);
  await click("全树参考", ".popup-select-menu .popup-select-option");
  await wait(
    "live full tree without changing draft",
    () =>
      !document.querySelector(".draft-fusion-scope") &&
      composer()?.value === focusDraft
  );
  await writeDraft("");
  await commands("续纲与设定（2）");
  await wait(
    "novel continuation only",
    () =>
      hasScope(2) &&
      composer()?.value.includes("丙书查账") &&
      composer()?.value.includes("乙书寻人") &&
      !composer()?.value.includes("甲书追债")
  );
  if (
    (await api.bookPlotFusion.getState({ book: novel })).revision !==
    added.revision
  )
    throw new Error("Planning changed the novel tree");
  await click("返回");
  await wait(
    "back from novel continuation",
    () => !document.querySelector(".book-plot-fusion-workspace") && hasScope(2)
  );
  const plan = await add(1, 8);
  const extended = await add(9, 11);
  if (JSON.stringify(plan.tree) !== JSON.stringify(extended.tree.slice(0, 8)))
    throw new Error("Changed first eight events");
  const count = (await api.catalog.index()).books.length;
  for (const kind of ["short", "script"] as const) {
    const id = input[kind];
    const parent = await row(id);
    if (parent.getAttribute("aria-expanded") !== "true") parent.click();
    const group = await row(`catalog:book-category:${id}:plot`);
    if (group.getAttribute("aria-expanded") === "true") group.click();
    const outline = `catalog:book-document:${id}:outline`;
    const shortcut = await wait("outline shortcut", () =>
      document.querySelector<HTMLButtonElement>(
        `[data-outline-target="${outline}"]`
      )
    );
    shortcut.scrollIntoView({ block: "nearest" });
    await click("大纲", `[data-outline-target="${outline}"]`);
    await wait("same book outline selected", () =>
      document.querySelector(`[data-resource-id="${outline}"].is-selected`)
    );
    const doc = `catalog:book-document:${id}:plot_design`;
    // New books use a plot-card directory; older text-only books expose the overview directly.
    const cards = `catalog:book-plot-cards:${id}`;
    const overview = await wait("plot overview or card directory", () =>
      document.querySelector<HTMLButtonElement>(
        `[data-resource-id="${cards}"], [data-resource-id="${doc}"]`
      )
    );
    if (
      overview.dataset.resourceId === cards &&
      overview.getAttribute("aria-expanded") !== "true"
    )
      overview.click();
    (await row(doc)).click();
    const selected = () =>
      document.querySelector(`[data-resource-id="${doc}"].is-selected`);
    await wait("writing document", selected);
    await switchRole("规划栏", "");
    await writeDraft(`规划原话-${kind}`);
    await switchRole("正文栏", "");
    await writeDraft(`正文原话-${kind}`);
    await switchRole("规划栏", `规划原话-${kind}`);
    await writeDraft("");
    await switchRole("正文栏", `正文原话-${kind}`);
    if (kind === "script") {
      await click("剧本创作");
      await wait(
        "original screenplay guide",
        () =>
          document.querySelector(".adaptation-guide")?.getBoundingClientRect()
            .height
      );
      await click("剧本创作");
    }
    await click(kind === "script" ? "从小说改编" : "改编为剧本");
    await click(
      kind === "script" ? "选择小说或导入原文" : "先分析小说，再另建剧本",
      ".creation-actions dialog[open] button"
    );
    await wait("analysis opened", () =>
      document.querySelector(".adaptation-import")
    );
    await click("返回");
    await wait(
      "restored document after analysis",
      () => selected() && !document.querySelector(".adaptation-import")
    );
    const entry = await row(`catalog:book-fusion-view:${id}`);
    if (!entry.textContent?.includes("剧情树"))
      throw new Error("Missing sidebar tree");
    entry.click();
    const treeElement = await wait("tree without sources", () => {
      const shelf = document.querySelector<HTMLElement>("#fusion-shelf");
      return shelf && !shelf.getClientRects().length
        ? document.querySelector<HTMLElement>("#fusion-tree")
        : null;
    });
    await checkToolbar();
    if (kind === "short") {
      await wait("empty tree", () =>
        document.querySelector("#fusion-tree .fusion-empty-state")
      );
      const shortBook = { projectType: "short" as const, projectId: id };
      const before = await api.bookPlotFusion.getState({ book: shortBook });
      await click("写事件", ".fusion-author-event summary");
      const field = await wait("author event input", () =>
        document.querySelector<HTMLTextAreaElement>(
          ".fusion-author-event textarea"
        )
      );
      const eventText = "雨停了，她在门口捡到一封写给自己的信。";
      field.value = eventText;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      if (
        (await api.bookPlotFusion.getState({ book: shortBook })).revision !==
        before.revision
      )
        throw new Error("Typing saved an unconfirmed event");
      await click("加入树尾", ".fusion-author-event button");
      await wait("author event visible", () =>
        treeElement
          .querySelector(".fusion-outline-row")
          ?.textContent?.includes(eventText)
      );
      const afterEvent = await api.bookPlotFusion.getState({ book: shortBook });
      const event = afterEvent.blocks[afterEvent.tree[0]!.blockId]?.sourceRef;
      if (
        afterEvent.tree.length !== 1 ||
        event?.kind !== "paste" ||
        event.text !== eventText ||
        afterEvent.mainSourceId != null
      )
        throw new Error("An original event was not saved independently");
      await click("打开智能融梗", ".fusion-shelf-toggle");
      await wait("separate resize handles", () => {
        const [a, b] = [
          ...document.querySelectorAll<HTMLElement>(".fusion-panel-resizer")
        ].map((el) => el.getBoundingClientRect());
        const shelf = document
          .querySelector<HTMLElement>("#fusion-shelf")
          ?.getBoundingClientRect();
        return (
          a &&
          b &&
          shelf &&
          shelf.width > 0 &&
          a.right <= shelf.left + 1 &&
          b.left >= shelf.right - 1 &&
          b.right <= treeElement.getBoundingClientRect().left + 1
        );
      });
      if (
        document.querySelector("#fusion-tree") !== treeElement ||
        (await api.bookPlotFusion.getState({ book: shortBook })).revision !==
          afterEvent.revision
      )
        throw new Error("Switching entry rebuilt or mutated the tree");
    } else {
      await wait(
        "eleven tree events",
        () =>
          document.querySelectorAll("#fusion-tree .fusion-outline-row")
            .length === 11
      );
      await click(episode.title, "#fusion-tree .fusion-linked-chips button");
      await wait("linked episode body in the tree", () => {
        const title = document.querySelector<HTMLInputElement>(
          ".fusion-editor-drawer .document-title-input"
        );
        return title?.value === episode.title && title.getClientRects().length;
      });
      if (
        document.querySelector("#fusion-tree") !== treeElement ||
        composer()?.value !== `正文原话-${kind}`
      )
        throw new Error("Linked document replaced the tree or composer");
      await click("返回剧情树", ".fusion-shelf-toggle");
      await wait(
        "return from linked episode",
        () => !document.querySelector(".fusion-editor-drawer")
      );
      await commands("续纲与设定（3）");
      const draft = await wait("continue only unlinked events", () => {
        const text = document.querySelector<HTMLTextAreaElement>(
          ".fusion-conversation-panel .composer textarea"
        )?.value;
        return text?.includes("事件11") ? text : null;
      });
      if (
        !document
          .querySelector(".fusion-records .mode-option.is-active")
          ?.textContent?.includes("规划栏") ||
        draft.includes("正文原话") ||
        !draft.includes("事件9") ||
        !draft.includes("事件10") ||
        draft.includes("事件8") ||
        (await api.bookPlotFusion.getState({ book })).revision !==
          extended.revision
      )
        throw new Error("Unexpected tree continuation");
    }
    if (document.body.innerText.includes("历史融梗会话列表读取失败"))
      throw new Error("Legacy session read failed while loading an empty tree");
    await click("返回");
    await wait(
      "restored document after fusion",
      () => selected() && !document.querySelector(".book-plot-fusion-workspace")
    );
    if (kind === "script") {
      const scope = () =>
        document.querySelector<HTMLButtonElement>(".draft-fusion-scope");
      await wait("reference after leaving fusion", () =>
        scope()?.textContent?.includes("3 件事件")
      );
      const planned = composer()?.value;
      if (!planned?.includes("事件11"))
        throw new Error("Continuation draft lost after return");
      await switchRole("正文栏", `正文原话-${kind}`);
      if (scope()) throw new Error("Scope went to drafting");
      await switchRole("规划栏", planned);
      await click("移除引用", ".draft-fusion-scope");
      await wait(
        "remove scope only",
        () => !scope() && composer()?.value === planned
      );
    }
    await switchRole("正文栏", `正文原话-${kind}`);
  }
  // Use the saved, author-edited screenplay from the preceding smoke as
  // reference material, without turning it into the new script's original.
  const reference = (await api.catalog.index()).books.find(
    (item) => item.id === input.reference
  );
  if (reference?.bookType !== "script")
    throw new Error("Missing reference screenplay");
  const bodyId = reference.draft.sections.find((item) => item.body.contentBytes)
    ?.body.id;
  if (!bodyId) throw new Error("No saved episode to preview");
  const readOriginal = () =>
    api.catalog.readDocument({
      projectId: reference.id,
      target: "document",
      documentId: bodyId
    });
  const original = await readOriginal();
  await click("智能融梗");
  await wait("script material shelf", () =>
    document.querySelector(".fusion-shelf")
  );
  document.querySelector<HTMLButtonElement>(".fusion-ear")?.click();
  await click("", ".fusion-book-pill");
  await click(reference.title, ".fusion-books nav button");
  await click("全选有正文的剧集", ".fusion-source-list button");
  await click("预览原文", ".fusion-shelf-tools button");
  await wait("saved episode in preview", () =>
    document
      .querySelector(".fusion-source-preview .reader-text")
      ?.textContent?.includes(original.content.trim())
  );
  if (
    (await api.bookPlotFusion.getState({ book })).revision !== extended.revision
  )
    throw new Error("Preview wrote a tree change");
  await click("加入树尾", ".fusion-source-preview button");
  await wait(
    "one new reference",
    () =>
      document.querySelectorAll("#fusion-tree .fusion-outline-row").length ===
      12
  );
  const after = await api.bookPlotFusion.getState({ book });
  const snapshot = after.blocks[after.tree.at(-1)!.blockId]?.sourceRef;
  if (
    snapshot?.kind !== "paste" ||
    !snapshot.text.includes(original.content) ||
    (await readOriginal()).content !== original.content ||
    JSON.stringify(after.tree.slice(0, 11)) !== JSON.stringify(extended.tree)
  )
    throw new Error("Script reference changed prior work");
  await click("返回");
  await wait(
    "return after old screenplay snapshot",
    () =>
      !document.querySelector(".book-plot-fusion-workspace") &&
      composer()?.value === "正文原话-script"
  );
  const books = (await api.catalog.index()).books;
  const script = books.find((b) => b.id === input.script);
  if (
    books.length !== count ||
    script?.bookType !== "script" ||
    script.adaptationSource
  )
    throw new Error("Inspection created or relinked a script");
  return {
    status: "ok",
    short: true,
    fusionToolbarHeight,
    guideReopenedInChat: true,
    novelPlanSources: 2,
    fullTreeDropReadBack: true,
    novelContinuationEvents: 2,
    originalScreenplay: true,
    returns: 7,
    treeToFusion: true,
    outlineShortcuts: true,
    originalEventSaved: true,
    distinctDividers: true,
    linkedEpisodeOpened: true,
    oldScriptReference: true,
    noNewScript: true,
    roleDraftsRestored: true,
    scopedDraftReturned: true,
    continuationDraft: 3
  };
}
