import {
  applyWritingContextPolicy,
  writingContextRole,
  type WritingContextRole
} from "./writing-context-policy";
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
import {
  loadBookChapterStyleAnchor,
  loadUserStyleExemplarContext
} from "./writer-style-exemplar";

const CHAPTER_CARD_ID_PATTERN = /\bchapter_[A-Za-z0-9_-]{3,}\b/u;

function orderedLongChapters(
  navigation: NonNullable<
    NonNullable<AgentRunInput["workspaceContext"]>["longWorkspace"]
  >["navigation"]
) {
  const volumeOrder = new Map(
    navigation.volumes.map((volume) => [volume.id, volume.order])
  );
  return [...navigation.chapterCards].sort(
    (a, b) =>
      (volumeOrder.get(a.volumeId) ?? Infinity) -
        (volumeOrder.get(b.volumeId) ?? Infinity) ||
      a.narrativeOrder - b.narrativeOrder ||
      a.id.localeCompare(b.id)
  );
}

function pickFallbackLongChapterId(
  navigation: NonNullable<
    NonNullable<AgentRunInput["workspaceContext"]>["longWorkspace"]
  >["navigation"],
  hintText?: string
): string | undefined {
  const chapters = orderedLongChapters(navigation);
  if (chapters.length === 0) return undefined;
  const hintedId = hintText?.match(CHAPTER_CARD_ID_PATTERN)?.[0];
  if (hintedId && chapters.some((card) => card.id === hintedId)) {
    return hintedId;
  }
  const firstUnwritten = chapters.find((card) => card.bodyStatus !== "written");
  return (firstUnwritten ?? chapters.at(-1))?.id;
}

function pickFallbackWritingSectionId(
  sections: NonNullable<
    NonNullable<AgentRunInput["workspaceContext"]>["shortWorkspace"]
  >["expertDraft"]["sections"]
): string | undefined {
  if (sections.length === 0) return undefined;
  const firstEmpty = sections.find((section) => !section.body.content.trim());
  return (firstEmpty ?? sections.at(-1))?.id;
}

async function longPreview(
  input: AgentRunInput,
  signal: AbortSignal,
  hintText?: string,
  options: DraftingContextPreparationOptions = {}
): Promise<string> {
  const workspace = input.workspaceContext?.longWorkspace;
  const execute = input.longCommandExecutor;
  if (!workspace || !execute) return "";
  const hintedId = hintText?.match(CHAPTER_CARD_ID_PATTERN)?.[0];
  const explicitTargetId = hintedId ?? workspace.activeChapterCardId;
  if (options.requireTarget && !explicitTargetId) {
    const directory = orderedLongChapters(workspace.navigation)
      .slice(0, 80)
      .map(
        (chapter) =>
          `- ${chapter.id}: ${chapter.title} [${chapter.bodyStatus ?? "unknown"}]`
      )
      .join("\n");
    return directory
      ? `[Long-workspace directory; choose a chapter before reading its body]\n${directory}`
      : "";
  }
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
    !explicitTargetId ||
    !navigation.chapterCards.some((card) => card.id === explicitTargetId)
  ) {
    const index = await indexPromise;
    if (index) {
      navigation = createLongWorkspaceNavigationSnapshot(index);
    } else if (
      explicitTargetId &&
      !navigation.chapterCards.some((card) => card.id === explicitTargetId)
    ) {
      return "";
    }
  }
  const chapters = orderedLongChapters(navigation);
  const targetChapterId =
    explicitTargetId && chapters.some((card) => card.id === explicitTargetId)
      ? explicitTargetId
      : pickFallbackLongChapterId(navigation, hintText);
  if (!targetChapterId) return "";
  const active = chapters.findIndex((card) => card.id === targetChapterId);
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
  let cardReminders: string | undefined;
  const card = async () => {
    const page = await read(longChapterCardFileId(targetChapterId), 0, 2_500);
    if (!page.content.trim()) return "";
    let reminders = "";
    if (page.nextOffset !== null) {
      const tailPage = await read(
        longChapterCardFileId(targetChapterId),
        Math.max(0, page.totalCharacters - 2_500),
        2_500
      );
      if (
        tailPage.file.updatedAt === page.file.updatedAt &&
        tailPage.totalCharacters === page.totalCharacters &&
        tailPage.nextOffset === null
      ) {
        const match =
          /(?:^|\n)[ \t]*(?:#{1,6}[ \t]+)?(?:\*\*|__)?(?:写作叮嘱|Writing reminders)(?:\*\*|__)?[ \t]*[:：]?[ \t]*(?:\n|(?=[^\s]))([\s\S]*)/iu.exec(
            tailPage.content
          );
        if (match) reminders = match[0].trim().slice(0, 1_000);
      }
    }
    if (reminders) cardReminders = `[Writing reminders]\n${reminders}`;
    return `[Active chapter card: ${targetChapterId}]\n${page.content.slice(0, 2_500)}`;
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
    optional(() => tail(targetChapterId, "Active chapter tail"))
  ]);
  const state = await optional(async () =>
    draftingLongState(
      await indexPromise,
      targetChapterId,
      {
        card: cardText ?? "",
        prevTail: prevTail ?? "",
        activeTail: activeTail ?? ""
      },
      read,
      input.promptLocale
    )
  );
  return render(
    input,
    [cardText, cardReminders, prevTail, activeTail, state],
    6_500
  );
}

