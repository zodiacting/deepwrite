import type { TransformationJob } from "@maomaoxiezuo/contracts/renderer";

export async function retryFailedTransformationUnit(
  job: TransformationJob,
  retry: (unitId: string) => Promise<unknown>
): Promise<string | undefined> {
  const failed = job.units.find(({ status }) => status === "failed");
  if (!failed) return undefined;
  await retry(failed.id);
  return failed.id;
}
