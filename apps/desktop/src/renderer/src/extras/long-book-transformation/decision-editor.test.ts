import { expect, it } from "vitest";
import { TransformationPlanSchema } from "@maomaoxiezuo/contracts/renderer";
import { setDecisionAction } from "./decision-editor";

const strategy = {
  premise: "A premise",
  theme: "A theme",
  protagonistArc: "An arc",
  ending: "An ending",
  rules: "Rules",
  arcs: [
    { title: "Arc", summary: "The plot moves forward.", sourceOrders: [1] }
  ],
  characterMerges: []
};
const section = {
  id: "section_01",
  title: "Unit 1",
  sourceOrders: [1, 2],
  summary: "A combined unit",
  goal: "A goal",
  conflict: "A conflict",
  turn: "A turn",
  hook: "",
  scene: ""
};
const mergeDecision = {
  chapterOrder: 1,
  action: "merge" as const,
  functions: ["main_plot" as const],
  reason: "Combine this chapter with chapter 2.",
  preservedInformation: "The central clue.",
  mergeIntoOrder: 2,
  risk: ""
};
const keepDecision = {
  chapterOrder: 2,
  action: "keep" as const,
  functions: ["main_plot" as const],
  reason: "Retain the destination chapter.",
  preservedInformation: "The character choice.",
  risk: ""
};

it("clears the merge-only target when a decision becomes a move", () => {
  const moved = { ...mergeDecision };
  setDecisionAction(moved, "move");

  expect(moved).not.toHaveProperty("mergeIntoOrder");
  expect(
    TransformationPlanSchema.safeParse({
      strategy,
      decisions: [moved, keepDecision],
      sections: [section]
    }).success
  ).toBe(true);
});

it("keeps the merge target when the decision remains a merge", () => {
  const merged = { ...mergeDecision };
  setDecisionAction(merged, "merge");
  expect(merged.mergeIntoOrder).toBe(2);
});