export interface DraftingContextPreparationOptions {
  /** Do not guess a chapter when the user has not identified one. */
  requireTarget?: boolean;
  role?: WritingContextRole;
}

async function writingPreview(
  input: AgentRunInput,
  signal: AbortSignal
): Promise<string> {
  const script = input.workspaceContext?.scriptWorkspace;
  const workspace = script ?? input.workspaceContext?.shortWorkspace;
  if (!workspace) return "";
  const sections = workspace.expertDraft.sections;
  const targetSectionId =
    workspace.activeSectionId ?? pickFallbackWritingSectionId(sections);
  if (!targetSectionId) return "";
  const active = sections.findIndex(
    (section) => section.id === targetSectionId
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
  input: AgentRunInput,
  hintText?: string,
  options: DraftingContextPreparationOptions = {}
): AgentRunAssembly["prepareInstructions"] {
  const role =
    options.role ??
    writingContextRole({
      ...input,
      prompt: hintText ?? input.prompt
    });
  if (role === "planning" || role === "local_polish") return undefined;
  input = applyWritingContextPolicy(
    { ...input, prompt: hintText ?? input.prompt },
    role
  );
  const longWorkspace = input.workspaceContext?.longWorkspace;
  const shortWorkspace = input.workspaceContext?.shortWorkspace;
  const scriptWorkspace = input.workspaceContext?.scriptWorkspace;
  const hasWorkspaceTarget = Boolean(
    longWorkspace?.activeChapterCardId ||
    longWorkspace?.navigation.chapterCards.length ||
    (longWorkspace && hintText && CHAPTER_CARD_ID_PATTERN.test(hintText)) ||
    shortWorkspace?.activeSectionId ||
    shortWorkspace?.expertDraft.sections.length ||
    scriptWorkspace?.activeSectionId ||
    scriptWorkspace?.expertDraft.sections.length
  );
  const hasPotentialStyleMaterial =
    role === "drafting" &&
    Boolean(
      input.workspaceContext?.attachedMaterials?.length ||
      input.workspaceContext?.materialCatalog?.entries?.length ||
      loadBookChapterStyleAnchor(input)
    );
  if (!hasWorkspaceTarget && !hasPotentialStyleMaterial) return undefined;
  return async ({ signal }) => {
    const previewSignal = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
    // Bound even an executor that ignores AbortSignal; late reads have no effects.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        Promise.all([
          hasWorkspaceTarget
            ? optional(() =>
                longWorkspace
                  ? longPreview(input, previewSignal, hintText, options)
                  : writingPreview(input, previewSignal)
              ).then((text) => text ?? "")
            : Promise.resolve(""),
          hasPotentialStyleMaterial
            ? optional(() =>
                loadUserStyleExemplarContext(input, previewSignal)
              ).then((text) => text ?? "")
            : Promise.resolve("")
        ]).then(([workspacePreview, styleExemplar]) =>
          [workspacePreview, styleExemplar].filter(Boolean).join("\n\n")
        ),
        new Promise<string>((resolve) => {
          timer = setTimeout(() => resolve(""), 5_000);
        })
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}
