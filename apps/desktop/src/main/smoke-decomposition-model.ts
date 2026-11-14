/** The isolated evaluation smoke selects Faux without registering provider credentials. */
export function isDecompositionFauxSmokeModel(
  modelId: string | undefined
): boolean {
  return (
    process.env.MAOMAOXIEZUO_SMOKE === "1" &&
    process.env.MAOMAOXIEZUO_SMOKE_SUITE === "decomposition" &&
    process.env.MAOMAOXIEZUO_APP_MODE === "evaluation" &&
    modelId === "decomposition_smoke_model"
  );
}
