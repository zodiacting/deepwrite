import { scopedWritingTools } from "../writing-context-tools";
import type { MaterialQueryRunner } from "../material-query-runtime";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type {
  AgentWriteApprovalMode,
  CommandEnvelope,
  CommandResult,
  LongAgentProfile,
  BookPlotFusionRunPayload,
  BookPlotFusionTargetLink,
  LongConversationRole,
  LongChapterBodyChange,
  LongCharacterFileChange,
  LongCommitChapterInput,
  LongContinuityFileChange,
  LongWorkspaceCommandEnvelope,
  LongWorkspaceOperationBatch,
  LongWorkspaceRuntimeContext,
  LongWorldbuildingFileChange,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { createLongToolContext } from "./context";
import {
  buildLoadSkillTool,
  buildQueryLinkedMaterialEntriesTool
} from "./catalog-tools";
import { buildListTool } from "./tool-list";
import { buildReadTool } from "./tool-read";
import { buildSearchTool } from "./tool-search";
import { buildCreateTool } from "./tool-create";
import { buildEditTool } from "./tool-edit";
import { buildDeleteTool } from "./tool-delete";
import { buildLedgerCommitTool } from "./ledger-tools";
import { buildAskUserQuestionTool } from "./tool-ask-user-question";
import { buildRewriteSourceTool } from "./rewrite-source-tool";
import type { AgentUserInputRequester } from "../runtime-types";
import type { LongWorkspaceToolSharedState } from "./proposal-overlay";
import type { TeamDispatchToolsInput } from "../team-dispatch-guard";

export type LongQueryCommandEnvelope = Extract<
  LongWorkspaceCommandEnvelope,
  {
    type: "long.getWorkspaceIndex" | "long.readDocument" | "long.search";
  }
>;

export type LongCommandExecutor = (
  command: LongQueryCommandEnvelope,
  signal?: AbortSignal
) => Promise<CommandResult>;

export type LongAgentToolDetails =
  | { kind: "none" }
  | {
      kind: "long-mutation-proposal";
      bookLineBeforeText?: string;
      bookId: string;
      agentId: LongAgentProfile["id"];
      batch: LongWorkspaceOperationBatch;
      summary: string;
      fusionSourceNodeIds?: string[];
      fusionTargetLinks?: BookPlotFusionTargetLink[];
    }
  | {
      kind: "long-worldbuilding-file-proposal";
      bookId: string;
      agentId: LongAgentProfile["id"];
      batch: LongWorkspaceOperationBatch;
      summary: string;
      files: LongWorldbuildingFileChange[];
      fusionSourceNodeIds?: string[];
      fusionTargetLinks?: BookPlotFusionTargetLink[];
    }
  | {
      kind: "long-character-file-proposal";
      bookId: string;
      agentId: LongAgentProfile["id"];
      batch: LongWorkspaceOperationBatch;
      summary: string;
      files: LongCharacterFileChange[];
      fusionSourceNodeIds?: string[];
      fusionTargetLinks?: BookPlotFusionTargetLink[];
    }
  | {
      kind: "long-continuity-file-proposal";
      bookId: string;
      agentId: LongAgentProfile["id"];
      batch: LongWorkspaceOperationBatch;
      summary: string;
      files: LongContinuityFileChange[];
      fusionSourceNodeIds?: string[];
      fusionTargetLinks?: BookPlotFusionTargetLink[];
    }
  | {
      kind: "long-chapter-write-proposal";
      bookId: string;
      agentId: LongAgentProfile["id"];
      batch: LongWorkspaceOperationBatch;
      file: LongChapterBodyChange;
      summary: string;
      fusionSourceNodeIds?: string[];
      fusionTargetLinks?: BookPlotFusionTargetLink[];
    }
  | {
      kind: "long-ledger-commit-proposal";
      bookId: string;
      agentId: LongAgentProfile["id"];
      input: LongCommitChapterInput;
      summary: string;
    }
  | {
      kind: "long-continuity-commit-proposal";
      bookId: string;
      agentId: LongAgentProfile["id"];
      input: LongCommitChapterInput;
      files: LongContinuityFileChange[];
      summary: string;
    };

export interface BuildLongWorkspaceToolsInput extends TeamDispatchToolsInput {
  workspace: LongWorkspaceRuntimeContext;
  profile: LongAgentProfile;
  bookPlotFusionRun?: BookPlotFusionRunPayload | undefined;
  conversationRole?: LongConversationRole | undefined;
  /** Read scope may narrow to review inside either channel; mutations still use conversationRole. */
  reviewOnlyContext?: boolean;
  continuityTargetId?: string | undefined;
  sessionId: string;
  runId: string;
  writeApprovalMode?: AgentWriteApprovalMode;
  attachedSkills?: WorkspaceRuntimeContext["attachedSkills"];
  attachedMaterials?: WorkspaceRuntimeContext["attachedMaterials"];
  queryMaterials?: MaterialQueryRunner | undefined;
  executor?: LongCommandExecutor;
  rewriteSourceBlockExecutor?: (
    command: Extract<
      CommandEnvelope,
      { type: "storyBlockLibrary.getPack" | "storyBlockLibrary.readBlockText" }
    >,
    signal?: AbortSignal
  ) => Promise<CommandResult>;
  requestUserInput?: AgentUserInputRequester;
  includeAskUserQuestion?: boolean;
  sharedState?: LongWorkspaceToolSharedState;
  /** Called with a reset hook for when compaction drops earlier reads. */
  onContextCompacted?: (
    listener: (removedToolCallIds?: readonly string[]) => void
  ) => void;
}

/**
 * The unified long-form tool surface: five CRUD tools over every stage, plus
 * the material, skill and ledger-commit tools.
 */
export function buildLongWorkspaceTools(
  input: BuildLongWorkspaceToolsInput
): AgentTool[] {
  const ctx = createLongToolContext(input);
  const tools: AgentTool[] = [
    buildQueryLinkedMaterialEntriesTool(input),
    buildLoadSkillTool(input)
  ];
  if (input.includeAskUserQuestion !== false) {
    tools.push(buildAskUserQuestionTool(ctx));
  }
  if (ctx.capabilities.has("query_structure")) {
    tools.push(buildListTool(ctx), buildReadTool(ctx), buildSearchTool(ctx));
  }
  if (ctx.writableRoots.size > 0) {
    tools.push(buildCreateTool(ctx), buildEditTool(ctx), buildDeleteTool(ctx));
  }
  if (ctx.capabilities.has("commit_ledger")) {
    tools.push(buildLedgerCommitTool(ctx));
  }
  const rewriteTool = buildRewriteSourceTool({
    workspace: input.workspace,
    sessionId: input.sessionId,
    runId: input.runId,
    ...(input.rewriteSourceBlockExecutor
      ? { executor: input.rewriteSourceBlockExecutor }
      : {})
  });
  if (rewriteTool) tools.push(rewriteTool);
  const scope = input.reviewOnlyContext ? "review" : input.conversationRole;
  return scope && scope !== "auto" ? scopedWritingTools(tools, scope) : tools;
}

export { isLongAgentToolDetails } from "./tool-details";
export { createLongWorkspaceToolSharedState } from "./proposal-overlay";
export type { LongWorkspaceToolSharedState } from "./proposal-overlay";
export type {
  LongReadDocumentResult,
  LongSearchResult
} from "@maomaoxiezuo/contracts";
