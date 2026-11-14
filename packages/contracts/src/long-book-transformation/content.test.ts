import { describe, expect, it } from "vitest";
import {
  TransformationDecisionSchema,
  TransformationOptionsSchema,
  TransformationPlanSchema,
  TransformationResultSchema,
  TransformationSourceSchema
} from "./content";
import { TransformationJobSchema, TransformationUnitSchema } from "./job";
import {
  TransformationCoreOperationSchema,
  TransformationPublicCommandSchemas
} from "./commands";

const strategy = {
  premise: "主角追查铜铃。",
  theme: "承担选择。",
  protagonistArc: "从逃避到主动。",
  ending: "主角承担选择的结果。",
  rules: "只保留证据支持的事实。",
  characterMerges: [],
  arcs: [{ title: "追查", summary: "进入城中寻找线索。", sourceOrders: [1] }]
};
const section = {
  id: "section_01",
  title: "入城",
  sourceOrders: [1],
  summary: "主角决定进城。",
  goal: "进入城门。",
  conflict: "守门人阻拦。",
  turn: "主角交出铜铃。"
};
const keepDecision = {
  chapterOrder: 1,
  action: "keep",
  functions: ["main_plot"],
  reason: "推进主线。"
};
const completedJob = () => ({
  schemaVersion: 1,
  id: "transform_01",
  revision: 8,
  createdAt: "2026-11-14T00:00:00.000Z",
  updatedAt: "2026-11-14T00:00:00.000Z",
  source: { kind: "long", bookId: "book_01" },
  sourceTitle: "原作",
  sourceFingerprint: "a".repeat(64),
  sourceChapterCount: 1,
  sourceCharacters: 10,
  kind: "condensation",
  options: { targetTitle: "精编版" },
  modelId: "model_01",
  thinkingLevel: "off",
  profileId: "transformation-general",
  phase: "completed",
  status: "completed",
  units: [
    {
      id: "diagnose:1",
      phase: "diagnose",
      status: "done",
      sourceOrders: [1],
      attempts: 1,
      inputRevision: "rev-1",
      outputHash: "hash",
      updatedAt: "2026-11-14T00:00:00.000Z"
    },
    {
      id: "structure:main",
      phase: "structure",
      status: "done",
      sourceOrders: [1],
      attempts: 1,
      inputRevision: "rev-2",
      outputHash: "hash",
      updatedAt: "2026-11-14T00:00:00.000Z"
    },
    {
      id: "plan:1",
      phase: "plan",
      status: "done",
      sourceOrders: [1],
      attempts: 1,
      inputRevision: "rev-3",
      outputHash: "hash",
      updatedAt: "2026-11-14T00:00:00.000Z"
    },
    {
      id: "draft:section_01",
      phase: "draft",
      status: "done",
      sourceOrders: [1],
      sectionId: "section_01",
      attempts: 1,
      inputRevision: "rev-4",
      updatedAt: "2026-11-14T00:00:00.000Z"
    },
    {
      id: "review:section_01",
      phase: "review",
      status: "done",
      sourceOrders: [1],
      sectionId: "section_01",
      attempts: 1,
      inputRevision: "rev-5",
      outputHash: "hash",
      updatedAt: "2026-11-14T00:00:00.000Z"
    }
  ],
  plan: { strategy, decisions: [keepDecision], sections: [section] },
  planVersion: 1,
  approvedPlanVersion: 1,
  target: { kind: "long", bookId: "target_01", title: "精编版" }
});

