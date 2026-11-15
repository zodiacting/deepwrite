import { ref } from "vue";
import type {
  AgentTeamCatalogView,
  AgentTeamRunMode,
  LongBookSummary,
  MaomaoxiezuoApi,
  ScriptBook
} from "@maomaoxiezuo/contracts";
import type { ChatMessage } from "../types/conversation";
import { activeAgentTeams } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { formatError } from "../i18n/errors";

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
  warn(message: string): void;
  success(message: string): void;
}) {
  const pending = ref(false);
  async function start(bookId: string): Promise<void> {
    if (pending.value) return;
    const api = ports.api();
    if (!api) return ports.warn(t("desktopOnly"));
    const conversation = ports.conversation(bookId);
    if (conversation?.busy || conversation?.pendingReview)
      return ports.warn(t("finishRun"));
    const source = ports.source(bookId);
    if (!source) return ports.warn(t("sourceUnavailable"));
    const planningNotes = adaptationPlanningNotes(
      source.title,
      conversation?.messages ?? []
    );
    pending.value = true;
    let created: ScriptBook | null = null;
    try {
      if (!(await ports.saveSource(bookId))) return;
      const snapshot = await api.catalog.index();
      const existing = snapshot.books.find(
        (book) =>
          book.bookType === "script" &&
          book.adaptationSource?.bookId === bookId &&
          book.adaptationSource?.sessionId === conversation?.sessionId
      );
      if (existing?.bookType === "script") {
        await ports.open(existing);
        return;
      }
      const catalog = await api.agentTeams.list();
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
      await ports.open(created, conversation?.teamMode);
      ports.success(t("created"));
    } catch (error) {
      ports.warn(
        formatError(error, t(created ? "createdButOpenFailed" : "failed"))
      );
    } finally {
      pending.value = false;
    }
  }
  return { pending, start };
}
