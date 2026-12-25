import type {
  MaomaoxiezuoApi,
  SystemEventEnvelope
} from "@maomaoxiezuo/contracts";

/** Isolated real composer/proposal/Core check; never bypasses the review UI. */
export async function scriptAdaptationWritingUiSmoke(input: {
  sourceBookId: string;
  scriptBookId: string;
  sectionId?: string;
  phase?: "edit" | "reopen" | "records";
}) {
  const api = (globalThis as unknown as { maomaoxiezuo: MaomaoxiezuoApi })
    .maomaoxiezuo;
  const events: SystemEventEnvelope[] = [];
  const unsubscribe = api.events.subscribe((event) => events.push(event));
  async function until<T>(
    read: () => T | Promise<T>,
    label: string
  ): Promise<NonNullable<T>> {
    const deadline = Date.now() + 30000;
    const feedback = new Set<string>();
    while (Date.now() < deadline) {
      if (label === "reject proposal") {
        for (const toast of document.querySelectorAll(
          ".toast-message:not(.is-success) .toast-message__content"
        ))
          if (toast.textContent) feedback.add(toast.textContent);
      }
      const failure = events.find(
        (event) =>
          event.type === "agent.error" ||
          (event.type === "tool.execution_completed" && event.payload.isError)
      );
      if (failure)
        throw new Error(`Adaptation writing: ${JSON.stringify(failure)}`);
      document
        .querySelector<HTMLButtonElement>(".startup-alert-close")
        ?.click();
      const option = [
        ...document.querySelectorAll<HTMLButtonElement>(
          ".agent-user-input-option"
        )
      ].find((node) => node.textContent?.includes("允许本次操作"));
      if (option && !option.classList.contains("is-selected")) option.click();
      const submit = document.querySelector<HTMLButtonElement>(
        ".agent-user-input-submit"
      );
      if (option && submit && !submit.disabled) submit.click();
      const value = await read();
      if (value) return value as NonNullable<T>;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(
      `Adaptation writing: ${label}; ${[...feedback].join(" | ")}; ${document.querySelector(".conversation-panel")?.textContent?.slice(-1800) ?? document.body.textContent?.slice(-1200)}`
    );
  }
  async function send(content: string, scope = "") {
    const textarea = await until(
      () =>
        document.querySelector<HTMLTextAreaElement>(
          `${scope} .composer textarea`
        ),
      "composer"
    );
    textarea.value = content;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    const button = await until(() => {
      const node = document.querySelector<HTMLButtonElement>(
        `${scope} .composer .send-button`
      );
      return node && !node.disabled ? node : undefined;
    }, "send enabled");
    button.click();
  }
  async function editCandidate(expected: string, text: string) {
    const edit = await until(() => {
      for (const node of document.querySelectorAll<HTMLButtonElement>(
        '.file-change-row-toggle[aria-expanded="false"]'
      ))
        node.click();
      return [
        ...document.querySelectorAll<HTMLButtonElement>(".edit-review-button")
      ].find((node) => node.textContent?.trim() === "修改" && !node.disabled);
    }, "author can edit proposed action");
    edit.click();
    const editor = await until(
      () =>
        document.querySelector<HTMLTextAreaElement>(".edit-proposal-textarea"),
      "editable proposal"
    );
    if (!editor.value.includes(expected))
      throw new Error("Unexpected base proposal");
    editor.value = text;
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    const fold = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          ".edit-proposal-actions .edit-review-button:not(.is-accept):not(.is-reject)"
        ),
      "keep candidate"
    );
    fold.click();
    await until(
      () => document.querySelector(".review-draft")?.textContent === text,
      "author's draft preview"
    );
  }
  async function review(decision: "accept" | "reject") {
    const button = await until(() => {
      for (const node of document.querySelectorAll<HTMLButtonElement>(
        '.file-change-row-toggle[aria-expanded="false"]'
      ))
        node.click();
      return [
        ...document.querySelectorAll<HTMLButtonElement>(
          `.edit-review-button.is-${decision}`
        )
      ].find((node) => !node.disabled);
    }, `${decision} proposal`);
    button.click();
    await until(
      () => !document.querySelector(".edit-review-button"),
      "proposal settled"
    );
  }
  async function book() {
    const target = (await api.catalog.index()).books.find(
      (book) => book.id === input.scriptBookId
    );
    if (!target || target.bookType !== "script")
      throw new Error("Missing saved screenplay");
    return target;
  }
  async function body(id: string) {
    return (
      await api.catalog.readDocument({
        projectId: input.scriptBookId,
        target: "document",
        documentId: id
      })
    ).content;
  }
  const original = await api.long.open({ bookId: input.sourceBookId });
  const sourceFileId = original.book.workspaceIndex.chapters[0]!.body.id;
  const sourceText = await api.long.readDocument({
    bookId: input.sourceBookId,
    fileId: sourceFileId,
    offset: 0,
    maxCharacters: 12000
  });
  const first = "1-1 外景 雨巷 夜\n△铜铃响了。\n少女：你终于回来了。";
  const revised = `${first}\n△她把铜铃藏进袖口。`;
  try {
    if (input.sectionId) {
      const target = await book();
      const section = target.draft.sections.find(
        (section) => section.id === input.sectionId
      );
      if (
        !section ||
        (await body(section.body.id)) !==
          (input.phase === "edit"
            ? first
            : input.phase === "records"
              ? `${revised}\n来客：我没有忘记约定。`
              : revised)
      )
        throw new Error("Reopen lost the accepted screenplay");
      if (input.phase === "edit") {
        const note = "这句先留在输入框不发送";
        const composer = await until(
          () =>
            document.querySelector<HTMLTextAreaElement>(".composer textarea"),
          "draft before screenplay polish"
        );
        composer.value = note;
        composer.dispatchEvent(new Event("input", { bubbles: true }));
        const editor = await until(() => {
          const field = document.querySelector<HTMLTextAreaElement>(
            "textarea.document-editor"
          );
          return field?.value === first ? field : undefined;
        }, "created episode opened for polish");
        editor.focus();
        editor.setSelectionRange(first.indexOf("少女："), first.length);
        const close = document.querySelector<HTMLButtonElement>(
          ".editor-pane .editor-pane-toggle"
        );
        if (!close) throw new Error("Missing editor toggle");
        close.click();
        const reopen = await until(
          () =>
            editor.getClientRects().length
              ? undefined
              : document.querySelector<HTMLButtonElement>(
                  '.conversation-pane [aria-label="展开文本内容栏"]'
                ),
          "collapse screenplay editor"
        );
        reopen.click();
        await until(
          () => editor.getClientRects().length,
          "same editor reopened"
        );
        if (
          editor.value.slice(editor.selectionStart, editor.selectionEnd) !==
          "少女：你终于回来了。"
        )
          throw new Error("Editor collapse lost the selected dialogue");
        const trigger = await until(
          () =>
            document.querySelector<HTMLButtonElement>(
              '.webnovel-polish-menu [aria-label="剧本精修"]:not(:disabled)'
            ),
          "polish saved screenplay selection"
        );
        trigger.dispatchEvent(
          new MouseEvent("mousedown", { bubbles: true, cancelable: true })
        );
        trigger.click();
        const dialogue = await until(
          () =>
            [
              ...document.querySelectorAll<HTMLButtonElement>(
                '.popup-select-option[role="option"]'
              )
            ].find((node) => node.textContent?.includes("强化对白")),
          "dialogue action"
        );
        dialogue.click();
        await review("reject");
        if (
          document.querySelector<HTMLTextAreaElement>(".composer textarea")
            ?.value !== note
        )
          throw new Error("Screenplay polish displaced the unsent draft");
        if ((await body(section.body.id)) !== first)
          throw new Error("Rejected edit changed saved screenplay");
        await send("保留少女对白，补上握铃动作，交我审阅。");
        await editCandidate("她握紧铜铃", revised);
        if ((await body(section.body.id)) !== first)
          throw new Error("Editing a candidate changed the saved episode");
        await review("accept");
        await until(
          async () => (await body(section.body.id)) === revised,
          "accepted edit saved"
        );
        return {
          status: "ok",
          rejectionPreserved: true,
          polishKeptDraft: true,
          editorSelectionReturned: true,
          editedDraftAdopted: true,
          editSaved: true,
          sectionId: section.id
        };
      }
      for (const id of [
        `long-book:${input.sourceBookId}`,
        input.scriptBookId,
        ["catalog", "book-draft-directory", input.scriptBookId, target.draft.id]
          .map(encodeURIComponent)
          .join(":")
      ]) {
        const parent = await until(
          () =>
            document.querySelector<HTMLButtonElement>(
              `[data-resource-id="${id}"]`
            ),
          "saved tree parent"
        );
        if (parent.getAttribute("aria-expanded") !== "true") parent.click();
      }
      const rowId = [
        "catalog",
        "book-expert-section",
        input.scriptBookId,
        target.draft.id,
        section.id
      ]
        .map(encodeURIComponent)
        .join(":");
      const row = await until(
        () =>
          document.querySelector<HTMLButtonElement>(
            `[data-resource-id="${rowId}"]`
          ),
        "saved episode tree"
      );
      row.click();
      await until(
        () =>
          [...document.querySelectorAll(".section-tab")].some((node) =>
            node.textContent?.includes("第一集（空白稿）")
          ),
        "empty default episode remains distinguishable"
      );
      await until(
        () =>
          document.querySelector(
            '.webnovel-polish-menu [aria-label="剧本精修"]'
          ),
        "screenplay editing actions"
      );
      async function area(name: string) {
        const tab = await until(
          () =>
            [
              ...document.querySelectorAll<HTMLButtonElement>(
                ".long-conversation-tabs .mode-option"
              )
            ].find(
              (node) => !node.disabled && node.textContent?.includes(name)
            ),
          name
        );
        if (!tab.classList.contains("is-active")) tab.click();
        await until(() => tab.classList.contains("is-active"), `open ${name}`);
      }
      if (input.phase === "records") {
        const header = await until(
          () =>
            document.querySelector<HTMLElement>(
              ".conversation-header.has-role-tabs"
            ),
          "writing record controls"
        );
        for (const width of [320, 480]) {
          header.style.maxWidth = `${width}px`;
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const bounds = header.getBoundingClientRect();
          const labels = [
            ...header.querySelectorAll<HTMLElement>(".mode-copy strong")
          ];
          const actions = [
            ...header.querySelectorAll<HTMLElement>(".header-text-button")
          ];
          if (
            labels.length !== 2 ||
            labels.some(
              (label) =>
                !label.offsetWidth || label.scrollWidth > label.clientWidth
            ) ||
            actions.some(
              (action) =>
                action.offsetHeight > bounds.height ||
                action.getBoundingClientRect().right > bounds.right + 1
            )
          )
            throw new Error(
              `Writing tabs or actions clipped at ${width}: ${JSON.stringify({ width: bounds.width, labels: labels.map((label) => [label.clientWidth, label.scrollWidth]), buttons: actions.map((action) => [action.offsetHeight, action.getBoundingClientRect().right - bounds.right]) })}`
            );
        }
        header.style.removeProperty("max-width");
        await area("规划栏");
        await until(
          () => document.body.innerText.includes("来客的动机是找回姐姐"),
          "restored planning record"
        );
        await area("正文栏");
        await until(
          () =>
            document.body.innerText.includes("三集候选对白4") &&
            document.body.innerText.includes("未采纳的草稿"),
          "restored manuscript record"
        );
        if (document.querySelector(".edit-review-button"))
          throw new Error("Reopened record contains live approvals");
        return { recordsRestored: true };
      }
      await send("继续第一集，保留已保存正文，补来客的回应。");
      await review("accept");
      await until(
        async () =>
          (await body(section.body.id)) ===
          `${revised}\n来客：我没有忘记约定。`,
        "continued episode saved"
      );
      await area("正文栏");
      const composer =
        document.querySelector<HTMLTextAreaElement>(".composer textarea")!;
      const note = "留在正文输入框，不要发送";
      composer.value = note;
      composer.dispatchEvent(new Event("input", { bubbles: true }));
      await area("规划栏");
      await send("再帮我写三集剧本，我先看草稿。");
      await until(
        () =>
          document
            .querySelector(".writing-transfer")
            ?.textContent?.includes("正文") &&
          document.querySelector(".edit-review-button.is-reject"),
        "manuscript proposal in planning"
      );
      const count = target.draft.sections.length;
      if (
        (await book()).draft.sections.length !== count ||
        !document
          .querySelector(".long-conversation-tabs .mode-option.is-active")
          ?.textContent?.includes("规划栏")
      )
        throw new Error("Transfer changed tab or saved before approval");
      await review("reject");
      await until(
        () => document.body.innerText.includes("三集提案已拒绝"),
        "declined in planning"
      );
      await area("正文栏");
      await until(
        () =>
          document.body.innerText.includes("三集候选对白4") &&
          document.body.innerText.includes("未采纳的草稿"),
        "three episode record in manuscript"
      );
      if (
        document.querySelector<HTMLTextAreaElement>(".composer textarea")
          ?.value !== note ||
        document.querySelector(".edit-review-button") ||
        (await book()).draft.sections.length !== count
      )
        throw new Error("Duplicate approval, draft loss or rejected write");
      await send("只讨论来客的动机，先不要执笔。");
      await until(
        () => document.body.innerText.includes("来客的动机是找回姐姐"),
        "planning reply in manuscript"
      );
      await area("规划栏");
      await until(
        () => document.body.innerText.includes("来客的动机是找回姐姐"),
        "planning record"
      );
      const after = await api.long.readDocument({
        bookId: input.sourceBookId,
        fileId: sourceFileId,
        offset: 0,
        maxCharacters: 12000
      });
      if (after.content !== sourceText.content)
        throw new Error("Writing changed original");
      return {
        status: "ok",
        reopenedAndContinued: true,
        twoWayWritingHandoff: true,
        originalPreserved: true,
        sectionId: section.id
      };
    }
    const root = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          `[data-resource-id="long-book:${input.sourceBookId}"]`
        ),
      "original root"
    );
    if (root.getAttribute("aria-expanded") !== "true") root.click();
    const draft = await until(
      () =>
        document.querySelector<HTMLButtonElement>(
          `[data-resource-id="long-book:${input.sourceBookId}:root:draft"]`
        ),
      "original draft"
    );
    draft.click();
    await send(
      "现在按已确认方案和原著写第一集《雨夜铜铃》，交提案审阅。",
      ".long-agent-column"
    );
    await until(
      () =>
        events.some(
          (event) =>
            event.type === "tool.execution_completed" &&
            event.payload.toolName === "create"
        ),
      "automatic writing after handoff"
    );
    if (
      !document
        .querySelector(".long-conversation-tabs .mode-option.is-active")
        ?.textContent?.includes("正文栏")
    )
      throw new Error("Explicit screenplay task did not enter drafting");
    await editCandidate("铜铃响了一声", first);
    if (
      (await book()).draft.sections.some(
        (section) => section.title === "第1集 雨夜铜铃"
      )
    )
      throw new Error("Episode landed before review");
    await review("accept");
    const section = await until(
      async () =>
        (await book()).draft.sections.find(
          (section) => section.title === "第1集 雨夜铜铃"
        ),
      "created episode saved"
    );
    if ((await body(section.body.id)) !== first)
      throw new Error("Accepted create lost episode text");
    return {
      status: "ok",
      explicitTaskContinued: true,
      inDraftingConversation: true,
      creationReviewed: true,
      sectionId: section.id
    };
  } finally {
    unsubscribe();
  }
}
