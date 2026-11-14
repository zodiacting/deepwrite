import { describe, expect, it } from "vitest";
import type {
  TransformationJob,
  TransformationUnitRecord
} from "@maomaoxiezuo/contracts/renderer";
import { summarizeTransformationReviews } from "./review-summary";

const job = {
  units: [
    { id: "review:first", phase: "review", status: "done" },
    { id: "review:second", phase: "review", status: "done" }
  ]
} as TransformationJob;

describe("summarizeTransformationReviews", () => {
  it("includes every completed section and counts issues across them", () => {
    const records = {
      "review:first": {
        result: { kind: "review", summary: "第一节", issues: [] }
      },
      "review:second": {
        result: {
          kind: "review",
          summary: "第二节",
          issues: [
            {
              severity: "warning",
              sourceOrders: [2],
              description: "状态衔接不清。",
              suggestion: "补出进入城门的动作。"
            }
          ]
        }
      }
    } as unknown as Record<string, TransformationUnitRecord>;

    const summary = summarizeTransformationReviews(job, records);

    expect(summary.complete).toBe(true);
    expect(summary.issueCount).toBe(1);
    expect(summary.results.map(({ result }) => result.summary)).toEqual([
      "第一节",
      "第二节"
    ]);
  });

  it("does not mark review complete while a section is missing", () => {
    const summary = summarizeTransformationReviews(job, {
      "review:first": {
        result: { kind: "review", summary: "第一节", issues: [] }
      }
    } as unknown as Record<string, TransformationUnitRecord>);

    expect(summary.complete).toBe(false);
    expect(summary.results).toHaveLength(1);
  });
});
