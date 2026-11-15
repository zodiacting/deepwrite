import { prepareTransformationConversation } from "./conversation-handoff";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  CommandEnvelopeSchema,
  longMaterialGuideEvidenceTokens,
  TransformationCoreOperationSchema,
  TransformationResolvedInputSchema,
  TransformationJobSchema,
  TransformationReceiptSchema,
  ExtrasAgentResolvedTaskSchema,
  createEnvelope,
  type CommandResult,
  type TransformationCoreInput,
  type TransformationCoreOperation,
  type ExtrasAgentTask,
  type CommandEnvelope
} from "@maomaoxiezuo/contracts";
import type { FolderCatalogStore } from "../folder-catalog-store";
import type { LongWorkspaceService } from "../long-workspace-service";
import type { ExtrasAgentCommandContext } from "../../extras/agents";
import type { ExtrasAgentConfigStore } from "../../extras/agents/config-store";
import type { ExtrasTaskResolution } from "../../extras/agents/task-resolver";
import type { TransformationRunScope } from "../../main/transformation-run-scope";
import { assertModelRunSettings } from "../../main/model-run-settings";
import { LongBookTransformationService } from "./service";

type CoreHandler = (command: CommandEnvelope) => Promise<CommandResult>;
type MainContext = Pick<
  ExtrasAgentCommandContext,
  "core" | "coreLong" | "getWorkspaceDirectory" | "resolveModel"
>;

const LONG_OPERATIONS = new Set([
  "listSources",
  "prepareConversation",
  "create",
  "savePlan",
  "approvePlan",
  "updateModel",
  "control",
  "prepareUnit",
  "submitUnit",
  "releaseUnit"
]);

/** Core is the sole writer; each task is serialized across state and target writes. */
export function withLongBookTransformationCommands(
  requireCatalog: () => Promise<FolderCatalogStore>,
  longs: LongWorkspaceService,
  handler: CoreHandler
): CoreHandler {
  const workspaceByJob = new Map<string, string>();
  const activeAttempts = new Map<string, Set<string>>();
  const queues = new Map<string, Promise<unknown>>();
  const workspaceFor = (jobId: string) => {
    const workspace = workspaceByJob.get(jobId);
    if (!workspace) throw new Error("改编任务未在 Core 注册。");
    return workspace;
  };
  return async (command) => {
    if (command.type === "longBookTransformation.submitUnit") {
      const workspace = workspaceFor(command.payload.jobId);
      return run(workspace, command.payload.jobId, async (service) =>
        TransformationReceiptSchema.parse(
          await service.submit(command.payload, {
            book: join(workspace, "books")
          })
        )
      );
    }
    if (command.type !== "longBookTransformation.core") return handler(command);
    const payload = command.payload as TransformationCoreInput;
    const { workspaceDirectory, request } = payload;
    const jobId = "jobId" in request ? request.jobId : undefined;
    if (jobId) workspaceByJob.set(jobId, workspaceDirectory);
    const key = jobId ?? workspaceDirectory;
    return run(workspaceDirectory, key, async (service) => {
      let value: unknown;
      switch (request.operation) {
        case "listSources":
          value = await service.listSources();
          break;
        case "list": {
          const jobs = await service.list();
          for (const job of jobs)
            workspaceByJob.set(job.id, workspaceDirectory);
          value = jobs;
          break;
        }
        case "create": {
          const job = await service.create(request);
          workspaceByJob.set(job.id, workspaceDirectory);
          value = job;
          break;
        }
        case "prepareConversation":
          value = await prepareTransformationConversation(
            service,
            request.jobId
          );
          break;
        case "get":
          value = await service.get(request.jobId, request.recover ?? true);
          break;
        case "savePlan":
          value = await service.savePlan(request);
          break;
        case "approvePlan":
          value = await service.approvePlan(request, payload.paths);
          break;
        case "updateModel":
          value = await service.updateModel(request);
          break;
        case "control": {
          value = await service.control(
            {
              jobId: request.jobId,
              action: request.action,
              ...(request.unitId ? { unitId: request.unitId } : {})
            },
            payload.paths
          );
          if (request.action === "delete") workspaceByJob.delete(request.jobId);
          break;
        }
        case "readUnit":
          value = await service.readUnit(request.jobId, request.unitId);
          break;
        case "prepareUnit":
          value = await service.prepareUnit(request);
          break;
        case "releaseUnit":
          value = await service.releaseUnit(request);
          break;
        case "submitUnit":
          value = await service.submit(request, payload.paths);
          break;
      }
      return value;
    });

    async function run<T>(
      workspace: string,
      key: string,
      task: (service: LongBookTransformationService) => Promise<T>
    ): Promise<CommandResult> {
      const previous = queues.get(key) ?? Promise.resolve();
      const current = previous
        .catch(() => undefined)
        .then(async () => {
          try {
            const service = new LongBookTransformationService(
              workspace,
              longs,
              await requireCatalog(),
              activeAttempts
            );
            const value = await task(service);
            return {
              status: "accepted" as const,
              requestId: command.id,
              payload: value
            };
          } catch (error) {
            return {
              status: "rejected" as const,
              requestId: command.id,
              error: {
                code: "long_book_transformation.failed",
                message:
                  error instanceof Error ? error.message : "整书改编操作失败。"
              }
            };
          }
        });
      queues.set(key, current);
      void current.finally(() => {
        if (queues.get(key) === current) queues.delete(key);
      });
      return current;
    }
  };
}

