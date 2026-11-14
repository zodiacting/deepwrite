import { expect, it, vi } from "vitest";
import type { TransformationJob } from "@maomaoxiezuo/contracts/renderer";
import { retryFailedTransformationUnit } from "./retry-failed-unit";

const job = {
  units: [
    { id: "unit_done", status: "done" },
    { id: "unit_failed", status: "failed" },
    { id: "unit_pending", status: "pending" }
  ]
} as TransformationJob;

it("explicitly retries the failed unit by id", async () => {
  const retry = vi.fn(async () => undefined);
  const retriedId = await retryFailedTransformationUnit(job, retry);
  expect(retriedId).toBe("unit_failed");
  expect(retry).toHaveBeenCalledExactlyOnceWith("unit_failed");
});

it("does not call retry when no failed unit exists", async () => {
  const retry = vi.fn(async () => undefined);
  const retriedId = await retryFailedTransformationUnit(
    { ...job, units: job.units.filter(({ status }) => status !== "failed") },
    retry
  );
  expect(retriedId).toBeUndefined();
  expect(retry).not.toHaveBeenCalled();
});
