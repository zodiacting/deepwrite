import type {
  ExtrasAgentRunCommand,
  ExtrasAgentRunDependencies
} from "./run-types";
import { decompositionModelCapacity } from "./long-book-decomposition/model-capacity";
import {
  resolvePlotFusionTask,
  resolvePlotFusionSliceTask,
  type Capacity
} from "./plot-fusion/task-resolution";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { resolveBookIdentityTask } from "./book-identity-resolution";
import type { TransformationRunScope } from "../../main/transformation-run-scope";
import type { ImageModelCapability } from "@maomaoxiezuo/contracts";
import type { BookIdentityRunRegistration } from "../book-identity/run-registration";
import {
  CHAT_PROJECT_DEFAULT_PROFILE_ID,
  ExtrasAgentResolvedTaskSchema,
  type ExtrasAgentResolvedTask,
  type ExtrasAgentTask
} from "@maomaoxiezuo/contracts";
import {
  buildChatProjectRuntimeSnapshot,
  buildChatRuntimeSnapshot,
  type ChatRuntimeSources
} from "./chat/runtime-snapshot";
import type { ExtrasAgentConfigStore } from "./config-store";

export interface ExtrasTaskResolution {
  transformation?: TransformationRunScope;
  transformationModelId?: string;
  task: ExtrasAgentResolvedTask;
  /** Long-form book the run may read through Main's Core query bridge. */
  resourceId?: string;
  bookIdentity?: BookIdentityRunRegistration;
  decompositionJobId?: string;
  decompositionOutputVersion?: number;
  decompositionAttemptId?: string;
  decompositionUnitIds?: string[];
  decompositionPhase?: string;
  plotFusionPendingTurn?: import("./plot-fusion/task-resolution").PendingTurn;
}

/**
 * Turns a Renderer task into what the Agent Utility runs: the saved profile
 * and, for chat, the snapshot Main alone is allowed to read.
 */
export async function resolveExtrasTask(
  configStore: ExtrasAgentConfigStore,
  chatSources: ChatRuntimeSources,
  task: ExtrasAgentTask,
  imageCapability?: ImageModelCapability
): Promise<ExtrasTaskResolution> {
  switch (task.agentId) {
    case "book-title-design":
    case "book-synopsis-design":
    case "book-cover-design":
      return resolveBookIdentityTask(
        configStore,
        chatSources,
        task,
        imageCapability
      );
    case "chat-normal":
      return {
        task: ExtrasAgentResolvedTaskSchema.parse({
          agentId: task.agentId,
          profile: await configStore.resolve(task.agentId, task.profileId),
          input: {
            ...task.input,
            runtime: await buildChatRuntimeSnapshot(chatSources)
          }
        })
      };
    case "chat-project": {
      // A project without its own prompt chats with the default prompt.
      const profile =
        (await configStore.find(task.agentId, task.profileId)) ??
        (await configStore.resolve(
          task.agentId,
          CHAT_PROJECT_DEFAULT_PROFILE_ID
        ));
      const { project } = task.input;
      return {
        task: ExtrasAgentResolvedTaskSchema.parse({
          agentId: task.agentId,
          profile,
          input: {
            ...task.input,
            runtime: await buildChatProjectRuntimeSnapshot(chatSources, project)
          }
        }),
        ...(project.projectType === "long"
          ? { resourceId: project.projectId }
          : {})
      };
    }
    case "plot-fusion":
    case "plot-fusion-slice":
      throw new Error("融梗会话与证据必须由 Main 读取。");
    case "long-book-transformation":
      throw new Error("改编任务的版本与证据必须由 Main 从 Core 读取。");
    case "long-material-guide":
      throw new Error("仿写增强的证据须由 Main 从 Core 读取。");
    default:
      return {
        task: ExtrasAgentResolvedTaskSchema.parse({
          agentId: task.agentId,
          profile: await configStore.resolve(task.agentId, task.profileId),
          input: task.input
        })
      };
  }
}

/** Resolve actual provider limits before reading potentially large source ranges. */
export async function prepareExtrasTask(
  deps: ExtrasAgentRunDependencies,
  command: ExtrasAgentRunCommand,
  runtimeConfig?: AgentProviderRuntimeConfig
): Promise<{ resolution: ExtrasTaskResolution; capacity?: Capacity }> {
  const { task } = command.payload;
  if (task.agentId === "long-book-decomposition" && deps.resolveDecomposition)
    return { resolution: await deps.resolveDecomposition(task) };
  if (
    task.agentId === "plot-fusion" ||
    task.agentId === "plot-fusion-slice" ||
    task.agentId === "long-material-guide" ||
    task.agentId === "long-book-transformation"
  ) {
    const capacity = runtimeConfig
      ? await decompositionModelCapacity(
          deps.requestAgent,
          command,
          runtimeConfig,
          "guide"
        )
      : deps.evaluationMode
        ? { contextWindow: 128000, maxTokens: 8192 }
        : undefined;
    if (!capacity) throw new Error("请选择可用模型。");
    switch (task.agentId) {
      case "plot-fusion":
        if (deps.plotFusionStore && deps.plotFusionReader)
          return {
            capacity,
            resolution: await resolvePlotFusionTask(
              deps.plotFusionStore,
              deps.plotFusionReader,
              deps.configStore(),
              command.payload,
              capacity
            )
          };
        break;
      case "plot-fusion-slice":
        if (deps.plotFusionReader)
          return {
            capacity,
            resolution: await resolvePlotFusionSliceTask(
              deps.plotFusionReader,
              deps.configStore(),
              task,
              capacity
            )
          };
        break;
      case "long-material-guide":
        if (deps.resolveLongMaterialGuide)
          return {
            capacity,
            resolution: await deps.resolveLongMaterialGuide(task, capacity)
          };
        break;
      case "long-book-transformation":
        if (deps.resolveTransformation)
          return {
            capacity,
            resolution: await deps.resolveTransformation(task, capacity)
          };
        break;
    }
    throw new Error("任务缺少 Main 权威来源。");
  }
  return {
    resolution: await resolveExtrasTask(
      deps.configStore(),
      deps.chatSources,
      task,
      task.agentId === "book-cover-design"
        ? await deps.imageCapability?.()
        : undefined
    )
  };
}
