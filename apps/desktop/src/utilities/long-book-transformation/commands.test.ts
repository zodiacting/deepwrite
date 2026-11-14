import { describe, expect, it, vi } from "vitest";
import {
  CommandEnvelopeSchema,
  createEnvelope,
  longMaterialGuideEvidenceTokens,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import type { ExtrasAgentConfigStore } from "../../extras/agents/config-store";
import {
  handleTransformationCommands,
  resolveTransformationTask
} from "./commands";

describe("resolveTransformationTask", () => {
  it("releases the claimed unit when profile resolution fails", async () => {
    const timestamp = new Date().toISOString();
    const attemptId = "tbattempt_claimed";
    const job = {
      schemaVersion: 1,
      id: "tbjob_test",
      revision: 2,
      createdAt: timestamp,
      updatedAt: timestamp,
      source: { kind: "long", bookId: "source_book" },
      sourceTitle: "来源长篇",
      sourceFingerprint: "source-hash",
      sourceChapterCount: 1,
      sourceCharacters: 100,
      kind: "screenplay_adaptation",
      options: { targetTitle: "新剧本", targetUnits: 1 },
      modelId: "model-test",
      thinkingLevel: "off",
      profileId: "transformation-general",
      phase: "diagnose",
      status: "running",
      units: [
        {
          id: "diagnose:1",
          phase: "diagnose",
          status: "running",
          sourceOrders: [1],
          attempts: 1,
          inputRevision: "input-revision",
          attemptId,
          updatedAt: timestamp
        }
      ],
      planVersion: 0
    };
    const input = {
      jobId: job.id,
      unitId: job.units[0]!.id,
      attemptId,
      inputRevision: "input-revision",
      planVersion: 0,
      phase: "diagnose",
      kind: "screenplay_adaptation",
      sourceTitle: job.sourceTitle,
      sourceOrders: [1],
      options: job.options,
      evidence: "{}",
      outputCharacters: 1000,
      itemLimit: 1
    };
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "extrasAgent.run",
        {
          sessionId: "session-test",
          modelId: job.modelId,
          task: {
            agentId: "long-book-transformation",
            profileId: job.profileId,
            input: { jobId: job.id, unitId: input.unitId }
          }
        },
        {
          id: "cmd-transformation-test",
          context: { sessionId: "session-test" }
        }
      )
    ) as CommandEnvelope;
    if (
      command.type !== "extrasAgent.run" ||
      command.payload.task.agentId !== "long-book-transformation"
    )
      throw new Error("expected a transformation run command");
    const operations: string[] = [];
    const evidenceBudgets: number[] = [];
    const coreLong = vi.fn(
      async (coreCommand: CommandEnvelope): Promise<CommandResult> => {
        if (coreCommand.type !== "longBookTransformation.core")
          throw new Error("unexpected Core command");
        operations.push(coreCommand.payload.request.operation);
        if (coreCommand.payload.request.operation === "prepareUnit")
          evidenceBudgets.push(coreCommand.payload.request.evidenceTokens);
        return {
          status: "accepted",
          requestId: coreCommand.id,
          payload:
            coreCommand.payload.request.operation === "prepareUnit"
              ? { job, input }
              : job
        };
      }
    );
    const context = {
      getWorkspaceDirectory: async () => "/tmp/transformation-test-workspace",
      core: vi.fn(),
      coreLong
    } as unknown as Parameters<typeof resolveTransformationTask>[0];
    const configStore = {
      resolve: vi.fn(async () => {
        throw new Error("profile unavailable");
      })
    } as unknown as ExtrasAgentConfigStore;

    await expect(
      resolveTransformationTask(
        context,
        configStore,
        command,
        command.payload.task,
        { contextWindow: 32_000, maxTokens: 4096 }
      )
    ).rejects.toThrow("profile unavailable");

    expect(operations).toEqual(["prepareUnit", "releaseUnit"]);
    expect(evidenceBudgets).toEqual([
      longMaterialGuideEvidenceTokens({
        contextWindow: 32_000,
        maxTokens: 4096
      })
    ]);
  });
});

describe("handleTransformationCommands", () => {
  it("rejects an unavailable model before forwarding a model update to Core", async () => {
    const command = CommandEnvelopeSchema.parse(
      createEnvelope(
        "longBookTransformation.updateModel",
        {
          jobId: "tbjob_test",
          baseRevision: 1,
          modelId: "disabled-model",
          thinkingLevel: "off"
        },
        { id: "cmd-model-update", context: { sessionId: "session-test" } }
      )
    ) as CommandEnvelope;
    const core = vi.fn();
    const context = {
      core,
      resolveModel: vi.fn(async () => undefined)
    } as unknown as Parameters<typeof handleTransformationCommands>[0];

    const result = await handleTransformationCommands(context, command);

    expect(result?.status).toBe("rejected");
    expect(core).not.toHaveBeenCalled();
  });
});
