import type {
  AgentProviderRuntimeConfig,
  AgentRuntimeRef,
  CommandEnvelope,
  CommandResult,
  ExtrasAgentTask,
  ImageModelCapability
} from "@maomaoxiezuo/contracts";
import type { BookIdentityRunRegistration } from "../book-identity/run-registration";
import type { ContextCompactionRun } from "../../main/context-compaction-run";
import type { UsageRunContext } from "../../main/usage-observation";
import type { ChatRuntimeSources } from "./chat/runtime-snapshot";
import type { ExtrasAgentConfigStore } from "./config-store";
import type { ExtrasTaskResolution } from "./task-resolver";
import type { TransformationRunScope } from "../../main/transformation-run-scope";
import type { PlotFusionSessionStore } from "./plot-fusion/session-store";
import type { PlotFusionSourceReader } from "./plot-fusion/source-reader";
export type ExtrasAgentRunCommand = Extract<
  CommandEnvelope,
  { type: "extrasAgent.run" }
>;

/** The subset of Main's run registry an extras run needs. */
export interface ExtrasAgentActiveRun {
  transformation?: TransformationRunScope;
  sessionId: string;
  correlationId: string;
  runtime: AgentRuntimeRef;
  accepted: boolean;
  bookIdentity?: BookIdentityRunRegistration;
  promptRequestId?: string;
  resourceId?: string;
  usageContext?: UsageRunContext;
  decompositionJobId?: string;
  decompositionOutputVersion?: number;
  decompositionAttemptId?: string;
  decompositionUnitIds?: string[];
  decompositionPhase?: string;
  plotFusion?: import("./plot-fusion/transaction").PlotFusionTransaction;
}

export interface ExtrasAgentRunDependencies {
  resolveTransformation?(
    task: Extract<ExtrasAgentTask, { agentId: "long-book-transformation" }>,
    capacity: {
      contextWindow?: number | undefined;
      maxTokens?: number | undefined;
    }
  ): Promise<ExtrasTaskResolution>;
  cancelTransformation?(resolution: ExtrasTaskResolution): Promise<void>;
  evaluationMode?: boolean;
  imageCapability?(): Promise<ImageModelCapability | undefined>;
  configStore(): ExtrasAgentConfigStore;
  resolveDecomposition?(
    task: Extract<ExtrasAgentTask, { agentId: "long-book-decomposition" }>
  ): Promise<ExtrasTaskResolution>;
  cancelDecomposition?(
    resolution: ExtrasTaskResolution,
    code?: string
  ): Promise<void>;
  plotFusionStore?: PlotFusionSessionStore;
  plotFusionReader?: PlotFusionSourceReader;

  resolveLongMaterialGuide?(
    task: Extract<ExtrasAgentTask, { agentId: "long-material-guide" }>,
    capacity: {
      contextWindow?: number | undefined;
      maxTokens?: number | undefined;
    }
  ): Promise<ExtrasTaskResolution>;
  chatSources: ChatRuntimeSources;
  resolveModel(
    modelId: string | undefined
  ): Promise<AgentProviderRuntimeConfig | undefined>;
  /** Search settings for one run; undefined while search is off or unconfigured. */
  /** Compaction settings for conversations and durable decomposition tasks. */
  resolveContextCompaction(
    runModelId: string | undefined
  ): Promise<ContextCompactionRun>;
  requestAgent(command: CommandEnvelope): Promise<CommandResult>;
  /**
   * Holds the conversation until Agent confirms drainage; undefined while
   * this conversation already has a prompt or a history management operation.
   */
  acquireConversation(
    sessionId: string,
    ownerId: string
  ): (() => void) | undefined;
  activeRuns: Map<string, ExtrasAgentActiveRun>;
  terminalRuns: ReadonlySet<string>;
  pendingUsageContexts: Map<string, UsageRunContext>;
}
