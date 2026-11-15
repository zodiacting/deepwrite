import {
  CommandEnvelopeSchema,
  CreateTransformationInputSchema,
  SaveTransformationPlanInputSchema,
  ApproveTransformationPlanInputSchema,
  UpdateTransformationModelInputSchema,
  TransformationControlInputSchema,
  TransformationReadUnitInputSchema,
  TransformationJobSchema,
  TransformationConversationSchema,
  TransformationSourceViewSchema,
  TransformationUnitRecordSchema,
  createEnvelope,
  type CommandEnvelope,
  type LongBookTransformationApi
} from "@maomaoxiezuo/contracts";
import { browserId, invokeCommand } from "./invoke";

async function invoke(type: CommandEnvelope["type"], payload: unknown) {
  const id = browserId("cmd_transformation");
  return invokeCommand(
    CommandEnvelopeSchema.parse(
      createEnvelope(type, payload, { id, correlationId: id })
    )
  );
}

export const longBookTransformation: LongBookTransformationApi = {
  async prepareConversation(input) {
    return TransformationConversationSchema.parse(
      await invoke(
        "longBookTransformation.prepareConversation",
        TransformationReadUnitInputSchema.pick({ jobId: true }).parse(input)
      )
    );
  },
  async listSources() {
    return TransformationSourceViewSchema.array().parse(
      await invoke("longBookTransformation.listSources", {})
    );
  },
  async list() {
    return TransformationJobSchema.array().parse(
      await invoke("longBookTransformation.list", {})
    );
  },
  async create(input) {
    return TransformationJobSchema.parse(
      await invoke(
        "longBookTransformation.create",
        CreateTransformationInputSchema.parse(input)
      )
    );
  },
  async get(input) {
    return TransformationJobSchema.parse(
      await invoke(
        "longBookTransformation.get",
        TransformationReadUnitInputSchema.pick({ jobId: true }).parse(input)
      )
    );
  },
  async savePlan(input) {
    return TransformationJobSchema.parse(
      await invoke(
        "longBookTransformation.savePlan",
        SaveTransformationPlanInputSchema.parse(input)
      )
    );
  },
  async approvePlan(input) {
    return TransformationJobSchema.parse(
      await invoke(
        "longBookTransformation.approvePlan",
        ApproveTransformationPlanInputSchema.parse(input)
      )
    );
  },
  async updateModel(input) {
    return TransformationJobSchema.parse(
      await invoke(
        "longBookTransformation.updateModel",
        UpdateTransformationModelInputSchema.parse(input)
      )
    );
  },
  async control(input) {
    const result = await invoke(
      "longBookTransformation.control",
      TransformationControlInputSchema.parse(input)
    );
    if (input.action !== "delete") return TransformationJobSchema.parse(result);
  },
  async readUnit(input) {
    return TransformationUnitRecordSchema.parse(
      await invoke(
        "longBookTransformation.readUnit",
        TransformationReadUnitInputSchema.parse(input)
      )
    );
  }
};
