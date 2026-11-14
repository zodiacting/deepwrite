import { describe, expect, it } from "vitest";
import { isDecompositionFauxSmokeModel } from "./smoke-decomposition-model";

describe("decomposition Faux smoke model", () => {
  const environment = {
    MAOMAOXIEZUO_SMOKE: "1",
    MAOMAOXIEZUO_APP_MODE: "evaluation",
    MAOMAOXIEZUO_SMOKE_SUITE: "transformation"
  };

  it("allows the decomposition model only inside the combined isolated smoke", () => {
    expect(
      isDecompositionFauxSmokeModel("decomposition_smoke_model", environment)
    ).toBe(true);
    expect(isDecompositionFauxSmokeModel("other-model", environment)).toBe(
      false
    );
    expect(
      isDecompositionFauxSmokeModel("decomposition_smoke_model", {
        ...environment,
        MAOMAOXIEZUO_SMOKE_SUITE: "all"
      })
    ).toBe(false);
    expect(
      isDecompositionFauxSmokeModel("decomposition_smoke_model", {
        ...environment,
        MAOMAOXIEZUO_APP_MODE: "runtime"
      })
    ).toBe(false);
  });
});
