import { randomUUID } from "node:crypto";
import {
  createEnvelope,
  LongReadDocumentResultSchema,
  LongWorkspaceIndexResultSchema,
  createLongWorkspaceNavigationSnapshot,
  longChapterBodyFileId,
  longChapterCardFileId
} from "@maomaoxiezuo/contracts";
import type { AgentRunAssembly } from "./kernel/run-plan";
import type { AgentRunInput } from "./runtime-types";
import { draftingLongState } from "./drafting-long-state";
import { optional, render } from "./drafting-context-preview";
import { createWritingReader } from "./short-agent-tools/core-reader";

async function longPreview(
  input: AgentRunInput,
  signal: AbortSignal
): Promise<string> {
  const workspace = input.workspaceContext?.longWorkspace;
  const execute = input.longCommandExecutor;
  if (!workspace?.activeChapterCardId || !execute) return "";
  const context = {
    runId: input.runId,
    sessionId: input.sessionId,
    resourceId: workspace.bookId
  };
  const indexPromise = optional(async () => {
    const reply = await execute(
      createEnvelope(
        "long.getWorkspaceIndex",
        { bookId: workspace.bookId },
        { id: randomUUID(), context }
      ),
      signal
    );
    if (reply.status !== "accepted") return undefined;
    const result = LongWorkspaceIndexResultSchema.parse(reply.payload);
    if (
      result.bookId !== workspace.bookId ||
      result.workspaceIndex.bookId !== workspace.bookId
    )
      return undefined;
    return result.workspaceIndex;
  });
  let navigation = workspace.navigation;
  if (
    !navigation.chapterCards.some(
      (card) => card.id === workspace.activeChapterCardId
    )
  ) {
    const index = await indexPromise;
    if (!index) return "";
    navigation = createLongWorkspaceNavigationSnapshot(index);
  }
  const volumeOrder = new Map(
    navigation.volumes.map((volume) => [volume.id, volume.order])
  );
  const chapters = [...navigation.chapterCards].sort(
    (a, b) =>
      (volumeOrder.get(a.volumeId) ?? Infinity) -
        (volumeOrder.get(b.volumeId) ?? Infinity) ||
      a.narrativeOrder - b.narrativeOrder ||
      a.id.localeCompare(b.id)
  );
  const active = chapters.findIndex(
    (card) => card.id === workspace.activeChapterCardId
  );
  if (active < 0) return "";
  const read = async (
    fileId: string,
    offset: number,
    maxCharacters: number
  ) => {
    const reply = await execute(
      createEnvelope(
        "long.readDocument",
        { bookId: workspace.bookId, fileId, offset, maxCharacters },
        { id: randomUUID(), context }
      ),
      signal
    );
    if (reply.status !== "accepted") throw new Error("Preview rejected");
    const page = LongReadDocumentResultSchema.parse(reply.payload);
    if (
      page.bookId !== workspace.bookId ||
      page.file.id !== fileId ||
      page.offset !== offset ||
      Array.from(page.content).length > maxCharacters
    )
      throw new Error("Unexpected preview");
    return page;
  };
  const card = async () => {
    const page = await read(
      longChapterCardFileId(workspace.activeChapterCardId!),
      0,
      2_500
    );
    return page.content.trim()
      ? `[Active chapter card: ${workspace.activeChapterCardId}]\n${page.content.slice(0, 2_500)}`
      : "";
  };
  const tail = async (chapterId: string, label: string) => {
    const fileId = longChapterBodyFileId(chapterId);
    const probe = await read(fileId, 0, 1);
    if (!probe.totalCharacters) return "";
    const page = await read(
      fileId,
      Math.max(0, probe.totalCharacters - 1_200),
      1_200
    );
    if (
      probe.file.updatedAt !== page.file.updatedAt ||
      probe.totalCharacters !== page.totalCharacters ||
      page.nextOffset !== null
    )
      return "";
    return page.content.trim()
      ? `[${label}: ${chapterId}/body]\n${page.content.slice(-1_200)}`
      : "";
  };
  const [cardText, prevTail, activeTail] = await Promise.all([
    optional(card),
    active > 0
      ? optional(() => tail(chapters[active - 1]!.id, "Previous chapter tail"))
      : undefined,
    optional(() => tail(workspace.activeChapterCardId!, "Active chapter tail"))
  ]);
  const state = await optional(async () =>
    draftingLongState(
      await indexPromise,
      workspace.activeChapterCardId!,
      {
        card: cardText ?? "",
        prevTail: prevTail ?? "",
        activeTail: activeTail ?? ""
      },
      read,
      input.promptLocale
    )
  );
  return render(input, [cardText, prevTail, activeTail, state], 6_500);
}

async function writingPreview(
  input: AgentRunInput,
  signal: AbortSignal
): Promise<string> {
  const script = input.workspaceContext?.scriptWorkspace;
  const workspace = script ?? input.workspaceContext?.shortWorkspace;
  if (!workspace?.activeSectionId) return "";
  const sections = workspace.expertDraft.sections;
  const active = sections.findIndex(
    (section) => section.id === workspace.activeSectionId
  );
  if (active < 0) return "";
  const reader =
    workspace.readSource === "core"
      ? createWritingReader(input, workspace.id, script ? "script" : "short")
      : undefined;
  if (workspace.readSource === "core" && !reader) return "";
  const tail = async (index: number, label: string) => {
    const section = sections[index]!;
    let content = section.body.content;
    if (reader) {
      const id = section.body.documentId;
      const probe = await reader.file(id, { offset: 0, limit: 1 }, signal);
      if (probe.id !== id || probe.content.length > 1) return "";
      if (!probe.length) return "";
      const offset = Math.max(0, probe.length - 1_200);
      const page = await reader.file(id, { offset, limit: 1_200 }, signal);
      if (
        page.id !== id ||
        probe.revision !== page.revision ||
        probe.length !== page.length ||
        page.content.length !== page.length - offset
      )
        return "";
      content = page.content;
    }
    return content.trim()
      ? `[${label}: ${section.id}/body]\n${content.slice(-1_200)}`
      : "";
  };
  return render(
    input,
    await Promise.all([
      active > 0
        ? optional(() => tail(active - 1, "Previous section tail"))
        : undefined,
      optional(() => tail(active, "Active section tail"))
    ]),
    3_500
  );
}

/** Private per-run previews use Core directly, never writing-tool read evidence. */
export function draftingContextPreparation(
  input: AgentRunInput
): AgentRunAssembly["prepareInstructions"] {
  if (
    !input.workspaceContext?.longWorkspace?.activeChapterCardId &&
    !input.workspaceContext?.shortWorkspace?.activeSectionId &&
    !input.workspaceContext?.scriptWorkspace?.activeSectionId
  )
    return undefined;
  return async ({ signal }) => {
    const previewSignal = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
    // Bound even an executor that ignores AbortSignal; late reads have no effects.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        optional(() =>
          input.workspaceContext?.longWorkspace
            ? longPreview(input, previewSignal)
            : writingPreview(input, previewSignal)
        ).then((text) => text ?? ""),
        new Promise<string>((resolve) => {
          timer = setTimeout(() => resolve(""), 5_000);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}
