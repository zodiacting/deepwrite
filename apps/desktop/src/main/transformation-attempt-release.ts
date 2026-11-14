import {
  CommandEnvelopeSchema,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import { join } from "node:path";
import { createId } from "@maomaoxiezuo/shared";
import type { TransformationRunScope } from "./transformation-run-scope";

export interface TransformationRunReleaseContext {
  correlationId: string;
  runId: string;
  sessionId: string;
  transformation?: TransformationRunScope;
}

export async function releaseTransformationAttempt(input: {
  run: TransformationRunReleaseContext;
  outcome: "completed" | "failed" | "stopped";
  requestCore(command: CommandEnvelope): Promise<CommandResult>;
}): Promise<void> {
  const run = input.run;
  const transformation = run.transformation;
  if (!transformation) return;
  const id = createId("cmd_transformation_release");
  const command = CommandEnvelopeSchema.parse(
    createEnvelope(
      "longBookTransformation.core",
      {
        workspaceDirectory: transformation.workspaceDirectory,
        paths: { book: join(transformation.workspaceDirectory, "books") },
        request: {
          operation: "releaseUnit",
          jobId: transformation.jobId,
          unitId: transformation.unitId,
          attemptId: transformation.attemptId,
          outcome: input.outcome
        }
      },
      {
        id,
        context: {
          sessionId: run.sessionId,
          runId: run.runId,
          resourceId: transformation.jobId,
          correlationId: run.correlationId
        }
      }
    )
  );
  const result = await input.requestCore(command);
  if (result.status !== "accepted") throw new Error(result.error.message);
}
