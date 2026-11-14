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
export interface LongBookTransformationApi {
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
