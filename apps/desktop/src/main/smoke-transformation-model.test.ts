import { describe, expect, it } from "vitest";
import { isTransformationFauxSmokeModel } from "./smoke-transformation-model";

describe("transformation Faux smoke model", () => {
  const environment = {
    MAOMAOXIEZUO_SMOKE: "1",
    MAOMAOXIEZUO_APP_MODE: "evaluation",
    MAOMAOXIEZUO_SMOKE_SUITE: "transformation"
  };

  it("accepts only the dedicated model inside the isolated evaluation suite", () => {
    expect(
      isTransformationFauxSmokeModel("transformation_smoke_model", environment)
    ).toBe(true);
    expect(isTransformationFauxSmokeModel("other-model", environment)).toBe(
      false
    );
    expect(
      isTransformationFauxSmokeModel("transformation_smoke_model", {
        ...environment,
        MAOMAOXIEZUO_SMOKE_SUITE: "all"
      })
    ).toBe(false);
    expect(
      isTransformationFauxSmokeModel("transformation_smoke_model", {
        ...environment,
        MAOMAOXIEZUO_APP_MODE: "runtime"
      })
    ).toBe(false);
  });
});
