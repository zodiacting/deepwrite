import { describe, expect, it } from "vitest";
import { adaptationPlanEvidence } from "@maomaoxiezuo/contracts/renderer";
import {
  appendAdaptationPrompt,
  scriptAdaptationGuideState
} from "./scriptAdaptationGuide";
import {
  guideAt,
  guideBook
} from "../../../../../../packages/contracts/src/script-adaptation-progress.test-support";

describe("adaptation guide saved evidence", () => {
  it("does not mistake carried-over planning or an empty episode for author confirmation", () => {
    const state = scriptAdaptationGuideState(guideBook(), { version: 1 });
    expect(state.prepared).toBe(true);
    expect(state.hasPlan).toBe(true);
    expect(state.planConfirmed).toBe(false);
    expect(state.saved).toHaveLength(0);
  });
  it("reports accepted file content and missing end states separately", () => {
    const book = guideBook();
    const checkpoint = {
      version: 1 as const,
      plan: { at: guideAt, evidence: adaptationPlanEvidence(book) }
    };
    book.draft.sections[0]!.body.contentBytes = 80;
    const state = scriptAdaptationGuideState(book, checkpoint);
    expect(state.planConfirmed).toBe(true);
    expect(state.saved).toHaveLength(1);
    expect(state.missingStates).toBe(1);
    expect(state.next?.id).toBe("section_2");
  });
  it("appends shortcuts without replacing or sending an existing unsent draft", () => {
    const draft = "我的意见\n保留后门那一场。";
    expect(appendAdaptationPrompt("", "接续指令")).toBe("接续指令");
    expect(appendAdaptationPrompt(draft, "接续指令")).toBe(
      `${draft}\n\n接续指令`
    );
    expect(
      appendAdaptationPrompt(
        appendAdaptationPrompt(draft, "接续指令"),
        "接续指令"
      )
    ).toBe(`${draft}\n\n接续指令`);
  });
});
