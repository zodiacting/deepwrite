import { z } from "zod";
import {
  ExternalGetLibraryInputSchema,
  ExternalGetWorkInputSchema,
  ExternalListLibrariesInputSchema,
  ExternalListWorksInputSchema,
  ExternalReadDocumentInputSchema,
  ExternalReadEntryInputSchema,
  ExternalSearchTextInputSchema
} from "./read-tools";
import {
  ExternalAgentRunInputSchema,
  ExternalAnswerAgentQuestionInputSchema,
  ExternalOpenInAppInputSchema,
  ExternalRunAgentInputSchema
} from "./run-tools";

export const GetAppStatusResultSchema = z
  .object({
    appVersion: z.string().min(1),
    protocolVersion: z.number().int().positive(),
    platform: z.string().min(1),
    rendererReady: z.boolean(),
    activeRunCount: z.number().int().nonnegative(),
    permissionMode: z.string().min(1),
    crossStageAutoApprove: z.boolean()
  })
  .strict();
export type GetAppStatusResult = z.infer<typeof GetAppStatusResultSchema>;

export interface ExternalControlToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: z.ZodType;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}

const readOnly = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false
};
const action = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false
};

/** Explicit capability list: direct writes, deletions and account APIs are absent. */
export const EXTERNAL_CONTROL_TOOLS: readonly ExternalControlToolDefinition[] =
  [
    {
      name: "get_app_status",
      title: "Get 毛毛写作 status",
      description:
        "Read app readiness and the current approval settings. Call first; starts the local app if needed.",
      inputSchema: z.object({}).strict(),
      annotations: readOnly
    },
    {
      name: "list_works",
      title: "List works",
      description: "List local short stories, scripts and long novels.",
      inputSchema: ExternalListWorksInputSchema,
      annotations: readOnly
    },
    {
      name: "get_work",
      title: "Get work structure",
      description:
        "Read stages, document ids and linked local libraries; does not include document text.",
      inputSchema: ExternalGetWorkInputSchema,
      annotations: readOnly
    },
    {
      name: "read_document",
      title: "Read a document",
      description:
        "Read a document page. Continue with nextOffset until null for the complete text.",
      inputSchema: ExternalReadDocumentInputSchema,
      annotations: readOnly
    },
    {
      name: "search_text",
      title: "Search local text",
      description:
        "Find snippets in exactly one workId or libraryId. This searches local writing, not the web.",
      inputSchema: ExternalSearchTextInputSchema,
      annotations: readOnly
    },
    {
      name: "list_libraries",
      title: "List local libraries",
      description:
        "List local material and skill libraries. Does not expose cloud skill bodies.",
      inputSchema: ExternalListLibrariesInputSchema,
      annotations: readOnly
    },
    {
      name: "get_library",
      title: "Get local library structure",
      description: "Read a local library's entry list, without entry text.",
      inputSchema: ExternalGetLibraryInputSchema,
      annotations: readOnly
    },
    {
      name: "read_entry",
      title: "Read a local entry",
      description:
        "Read a local entry or library overview in pages. Continue with nextOffset until null.",
      inputSchema: ExternalReadEntryInputSchema,
      annotations: readOnly
    },
    {
      name: "open_in_app",
      title: "Open in 毛毛写作",
      description: "Show exactly one workId or libraryId in the app.",
      inputSchema: ExternalOpenInAppInputSchema,
      annotations: { ...readOnly, readOnlyHint: false }
    },
    {
      name: "run_agent",
      title: "Run 毛毛写作's agent",
      description:
        "Ask the app's built-in agent to work on one target using its existing cloud account, model and current approval settings. Never forces automatic approval. Poll get_agent_run; waiting_for_user requires the human to review proposals in 毛毛写作. May consume the user's model quota.",
      inputSchema: ExternalRunAgentInputSchema,
      annotations: { ...action, destructiveHint: true, openWorldHint: true }
    },
    {
      name: "get_agent_run",
      title: "Get agent run",
      description:
        "Reads status, latest reply, trace-based toolUsage (including child tools; directSucceeded and normalizedSucceeded partition successes; durationMs is cumulative tool time) and lastCompletedTool. After restart it can reopen the original target/session; interrupted means check saved changes and continue with run_agent using the same sessionId, never blindly replay the whole task. waiting_for_input means the agent asked something: answer it with answer_agent_question, asking the user if needed. waiting_for_user means the user must act in 毛毛写作.",
      inputSchema: ExternalAgentRunInputSchema,
      annotations: readOnly
    },
    {
      name: "answer_agent_question",
      title: "Answer an agent question",
      description:
        "Answer ask_user_question clarification questions for an external run. This cannot approve cross-stage writes, prompt changes, draw selections or edit reviews; waiting_for_user requires the human to act in 毛毛写作.",
      inputSchema: ExternalAnswerAgentQuestionInputSchema,
      annotations: action
    },
    {
      name: "stop_agent_run",
      title: "Stop an agent run",
      description: "Stop an external run. Already saved changes are retained.",
      inputSchema: ExternalAgentRunInputSchema,
      annotations: action
    }
  ];

export function findExternalControlTool(
  name: string
): ExternalControlToolDefinition | undefined {
  return EXTERNAL_CONTROL_TOOLS.find((tool) => tool.name === name);
}

export function externalControlToolInputJsonSchema(
  tool: ExternalControlToolDefinition
): { type: "object" } & Record<string, unknown> {
  const { $schema: _draft, ...schema } = z.toJSONSchema(tool.inputSchema);
  return { ...schema, type: "object" };
}
