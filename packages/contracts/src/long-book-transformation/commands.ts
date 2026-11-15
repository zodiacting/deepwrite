import { z } from "zod";
import { EnvelopeBaseSchema } from "../envelope";
import { ThinkingLevelSchema } from "../models";
import {
  TransformationIdSchema,
  TransformationKindSchema,
  TransformationOptionsSchema,
  TransformationPlanSchema,
  TransformationSourceSchema,
  TransformationResultSchema
} from "./content";
const jobRef = z.object({ jobId: TransformationIdSchema }).strict();
export const CreateTransformationInputSchema = z
  .object({
    source: TransformationSourceSchema,
    kind: TransformationKindSchema,
    options: TransformationOptionsSchema,
    modelId: z.string().min(1).max(120),
    thinkingLevel: ThinkingLevelSchema,
    profileId: TransformationIdSchema
  })
  .strict();
export type CreateTransformationInput = z.infer<
  typeof CreateTransformationInputSchema
>;
export const SaveTransformationPlanInputSchema = jobRef
  .extend({
    baseRevision: z.number().int().positive(),
    plan: TransformationPlanSchema
  })
  .strict();
export type SaveTransformationPlanInput = z.infer<
  typeof SaveTransformationPlanInputSchema
>;
export const ApproveTransformationPlanInputSchema = jobRef
  .extend({ baseRevision: z.number().int().positive() })
  .strict();
export type ApproveTransformationPlanInput = z.infer<
  typeof ApproveTransformationPlanInputSchema
>;
export const UpdateTransformationModelInputSchema = jobRef
  .extend({
    baseRevision: z.number().int().positive(),
    modelId: z.string().min(1).max(120),
    thinkingLevel: ThinkingLevelSchema
  })
  .strict();
export type UpdateTransformationModelInput = z.infer<
  typeof UpdateTransformationModelInputSchema
>;
export const TransformationControlInputSchema = jobRef
  .extend({
    action: z.enum([
      "stop",
      "resume",
      "retry",
      "delete",
      "keep-user",
      "regenerate"
    ]),
    unitId: TransformationIdSchema.optional()
  })
  .strict();
export type TransformationControlInput = z.infer<
  typeof TransformationControlInputSchema
>;
export const TransformationReadUnitInputSchema = jobRef
  .extend({ unitId: TransformationIdSchema })
  .strict();
export const PrepareTransformationUnitInputSchema =
  TransformationReadUnitInputSchema.extend({
    attemptId: TransformationIdSchema,
    evidenceTokens: z.number().int().positive().max(2_000_000),
    outputTokens: z.number().int().positive().max(128_000)
  }).strict();
export type PrepareTransformationUnitInput = z.infer<
  typeof PrepareTransformationUnitInputSchema
>;
export const SubmitTransformationUnitInputSchema =
  TransformationReadUnitInputSchema.extend({
    attemptId: TransformationIdSchema,
    inputRevision: z.string().min(1).max(256),
    planVersion: z.number().int().nonnegative(),
    result: TransformationResultSchema
  }).strict();
export type SubmitTransformationUnitInput = z.infer<
  typeof SubmitTransformationUnitInputSchema
>;
export const TransformationCoreOperationSchema = z.discriminatedUnion(
  "operation",
  [
    z.object({ operation: z.literal("listSources") }).strict(),
    z.object({ operation: z.literal("list") }).strict(),
    jobRef.extend({ operation: z.literal("prepareConversation") }),
    CreateTransformationInputSchema.extend({ operation: z.literal("create") }),
    jobRef.extend({
      operation: z.literal("get"),
      recover: z.boolean().optional()
    }),
    SaveTransformationPlanInputSchema.extend({
      operation: z.literal("savePlan")
    }),
    ApproveTransformationPlanInputSchema.extend({
      operation: z.literal("approvePlan")
    }),
    UpdateTransformationModelInputSchema.extend({
      operation: z.literal("updateModel")
    }),
    TransformationControlInputSchema.extend({
      operation: z.literal("control")
    }),
    TransformationReadUnitInputSchema.extend({
      operation: z.literal("readUnit")
    }),
    PrepareTransformationUnitInputSchema.extend({
      operation: z.literal("prepareUnit")
    }),
    SubmitTransformationUnitInputSchema.extend({
      operation: z.literal("submitUnit")
    }),
    jobRef.extend({
      operation: z.literal("releaseUnit"),
      unitId: TransformationIdSchema,
      attemptId: TransformationIdSchema,
      outcome: z.enum(["completed", "failed", "stopped"])
    })
  ]
);
export type TransformationCoreOperation = z.infer<
  typeof TransformationCoreOperationSchema
>;
export const TransformationCoreInputSchema = z
  .object({
    workspaceDirectory: z.string().min(1).max(4096),
    paths: z.object({ book: z.string().min(1).max(4096) }).strict(),
    request: TransformationCoreOperationSchema
  })
  .strict();
export type TransformationCoreInput = z.infer<
  typeof TransformationCoreInputSchema
>;
const envelope = <T extends string, S extends z.ZodType>(type: T, payload: S) =>
  EnvelopeBaseSchema.extend({ type: z.literal(type), payload });
export const TransformationPublicCommandSchemas = [
  envelope("longBookTransformation.listSources", z.object({}).strict()),
  envelope("longBookTransformation.list", z.object({}).strict()),
  envelope("longBookTransformation.create", CreateTransformationInputSchema),
  envelope("longBookTransformation.get", jobRef),
  envelope("longBookTransformation.prepareConversation", jobRef),
  envelope(
    "longBookTransformation.savePlan",
    SaveTransformationPlanInputSchema
  ),
  envelope(
    "longBookTransformation.approvePlan",
    ApproveTransformationPlanInputSchema
  ),
  envelope(
    "longBookTransformation.updateModel",
    UpdateTransformationModelInputSchema
  ),
  envelope("longBookTransformation.control", TransformationControlInputSchema),
  envelope("longBookTransformation.readUnit", TransformationReadUnitInputSchema)
] as const;
export const TransformationCommandSchemas = [
  ...TransformationPublicCommandSchemas,
  envelope("longBookTransformation.core", TransformationCoreInputSchema),
  envelope(
    "longBookTransformation.submitUnit",
    SubmitTransformationUnitInputSchema
  )
] as const;