describe("long-book transformation contracts", () => {
  it("keeps source identity and transformation intent independent", () => {
    expect(
      TransformationSourceSchema.parse({
        kind: "decomposition",
        jobId: "decomposition_01"
      })
    ).toEqual({ kind: "decomposition", jobId: "decomposition_01" });
    expect(
      TransformationOptionsSchema.parse({ targetTitle: "精编版" })
    ).toMatchObject({ fidelity: "balanced", preserveCharacters: [] });
    expect(
      TransformationOptionsSchema.safeParse({
        targetTitle: "剧本版",
        screenplayFormat: "short_drama",
        fidelity: "faithful"
      }).success
    ).toBe(true);
    expect(
      TransformationSourceSchema.safeParse({
        kind: "continuation",
        jobId: "job_01"
      }).success
    ).toBe(false);
  });

  it("rejects duplicate source decisions and duplicate target ids", () => {
    expect(
      TransformationPlanSchema.safeParse({
        strategy,
        decisions: [keepDecision, keepDecision],
        sections: [section]
      }).success
    ).toBe(false);
    expect(
      TransformationPlanSchema.safeParse({
        strategy,
        decisions: [keepDecision],
        sections: [section, section]
      }).success
    ).toBe(false);
  });

  it("requires valid merge targets and maps merged chapters together", () => {
    const missingTarget = { ...keepDecision, action: "merge" };
    const selfMerge = { ...keepDecision, action: "merge", mergeIntoOrder: 1 };
    const strayTarget = { ...keepDecision, mergeIntoOrder: 2 };
    expect(TransformationDecisionSchema.safeParse(missingTarget).success).toBe(
      false
    );
    expect(TransformationDecisionSchema.safeParse(selfMerge).success).toBe(
      false
    );
    expect(TransformationDecisionSchema.safeParse(strayTarget).success).toBe(
      false
    );

    const mergeDecision = {
      ...keepDecision,
      action: "merge",
      mergeIntoOrder: 2
    };
    const targetDecision = { ...keepDecision, chapterOrder: 2 };
    const mergedSection = { ...section, sourceOrders: [1, 2] };
    expect(
      TransformationPlanSchema.safeParse({
        strategy: {
          ...strategy,
          arcs: [{ ...strategy.arcs[0], sourceOrders: [1, 2] }]
        },
        decisions: [mergeDecision, targetDecision],
        sections: [mergedSection]
      }).success
    ).toBe(true);
    expect(
      TransformationPlanSchema.safeParse({
        strategy,
        decisions: [mergeDecision],
        sections: [section]
      }).success
    ).toBe(false);
    expect(
      TransformationPlanSchema.safeParse({
        strategy,
        decisions: [mergeDecision, { ...targetDecision, action: "delete" }],
        sections: [mergedSection]
      }).success
    ).toBe(false);
  });

  it("enforces unique units and coherent running and completed state", () => {
    const runningUnit = {
      id: "diagnose:1",
      phase: "diagnose",
      status: "running",
      sourceOrders: [1],
      attempts: 1,
      attemptId: "attempt_01",
      inputRevision: "rev-1",
      updatedAt: "2026-11-14T00:00:00.000Z"
    };
    const runningJob = {
      ...completedJob(),
      phase: "diagnose",
      status: "running",
      units: [runningUnit]
    };
    expect(TransformationJobSchema.safeParse(runningJob).success).toBe(true);
    expect(
      TransformationJobSchema.safeParse({
        ...runningJob,
        units: [{ ...runningUnit, attemptId: undefined }]
      }).success
    ).toBe(false);
    expect(
      TransformationUnitSchema.safeParse({
        ...runningUnit,
        status: "pending",
        error: "运行已停止，可继续。",
        attemptId: undefined
      }).success
    ).toBe(true);
    expect(
      TransformationUnitSchema.safeParse({
        ...runningUnit,
        status: "conflict",
        error: "目标正文发生冲突。"
      }).success
    ).toBe(true);

    const duplicateJob = {
      ...runningJob,
      status: "idle",
      units: [
        { ...runningUnit, status: "pending", attemptId: undefined },
        { ...runningUnit, status: "pending", attemptId: undefined }
      ]
    };
    expect(TransformationJobSchema.safeParse(duplicateJob).success).toBe(false);
    expect(TransformationJobSchema.safeParse(completedJob()).success).toBe(
      true
    );
    expect(
      TransformationJobSchema.safeParse({
        ...completedJob(),
        plan: {
          ...completedJob().plan,
          sections: [{ ...section, sourceOrders: [2] }]
        }
      }).success
    ).toBe(false);
    expect(
      TransformationJobSchema.safeParse({
        ...completedJob(),
        units: completedJob().units.map((unit) =>
          unit.id === "review:section_01"
            ? { ...unit, status: "pending" }
            : unit
        )
      }).success
    ).toBe(false);
    expect(
      TransformationJobSchema.safeParse({
        ...completedJob(),
        nextUnitId: "review:section_01"
      }).success
    ).toBe(false);
  });

  it("keeps releaseUnit internal to the Core operation contract", () => {
    expect(
      TransformationCoreOperationSchema.safeParse({
        operation: "releaseUnit",
        jobId: "transform_01",
        unitId: "diagnose:1",
        attemptId: "attempt_01",
        outcome: "stopped"
      }).success
    ).toBe(true);
    expect(
      TransformationPublicCommandSchemas.some(
        (schema) =>
          schema.shape.type.safeParse("longBookTransformation.releaseUnit")
            .success
      )
    ).toBe(false);
  });

  it("requires source-linked draft content and explicit plan approval before draft units", () => {
    const draft = TransformationResultSchema.safeParse({
      kind: "draft",
      sectionId: "section_01",
      body: "城门前，他举起铜铃。",
      endState: "主角进入城中。"
    });
    expect(draft.success).toBe(true);
    expect(
      TransformationJobSchema.safeParse({
        schemaVersion: 1,
        id: "transform_01",
        revision: 1,
        createdAt: "2026-11-14T00:00:00.000Z",
        updatedAt: "2026-11-14T00:00:00.000Z",
        source: { kind: "long", bookId: "book_01" },
        sourceTitle: "原作",
        sourceFingerprint: "a".repeat(64),
        sourceChapterCount: 1,
        sourceCharacters: 10,
        kind: "condensation",
        options: { targetTitle: "精编版" },
        modelId: "model_01",
        thinkingLevel: "off",
        profileId: "transformation-general",
        phase: "draft",
        status: "idle",
        units: [
          {
            id: "draft:section_01",
            phase: "draft",
            status: "pending",
            sourceOrders: [1],
            sectionId: "section_01",
            attempts: 0,
            inputRevision: "source-v1-plan-v1",
            updatedAt: "2026-11-14T00:00:00.000Z"
          }
        ],
        plan: {
          strategy: {
            premise: "主角追查铜铃。",
            theme: "承担选择。",
            protagonistArc: "从逃避到主动。",
            ending: "主角承担选择的结果。",
            rules: "只保留证据支持的事实。",
            characterMerges: [],
            arcs: [
              {
                title: "追查",
                summary: "进入城中寻找线索。",
                sourceOrders: [1]
              }
            ]
          },
          decisions: [keepDecision],
          sections: [section]
        },
        planVersion: 1,
        target: { kind: "long", bookId: "target_01", title: "精编版" }
      }).success
    ).toBe(false);
  });
});
