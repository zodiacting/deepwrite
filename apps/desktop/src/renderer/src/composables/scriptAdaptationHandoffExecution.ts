import type { Ref } from "vue";
import type { AgentTeamRunMode, ScriptBook } from "@maomaoxiezuo/contracts";
import {
  activeAgentTeams,
  createShortWorkspaceContentRevision
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { formatError, getErrorDetail } from "../i18n/errors";
import type {
  ScriptAdaptationHandoffOptions,
  ScriptAdaptationHandoffPorts
} from "./scriptAdaptationHandoff";

const t = createScopedTranslator("workspace.scriptAdaptation");

// Only an explicit legacy transformation handoff supplies a document. Ordinary
// discussions stay in their source session, accessible through its existing ID.
async function retainPlanningReference(
  api: NonNullable<ReturnType<ScriptAdaptationHandoffPorts["api"]>>,
  book: ScriptBook,
  notes: string,
  current: () => boolean
) {
  const marker = `<!-- adaptation-reference:${createShortWorkspaceContentRevision(notes)} -->`;
  const records = await api.catalog.readDocument({
    projectId: book.id,
    target: "document",
    documentId: "adaptation_sources"
  });
  if (!current() || records.content.includes(marker))
    return records.projectRevision;
  const result = await api.catalog.saveDocument({
    bookId: book.id,
    documentId: "adaptation_sources",
    content: [records.content, marker, t("legacyReference"), notes].join(
      "\n\n"
    ),
    baseRevision: records.revision,
    baseProjectRevision: records.projectRevision
  });
  return result.projectRevision;
}

export async function executeScriptAdaptationHandoff(
  ports: ScriptAdaptationHandoffPorts,
  pending: Ref<boolean>,
  bookId: string,
  options: ScriptAdaptationHandoffOptions = {}
): Promise<void> {
  const api = ports.api();
  if (!api) return ports.warn(t("desktopOnly"));
  const conversation = ports.conversation(bookId);
  if (conversation?.busy || conversation?.pendingReview)
    return ports.warn(t("finishRun"));
  const source = ports.source(bookId);
  if (!source) return ports.warn(t("sourceUnavailable"));
  let created: ScriptBook | null = null;
  const isCurrent = () => options.isCurrent?.() ?? true;
  try {
    if (!(await ports.saveSource(bookId))) return;
    if (!isCurrent()) return;
    const snapshot = await api.catalog.index();
    if (!isCurrent()) return;
    const existingIndex = snapshot.books.find(
      (book) =>
        book.bookType === "script" &&
        book.adaptationSource?.bookId === bookId &&
        !book.adaptationSource.storyBlockPackId
    );
    if (existingIndex?.bookType === "script") {
      const prepared = await api.catalog.prepareScriptAdaptation({
        bookId: existingIndex.id
      });
      if (!isCurrent()) return;
      if (prepared.bookType !== "script")
        throw new Error(t("sourceUnavailable"));
      const existing = prepared;
      let projectRevision = existing.projectRevision;
      if (options.planningNotes)
        projectRevision = await retainPlanningReference(
          api,
          existing,
          options.planningNotes,
          isCurrent
        );
      if (!isCurrent()) return;
      if (
        conversation &&
        existing.adaptationSource?.sessionId !== conversation.sessionId
      ) {
        await api.catalog.updateBook({
          bookId: existing.id,
          baseProjectRevision: projectRevision,
          adaptationSource: {
            ...existing.adaptationSource!,
            sessionId: conversation.sessionId,
            sessionIds: [
              ...new Set([
                ...(existing.adaptationSource?.sessionIds ?? []),
                ...(existing.adaptationSource?.sessionId
                  ? [existing.adaptationSource.sessionId]
                  : []),
                conversation.sessionId
              ])
            ]
          }
        });
      }
      if (isCurrent()) {
        const targetMode: AgentTeamRunMode =
          options.teamMode ?? conversation?.teamMode ?? "team";
        if (!(await ports.open(existing, targetMode)))
          return ports.warn(t("openPaused"));
        if (options.writingTask)
          await ports.resume?.(existing.id, options.writingTask);
      }
      return;
    }
    const catalog = await api.agentTeams.list();
    if (!isCurrent()) return;
    const teamIds = activeAgentTeams(catalog, "long", bookId)
      .teams.filter((team) => team.workspaceType === "script")
      .map((team) => team.id);
    const skills = {
      ...source.linkedSkillIdsByKind,
      general: [
        ...new Set([
          ...source.linkedSkillIdsByKind.general,
          ...(conversation?.cloudSkillIds ?? []).map((id) => `cloud:${id}`)
        ])
      ]
    };
    created = await api.catalog.createScriptBook({
      title: t("scriptTitle", { title: source.title }).slice(0, 240),
      genre: "其他",
      linkedSkillIdsByKind: skills,
      ...(source.linkedMaterialIdsByKind
        ? { linkedMaterialIdsByKind: source.linkedMaterialIdsByKind }
        : {}),
      adaptation: {
        source: {
          bookId,
          title: source.title,
          ...(conversation ? { sessionId: conversation.sessionId } : {})
        },
        planningNotes: ""
      }
    });
    if (!created) return;
    if (options.planningNotes && isCurrent()) {
      const prepared = await api.catalog.prepareScriptAdaptation({
        bookId: created.id
      });
      if (prepared.bookType !== "script" || prepared.id !== created.id)
        throw new Error(t("sourceUnavailable"));
      await retainPlanningReference(
        api,
        prepared,
        options.planningNotes,
        isCurrent
      );
    }
    if (teamIds.length) {
      try {
        ports.teamCatalogChanged(
          await api.agentTeams.setBookBinding({
            bookId: created.id,
            workspaceType: "script",
            teamIds
          })
        );
      } catch (error) {
        ports.warn(formatError(error, t("teamBindingFailed")));
      }
    }
    if (!isCurrent()) return;
    const targetMode: AgentTeamRunMode =
      options.teamMode ?? conversation?.teamMode ?? "team";
    if (!(await ports.open(created, targetMode)))
      return ports.warn(t("openPaused"));
    if (options.writingTask)
      await ports.resume?.(created.id, options.writingTask);
    ports.success(t("created"));
  } catch (error) {
    const message = formatError(
      error,
      t(created ? "createdButOpenFailed" : "failed")
    );
    const detail = getErrorDetail(error);
    ports.warn(
      detail && detail !== message ? `${message}：${detail}` : message
    );
  } finally {
    pending.value = false;
  }
}
