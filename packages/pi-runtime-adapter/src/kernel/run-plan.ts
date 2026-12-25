import type { AgentWriteApprovalResponse } from "@maomaoxiezuo/contracts";
import type {
  AgentMessage,
  AgentTool,
  StreamFn,
  ThinkingLevel as PiThinkingLevel
} from "@earendil-works/pi-agent-core";
import type {
  Api,
  FauxResponseStep,
  Model,
  UserMessage
} from "@earendil-works/pi-ai";
import type {
  AgentProviderRuntimeConfig,
  PromptLocale,
  AgentRuntimeRef,
  ContextCompactionRequest,
  ContextCompactionRunSettings,
  ConversationCheckpoint,
  SessionConversationHistoryMessage,
  ThinkingLevel,
  UserPromptAttachment
} from "@maomaoxiezuo/contracts";
import type { PortableToolSchemaProfile } from "../portable-tool-schema";
import type { ContextPolicy } from "./context";
import type {
  AgentRunEventSource,
  AgentRuntimeEvent,
  AgentUserInputRequester
} from "../runtime-types";

export type WireConversationHistory = Array<
  { createdAt: string; runId?: string | undefined } & (
    { role: "user"; blocks: string[] } | { role: "assistant"; content: string }
  )
>;

/** Run identity and model settings shared by every agent domain. */
export interface AgentRunTarget {
  cacheRetention?: "short" | "long" | "none";
  cacheSessionKey?: string;
  wireConversationHistory?: WireConversationHistory;
  promptLocale?: PromptLocale;
  runId: string;
  sessionId: string;
  signal?: AbortSignal;
  runtimeConfig?: AgentProviderRuntimeConfig;
  thinkingLevel?: ThinkingLevel;
  temperature?: number;
  webSearchEnabled?: boolean;
  attachments?: UserPromptAttachment[];
  conversationHistory?: SessionConversationHistoryMessage[];
  conversationHistoryMode?: "replace";
  /** Summary of turns older than `conversationHistory`. */
  conversationCheckpoint?: ConversationCheckpoint;
  /** User-requested compaction before this reply. */
  contextCompaction?: ContextCompactionRequest;
  /** Main-resolved compaction settings; absent means compaction is off. */
  contextCompactionSettings?: ContextCompactionRunSettings;
  /** Dedicated summary model, when configured. */
  compactionRuntimeConfig?: AgentProviderRuntimeConfig;
}

/** Model-dependent values available while a domain assembles its run. */
export interface AgentRunBuildContext {
  model: Model<Api>;
  thinkingLevel: PiThinkingLevel;
  runtime: AgentRuntimeRef;
  spawnStreamFn: StreamFn;
  parentSignal: AbortSignal;
  requestUserInput: AgentUserInputRequester;
  getParentMessages(): readonly AgentMessage[];
  /**
   * Registers a callback for when a summary removed earlier tool output from
   * the context, so tools can forget which documents were fully read.
   */
  onContextCompacted(
    listener: (removedToolCallIds?: readonly string[]) => void
  ): void;
  /**
   * Registers a callback for when the user settled a paused-for step, so
   * tools can drop their same-run view of proposals that were not saved.
   */
  onWriteApprovalSettled(
    listener: (
      toolCallIds: string[],
      response?: AgentWriteApprovalResponse
    ) => void
  ): void;
}

export interface AgentRunAssembly {
  /** Per-run domain check. A string stops recovery after an unsuccessful settlement. */
  requiredDelivery?: {
    observe(event: AgentRuntimeEvent): void;
    status(): boolean | string;
    recovery: string;
    missing: string;
  };
  systemPrompt: string;
  tools: AgentTool[];
  /** Execute runtime-owned reads before any model request; return private instructions appended to systemPrompt. */
  prepareInstructions?(context: {
    signal: AbortSignal;
    emit(event: AgentRuntimeEvent): void;
  }): Promise<string>;
  /** Execute dynamic per-turn reads appended to the turn's user message without busting systemPrompt prompt cache. */
  prepareTurnContext?(context: {
    signal: AbortSignal;
    emit(event: AgentRuntimeEvent): void;
  }): Promise<string>;
}

/**
 * Domain-specific assembly consumed by the shared run kernel. The kernel owns
 * model access, retries, timeouts, tool streaming and event emission; a plan
 * only decides what the agent is told and which tools it may call.
 */
export interface AgentRunPlan {
  target: AgentRunTarget;
  /** Coordinates and annotations applied to every emitted runtime event. */
  eventSource: AgentRunEventSource;
  /** Reuses the cached conversation agent under this key; omit for one-shot runs. */
  agentKey?: string;
  /** Unique turn and tool namespace when multiple phases share a single run. */
  turnNamespace?: string;
  /** Allows routine tool continuations to use a lower reasoning level. */
  fastToolContinuation?: boolean | "dispatch" | "creative";
  /** Execution budget including private preparation, excluding waits for human input. */
  absoluteTimeoutMs?: number;
  /** Clear the deadline when active execution starts; progress is then guarded by idleTimeoutMs. */
  absoluteTimeoutScope?: "run" | "preparation";
  /** Time allowed for an aborted provider request to settle before cache quarantine. */
  abortGraceMs?: number;
  portableToolSchemaProfile: PortableToolSchemaProfile;
  fauxResponses(thinkingLevel: PiThinkingLevel): FauxResponseStep[];
  assertModelBudget?(model: Model<Api>): void;
  /**
   * Opts the run into conversation compaction. Plans without a policy are
   * never pruned, summarized or recovered from context overflow.
   */
  contextPolicy?: ContextPolicy;
  build(context: AgentRunBuildContext): AgentRunAssembly;
  /** `firstTurn` is true when the agent has no prior transcript. */
  userMessageContent(firstTurn: boolean): UserMessage["content"];
  /** The user's own words without workspace context, for later pruning. */
  rawUserMessageContent?(): UserMessage["content"];
  /** User-review mode: pause after each step that formed proposals. */
  pausesForWriteApproval?: boolean;
  /** Requires a successful unified output event; missing submissions get nudged. */
  requiredOutputTool?: string;
  /**
   * Events derived from the final message, emitted before it. A derived
   * `agent.error` replaces the completion.
   */
  completionEvents?(
    completed: Extract<AgentRuntimeEvent, { type: "agent.completed" }>
  ): AgentRuntimeEvent[];
}
