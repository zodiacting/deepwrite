import { z } from "zod";
import { TransformationTargetSchema } from "./job";
import { TransformationKindSchema } from "./content";
import type {
  CreateTransformationInput,
  SaveTransformationPlanInput,
  ApproveTransformationPlanInput,
  UpdateTransformationModelInput,
  TransformationControlInput
} from "./commands";
import type {
  TransformationJob,
  TransformationSourceView,
  TransformationUnitRecord
} from "./job";
export const TransformationConversationSchema = z.object({
  sourceBookId: z.string().min(1).max(120),
  kind: TransformationKindSchema,
  planningNotes: z.string(),
  target: TransformationTargetSchema.optional()
});
export interface LongBookTransformationApi {
  prepareConversation(input: {
    jobId: string;
  }): Promise<z.infer<typeof TransformationConversationSchema>>;
  listSources(): Promise<TransformationSourceView[]>;
  list(): Promise<TransformationJob[]>;
  create(input: CreateTransformationInput): Promise<TransformationJob>;
  get(input: { jobId: string }): Promise<TransformationJob>;
  savePlan(input: SaveTransformationPlanInput): Promise<TransformationJob>;
  approvePlan(
    input: ApproveTransformationPlanInput
  ): Promise<TransformationJob>;
  updateModel(
    input: UpdateTransformationModelInput
  ): Promise<TransformationJob>;
  control(input: TransformationControlInput): Promise<TransformationJob | void>;
  readUnit(input: {
    jobId: string;
    unitId: string;
  }): Promise<TransformationUnitRecord>;
}
