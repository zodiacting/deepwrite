import {
  CommandEnvelopeSchema,
  TransformationReceiptSchema,
  createEnvelope,
  type SubmitTransformationUnitInput
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";
import type { UtilityCommandHandlerContext } from "./runtime";

/** A result only reaches the UI after the accepted run's unit is durable. */
export function createTransformationService(
  context: UtilityCommandHandlerContext,
  sessionId: string,
  runId: string
) {
  return {
    longBookTransformationSubmit: async (
      input: SubmitTransformationUnitInput
    ) => {
      const id = createId("cmd_transformation_submit");
      const command = CommandEnvelopeSchema.parse(
        createEnvelope("longBookTransformation.submitUnit", input, {
          id,
          context: {
            sessionId,
            runId,
            resourceId: input.jobId,
            correlationId: id
          }
        })
      );
      const result = await context.requestInternalCommand("core", command, {
        timeoutMs: 120_000
      });
      if (result.status !== "accepted") throw new Error(result.error.message);
      return TransformationReceiptSchema.parse(result.payload);
    }
  };
}
