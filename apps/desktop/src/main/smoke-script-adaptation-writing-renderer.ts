import type {
  MaomaoxiezuoApi,
  SystemEventEnvelope
} from "@maomaoxiezuo/contracts";

/** Isolated real composer/proposal/Core check; never bypasses the review UI. */
export async function scriptAdaptationWritingUiSmoke(input: {
  sourceBookId: string;
  scriptBookId: string;
  sectionId?: string;
  phase?: "edit" | "reopen";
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
    while (Date.now() < deadline) {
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
      `Adaptation writing: ${label}; ${document.querySelector(".conversation-panel")?.textContent?.slice(-1800) ?? document.body.textContent?.slice(-1200)}`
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
  const revised = `${first}\n△她握紧铜铃。`;
  try {
    if (input.sectionId) {
      const target = await book();
      const section = target.draft.sections.find(
        (section) => section.id === input.sectionId
      );
      if (
        !section ||
        (await body(section.body.id)) !==
          (input.phase === "edit" ? first : revised)
      )
        throw new Error("Reopen lost the accepted screenplay");
      if (input.phase === "edit") {
        await send("先提议修改少女对白，等我审阅。");
        await review("reject");
        if ((await body(section.body.id)) !== first)
          throw new Error("Rejected edit changed saved screenplay");
        await send("保留少女对白，补上握铃动作，交我审阅。");
        await review("accept");
        await until(
          async () => (await body(section.body.id)) === revised,
          "accepted edit saved"
        );
        return {
          status: "ok",
          rejectionPreserved: true,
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
      await send("继续第一集，保留已保存正文，补来客的回应。");
      await review("accept");
      await until(
        async () =>
          (await body(section.body.id)) ===
          `${revised}\n来客：我没有忘记约定。`,
        "continued episode saved"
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
      creationReviewed: true,
      sectionId: section.id
    };
  } finally {
    unsubscribe();
  }
}
