/** The isolated evaluation smoke selects Faux without registering provider credentials. */
export function isDecompositionFauxSmokeModel(
  modelId: string | undefined,
  environment: NodeJS.ProcessEnv = process.env
): boolean {
  return (
    environment.MAOMAOXIEZUO_SMOKE === "1" &&
    ["decomposition", "transformation"].includes(
      environment.MAOMAOXIEZUO_SMOKE_SUITE ?? ""
    ) &&
    environment.MAOMAOXIEZUO_APP_MODE === "evaluation" &&
    modelId === "decomposition_smoke_model"
  );
}
