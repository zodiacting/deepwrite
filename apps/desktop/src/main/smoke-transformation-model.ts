/** The isolated transformation evaluation uses the Agent Utility's local Faux model. */
export function isTransformationFauxSmokeModel(
  modelId: string | undefined,
  environment: NodeJS.ProcessEnv = process.env
): boolean {
  return (
    environment.MAOMAOXIEZUO_SMOKE === "1" &&
    environment.MAOMAOXIEZUO_APP_MODE === "evaluation" &&
    environment.MAOMAOXIEZUO_SMOKE_SUITE === "transformation" &&
    modelId === "transformation_smoke_model"
  );
}
