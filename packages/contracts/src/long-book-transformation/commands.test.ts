import { describe, expect, it } from "vitest";
import { UpdateTransformationModelInputSchema } from "./commands";

describe("UpdateTransformationModelInputSchema", () => {
  it("requires a revisioned, exact model update", () => {
    const input = {
      jobId: "tbjob_1",
      baseRevision: 4,
      modelId: "model_1",
      thinkingLevel: "off"
    };

    expect(UpdateTransformationModelInputSchema.parse(input)).toEqual(input);
    expect(
      UpdateTransformationModelInputSchema.safeParse({ ...input, extra: true })
        .success
    ).toBe(false);
    expect(
      UpdateTransformationModelInputSchema.safeParse({
        ...input,
        baseRevision: undefined
      }).success
    ).toBe(false);
  });
});