async function transformationCore(
  context: MainContext,
  command: CommandEnvelope,
  request: TransformationCoreOperation,
  workspaceDirectory?: string
): Promise<CommandResult> {
  const workspace =
    workspaceDirectory ?? (await context.getWorkspaceDirectory());
  if (!workspace) throw new Error("请先在设置中选择工作目录。");
  const core =
    LONG_OPERATIONS.has(request.operation) && context.coreLong
      ? context.coreLong
      : context.core;
  const result = await core(
    CommandEnvelopeSchema.parse(
      createEnvelope(
        "longBookTransformation.core",
        {
          workspaceDirectory: workspace,
          paths: { book: join(workspace, "books") },
          request
        },
        { id: `${command.id}-core`, context: command.context }
      )
    )
  );
  return { ...result, requestId: command.id };
}

export async function releaseTransformationAttempt(
  context: MainContext,
  command: CommandEnvelope,
  resolution: ExtrasTaskResolution
) {
  const scope = resolution.transformation;
  if (!scope) return;
  const result = await transformationCore(
    context,
    command,
    {
      operation: "releaseUnit",
      jobId: scope.jobId,
      unitId: scope.unitId,
      attemptId: scope.attemptId,
      outcome: "failed"
    },
    scope.workspaceDirectory
  );
  if (result.status !== "accepted") throw new Error(result.error.message);
}

/** Main-side public API dispatcher. Renderer never gets a direct Core submit path. */
export async function handleTransformationCommands(
  context: ExtrasAgentCommandContext,
  command: CommandEnvelope
): Promise<CommandResult | undefined> {
  if (
    !command.type.startsWith("longBookTransformation.") ||
    command.type === "longBookTransformation.core" ||
    command.type === "longBookTransformation.submitUnit"
  )
    return undefined;
  try {
    const suffix = command.type.slice("longBookTransformation.".length);
    const request = TransformationCoreOperationSchema.parse({
      operation: suffix,
      ...(command.payload as object),
      ...(suffix === "get" ? { recover: true } : {})
    });
    if (request.operation === "updateModel") {
      const model = await context.resolveModel(request.modelId);
      if (!model) throw new Error("所选模型不可用，请重新选择。");
      assertModelRunSettings(model, {
        thinkingLevel: request.thinkingLevel
      });
    }
    return await transformationCore(context, command, request);
  } catch (error) {
    return {
      status: "rejected",
      requestId: command.id,
      error: {
        code: "long_book_transformation.failed",
        message: error instanceof Error ? error.message : "整书改编操作失败。"
      }
    };
  }
}

/** Claim one persisted unit before registering it with the Agent Utility. */
export async function resolveTransformationTask(
  context: MainContext,
  configStore: ExtrasAgentConfigStore,
  command: CommandEnvelope,
  task: Extract<ExtrasAgentTask, { agentId: "long-book-transformation" }>,
  capacity: {
    contextWindow?: number | undefined;
    maxTokens?: number | undefined;
  }
): Promise<ExtrasTaskResolution> {
  const workspaceDirectory = await context.getWorkspaceDirectory();
  if (!workspaceDirectory) throw new Error("请先在设置中选择工作目录。");
  const attemptId = `tbattempt_${randomUUID().replaceAll("-", "")}`;
  const evidenceTokens = longMaterialGuideEvidenceTokens(capacity);
  const outputTokens = Math.max(
    1,
    Math.min(capacity.maxTokens ?? 4096, 32_000)
  );
  const result = await transformationCore(
    context,
    command,
    {
      operation: "prepareUnit",
      jobId: task.input.jobId,
      unitId: task.input.unitId,
      attemptId,
      evidenceTokens,
      outputTokens
    },
    workspaceDirectory
  );
  if (result.status !== "accepted") throw new Error(result.error.message);
  try {
    const raw = result.payload as { job: unknown; input: unknown };
    const job = TransformationJobSchema.parse(raw.job);
    const input = TransformationResolvedInputSchema.parse(raw.input);
    if (command.type !== "extrasAgent.run")
      throw new Error("改编任务只能由智能体运行命令启动。");
    if (
      job.profileId !== task.profileId ||
      job.modelId !== command.payload.modelId
    )
      throw new Error("模型或档案与改编任务快照不匹配。");
    const profile = await configStore.resolve(task.agentId, job.profileId);
    return {
      task: ExtrasAgentResolvedTaskSchema.parse({
        agentId: task.agentId,
        profile,
        input
      }),
      transformation: {
        workspaceDirectory,
        jobId: job.id,
        unitId: input.unitId,
        attemptId: input.attemptId,
        inputRevision: input.inputRevision,
        planVersion: input.planVersion
      } satisfies TransformationRunScope,
      transformationModelId: job.modelId,
      resourceId: job.id
    };
  } catch (error) {
    const released = await transformationCore(
      context,
      command,
      {
        operation: "releaseUnit",
        jobId: task.input.jobId,
        unitId: task.input.unitId,
        attemptId,
        outcome: "failed"
      },
      workspaceDirectory
    );
    if (released.status !== "accepted")
      throw new AggregateError(
        [error, new Error(released.error.message)],
        "解析改编任务失败，且未能释放已领取的单元。"
      );
    throw error;
  }
}
