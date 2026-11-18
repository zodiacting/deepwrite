import { ref } from "vue";
import type {
  AgentTeamCatalogView,
  AgentTeamRunMode,
  LongBookSummary,
  MaomaoxiezuoApi,
  ScriptBook
} from "@maomaoxiezuo/contracts";
import type { ChatMessage } from "../types/conversation";
import {
  activeAgentTeams,
  createShortWorkspaceContentRevision
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { formatError, getErrorDetail } from "../i18n/errors";

const t = createScopedTranslator("workspace.scriptAdaptation");

export function adaptationPlanningNotes(
  title: string,
  messages: readonly ChatMessage[]
): string {
  return [
    t("handoffTitle", { title }),
    t("handoffBoundary"),
    ...messages.flatMap((message) => [
      ...(message.content
        ? [
            `## ${message.role === "user" ? t("author") : t("studio")} · ${message.createdAt}`,
            message.content
          ]
        : []),
      ...(message.subagentRuns ?? []).flatMap((run) => [
        `### ${run.name} · ${run.subagentRunId} · ${run.status}`,
        run.task,
        run.output || run.summary || "",
        ...(!run.result?.complete && run.resultSections
          ? Object.entries(run.resultSections).map(
              ([id, content]) => `#### ${id}\n\n${content}`
            )
          : [])
      ]),
      ...(message.subagentDraws ?? []).map(
        (draw) =>
          `${draw.name}: selected=${draw.selectedSubagentRunId ?? "pending"}; ${draw.reason ?? ""}`
      )
    ])
  ].join("\n\n");
}

export function createScriptAdaptationHandoff(ports: {
  api(): Pick<MaomaoxiezuoApi, "catalog" | "agentTeams"> | undefined;
  source(bookId: string): LongBookSummary | undefined;
  conversation(bookId: string):
    | {
        sessionId: string;
        busy: boolean;
        pendingReview: boolean;
        teamMode?: AgentTeamRunMode;
        messages: readonly ChatMessage[];
        cloudSkillIds: readonly string[];
      }
    | undefined;
  saveSource(bookId: string): Promise<boolean>;
  teamCatalogChanged(catalog: AgentTeamCatalogView): void;
  open(book: ScriptBook, teamMode?: AgentTeamRunMode): Promise<void>;
  resume?(bookId: string, task: string): void;
  warn(message: string): void;
  success(message: string): void;
}) {
  const pending = ref(false);
  async function start(
    bookId: string,
    options: {
      preferExisting?: boolean;
      planningNotes?: string;
      teamMode?: AgentTeamRunMode;
      handoffId?: string;
      isCurrent?: () => boolean;
      writingTask?: string;
    } = {}
  ): Promise<void> {
    if (pending.value) return;
    const api = ports.api();
    if (!api) return ports.warn(t("desktopOnly"));
    const conversation = ports.conversation(bookId);
    if (conversation?.busy || conversation?.pendingReview)
      return ports.warn(t("finishRun"));
    const source = ports.source(bookId);
    if (!source) return ports.warn(t("sourceUnavailable"));
    const notes =
      adaptationPlanningNotes(source.title, conversation?.messages ?? []) +
      (options.planningNotes ? `\n\n${options.planningNotes}` : "");
    const marker = `<!-- adaptation-handoff:${encodeURIComponent(conversation?.sessionId ?? bookId)}:${encodeURIComponent(options.handoffId ?? createShortWorkspaceContentRevision(notes))} -->`;
    const snapshotMarker = `<!-- adaptation-plan:${encodeURIComponent(conversation?.sessionId ?? bookId)}:${createShortWorkspaceContentRevision(notes)} -->`;
    const planningNotes = `${marker}\n${snapshotMarker}\n\n${notes}`;
    pending.value = true;
    let created: ScriptBook | null = null;
    const isCurrent = () => options.isCurrent?.() ?? true;
    try {
      if (!(await ports.saveSource(bookId))) return;
      if (!isCurrent()) return;
      const snapshot = await api.catalog.index();
      if (!isCurrent()) return;
      const existingIndex = snapshot.books.find(
        (book) =>
          book.bookType === "script" && book.adaptationSource?.bookId === bookId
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
        if (conversation?.messages.length || options.planningNotes) {
          const outline = await api.catalog.readDocument({
            projectId: existing.id,
            target: "document",
            documentId: "outline"
          });
          if (!isCurrent()) return;
          projectRevision = outline.projectRevision;
          if (
            !outline.content.includes(marker) &&
            !outline.content.includes(snapshotMarker)
          ) {
            const saved = await api.catalog.saveDocument({
              bookId: existing.id,
              documentId: "outline",
              content: [outline.content, planningNotes]
                .filter(Boolean)
                .join("\n\n"),
              baseRevision: outline.revision,
              baseProjectRevision: outline.projectRevision
            });
            projectRevision = saved?.projectRevision ?? projectRevision;
          }
        }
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
          await ports.open(
            existing,
            options.teamMode ?? conversation?.teamMode ?? "team"
          );
          if (options.writingTask)
            ports.resume?.(existing.id, options.writingTask);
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
          planningNotes
        }
      });
      if (!created) return;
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
      await ports.open(
        created,
        options.teamMode ?? conversation?.teamMode ?? "team"
      );
      if (options.writingTask) ports.resume?.(created.id, options.writingTask);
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
  return { pending, start };
}
