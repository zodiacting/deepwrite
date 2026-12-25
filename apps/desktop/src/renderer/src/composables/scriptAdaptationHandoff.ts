import { ref } from "vue";
import type {
  AgentTeamCatalogView,
  AgentTeamRunMode,
  LongBookSummary,
  MaomaoxiezuoApi,
  ScriptBook
} from "@maomaoxiezuo/contracts";
import type { ChatMessage } from "../types/conversation";

export interface ScriptAdaptationHandoffPorts {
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
  open(book: ScriptBook, teamMode?: AgentTeamRunMode): Promise<boolean>;
  resume?(bookId: string, task: string): void | Promise<void>;
  warn(message: string): void;
  success(message: string): void;
}

export interface ScriptAdaptationHandoffOptions {
  preferExisting?: boolean;
  planningNotes?: string;
  teamMode?: AgentTeamRunMode;
  handoffId?: string;
  isCurrent?: () => boolean;
  writingTask?: string;
}

export function createScriptAdaptationHandoff(
  ports: ScriptAdaptationHandoffPorts
) {
  const pending = ref(false);
  async function start(
    bookId: string,
    options: ScriptAdaptationHandoffOptions = {}
  ): Promise<void> {
    if (pending.value) return;
    pending.value = true;
    try {
      const { executeScriptAdaptationHandoff } =
        await import("./scriptAdaptationHandoffExecution");
      await executeScriptAdaptationHandoff(ports, pending, bookId, options);
    } finally {
      pending.value = false;
    }
  }
  return { pending, start };
}
