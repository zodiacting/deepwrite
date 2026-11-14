import type {
  TransformationJob,
  TransformationUnitRecord
} from "@maomaoxiezuo/contracts/renderer";

export function summarizeTransformationReviews(
  job: TransformationJob | null,
  records: Readonly<Record<string, TransformationUnitRecord>>
) {
  const units = job?.units.filter(({ phase }) => phase === "review") ?? [];
  const results = units.flatMap((unit) => {
    const result = records[unit.id]?.result;
    return result?.kind === "review" ? [{ unit, result }] : [];
  });
  return {
    results,
    complete:
      units.length > 0 &&
      units.every(({ status }) => status === "done") &&
      results.length === units.length,
    issueCount: results.reduce(
      (count, { result }) => count + result.issues.length,
      0
    )
  };
}
