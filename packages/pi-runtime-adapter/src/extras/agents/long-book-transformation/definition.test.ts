import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TRANSFORMATION_PROFILE,
  TransformationResolvedInputSchema,
  type ExtrasAgentResolvedTaskOf,
  type SubmitTransformationUnitInput
} from "@maomaoxiezuo/contracts";
import type { ExtrasAgentRunServices } from "../../definition";
import { toolNamed } from "../../extras.test-support";
import { assertProviderToolParameterSchema } from "../../../provider-tool-schema-compat";
import { longBookTransformationAgent } from "./definition";
import { transformationFauxResult } from "./faux";

function fixture(
  phase: "diagnose" | "structure" | "plan" | "draft" | "review" = "diagnose"
) {
  const sourceOrders = [1, 2];
  const evidence =
    phase === "structure"
      ? JSON.stringify({
          decisions: [1, 2].map((chapterOrder) => ({
            chapterOrder,
            action: "keep"
          }))
        })
      : phase === "plan"
        ? JSON.stringify({
            planningSlots: [{ id: "section_plan_1", sourceOrders: [1, 2] }]
          })
        : JSON.stringify({});
  const input = TransformationResolvedInputSchema.parse({
    jobId: "transform_job01",
    unitId: `${phase}:1`,
    attemptId: "attempt_01",
    inputRevision: "source-v1-plan-v0",
    planVersion: 0,
    phase,
    kind: "screenplay_adaptation",
    sourceTitle: "铜铃记",
    sourceOrders,
    options: {
      targetTitle: "铜铃",
      brief: "角色合并，保留悬念",
      screenplayFormat: "short_drama",
      fidelity: "balanced",
      preserveCharacters: ["阿青"],
      preservePlotLines: ["追查铜铃"]
    },
    evidence,
    outputCharacters: 4000,
    itemLimit: 10,
    ...(phase === "draft" ? { sectionId: "section_01" } : {})
  });
  const task: ExtrasAgentResolvedTaskOf<"long-book-transformation"> = {
    agentId: "long-book-transformation",
    profile: DEFAULT_TRANSFORMATION_PROFILE,
    input
  };
  const submit = vi.fn(async (value: SubmitTransformationUnitInput) => ({
    jobId: value.jobId,
    unitId: value.unitId,
    attemptId: value.attemptId,
    inputRevision: value.inputRevision,
    planVersion: value.planVersion,
    savedAt: "2026-11-14T00:00:00.000Z"
  }));
  const services: ExtrasAgentRunServices = {
    runId: "run_01",
    sessionId: "session_01",
    longBookTransformationSubmit: submit
  };
  return { task, submit, services, result: transformationFauxResult(input) };
}

describe("long-book-transformation agent", () => {
  it.each(["diagnose", "structure", "plan", "draft", "review"] as const)(
    "produces provider-compatible arguments for %s",
    (phase) => {
      const { task, services } = fixture(phase);
      const tool = toolNamed(
        longBookTransformationAgent.tools(task, services),
        "submit_transformation_unit"
      );
      expect(() =>
        assertProviderToolParameterSchema(tool.name, tool.parameters)
      ).not.toThrow();
    }
  );

  it("builds Faux plan sections from the stable planning slots", () => {
    const plan = fixture("plan");
    const input = TransformationResolvedInputSchema.parse({
      ...plan.task.input,
      evidence: JSON.stringify({
        planningSlots: [
          { id: "section_1", sourceOrders: [1], targetCharacters: 900 },
          { id: "section_2", sourceOrders: [2], targetCharacters: 1100 }
        ]
      })
    });

    expect(transformationFauxResult(input)).toMatchObject({
      kind: "plan",
      sections: [
        { id: "section_1", sourceOrders: [1], targetCharacters: 900 },
        { id: "section_2", sourceOrders: [2], targetCharacters: 1100 }
      ]
    });
  });

  it.each(["diagnose", "structure", "plan", "draft", "review"] as const)(
    "submits one durable %s unit through the authorized bridge",
    async (phase) => {
      const { task, submit, services, result } = fixture(phase);
      const tool = toolNamed(
        longBookTransformationAgent.tools(task, services),
        "submit_transformation_unit"
      );
      const output = await tool.execute("call_01", { result });

      expect(submit).toHaveBeenCalledWith({
        jobId: task.input.jobId,
        unitId: task.input.unitId,
        attemptId: task.input.attemptId,
        inputRevision: task.input.inputRevision,
        planVersion: task.input.planVersion,
        result
      });
      expect(output.details).toMatchObject({
        kind: "extras-agent-output",
        agentId: "long-book-transformation",
        jobId: task.input.jobId,
        output: {
          kind: "long-book-transformation",
          receipt: {
            unitId: task.input.unitId,
            attemptId: task.input.attemptId
          }
        }
      });
    }
  );

  it("rejects cross-chapter plans, wrong phase output, and a mismatched receipt", async () => {
    const plan = fixture("plan");
    const planTool = toolNamed(
      longBookTransformationAgent.tools(plan.task, plan.services),
      "submit_transformation_unit"
    );
    await expect(
      planTool.execute("call_01", {
        result: {
          kind: "plan",
          sections: [
            {
              id: "section_01",
              title: "越界单元",
              sourceOrders: [9],
              summary: "把来源范围之外的章节写入新单元。",
              goal: "查明真相",
              conflict: "证据不足",
              turn: "暂缓",
              hook: "",
              scene: ""
            }
          ]
        }
      })
    ).rejects.toThrow("来源范围");
    await expect(
      planTool.execute("call_02", {
        result: {
          kind: "review",
          summary: "阶段错配",
          issues: []
        }
      })
    ).rejects.toThrow("当前阶段不一致");

    const stale = fixture("diagnose");
    stale.services.longBookTransformationSubmit = vi.fn(async (value) => ({
      jobId: value.jobId,
      unitId: value.unitId,
      attemptId: "another_attempt",
      inputRevision: value.inputRevision,
      planVersion: value.planVersion,
      savedAt: "2026-11-14T00:00:00.000Z"
    }));
    const staleTool = toolNamed(
      longBookTransformationAgent.tools(stale.task, stale.services),
      "submit_transformation_unit"
    );
    await expect(
      staleTool.execute("call_03", { result: stale.result })
    ).rejects.toThrow("回执与当前授权单元不一致");
  });
});
