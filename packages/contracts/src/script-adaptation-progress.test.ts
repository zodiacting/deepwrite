import { describe, expect, it } from "vitest";
import {
  readAdaptationCheckpoint,
  writeAdaptationCheckpoint,
  preserveAdaptationCheckpoint,
  adaptationPlanEvidence,
  adaptationTrialEvidence,
  scriptEpisodeOffset,
  sameAdaptationEvidence
} from "./script-adaptation-progress";
import { guideAt, guideBook } from "./script-adaptation-progress.test-support";

describe("author adaptation confirmations in the existing progress document", () => {
  it("round-trips legacy progress and keeps author text under repeated confirmation", () => {
    const text = "# 进度\n\n作者保留的安排：不能覆盖。\n";
    const record = {
      version: 1 as const,
      plan: { at: guideAt, evidence: { outline: "fs-v1:1" } }
    };
    expect(readAdaptationCheckpoint(text)).toEqual({ version: 1 });
    const saved = writeAdaptationCheckpoint(text, record);
    expect(readAdaptationCheckpoint(saved)).toEqual(record);
    expect(writeAdaptationCheckpoint(saved, record)).toBe(saved);
    expect(saved.startsWith(text)).toBe(true);
    const windows = saved.replaceAll("\n", "\r\n");
    expect(readAdaptationCheckpoint(windows)).toEqual(record);
    expect(
      readAdaptationCheckpoint(writeAdaptationCheckpoint(windows, record))
    ).toEqual(record);
    expect(
      readAdaptationCheckpoint(preserveAdaptationCheckpoint(windows, windows))
    ).toEqual(record);
  });
  it("does not interpret malformed, duplicate or unsupported confirmation records as completion", () => {
    const record = writeAdaptationCheckpoint("", { version: 1 });
    for (const text of [
      record + record,
      "<!-- maomao-adaptation-checkpoint\n{}\n-->",
      '<!-- maomao-adaptation-checkpoint\n{"version":2}\n-->',
      record + "<!-- maomao-adaptation-checkpoint"
    ]) {
      expect(() => readAdaptationCheckpoint(text)).toThrow();
      expect(() => writeAdaptationCheckpoint(text, { version: 1 })).toThrow();
    }
  });
  it("preserves real author records and removes generated confirmations from agent edits", () => {
    const source = writeAdaptationCheckpoint("来源进度", {
      version: 1,
      plan: { at: guideAt, evidence: { outline: "saved" } }
    });
    const generated = writeAdaptationCheckpoint("新的实际保存进度", {
      version: 1,
      readThrough: { at: guideAt, evidence: { body: "fake" } }
    });
    expect(
      readAdaptationCheckpoint(preserveAdaptationCheckpoint(source, generated))
    ).toEqual(readAdaptationCheckpoint(source));
    expect(preserveAdaptationCheckpoint("无作者确认", generated)).not.toContain(
      "checkpoint"
    );
    expect(
      readAdaptationCheckpoint(
        preserveAdaptationCheckpoint(source, "AI忘记保留标记")
      )
    ).toEqual(readAdaptationCheckpoint(source));
  });
  it("invalidates a plan confirmation when its saved files or character list change", () => {
    const book = guideBook();
    const evidence = adaptationPlanEvidence(book);
    book.draft.sections[0]!.body.contentStamp = "fs-v1:episode-save";
    book.documents.find(
      ({ id }) => id === "adaptation_progress"
    )!.contentStamp = "fs-v1:progress-save";
    expect(sameAdaptationEvidence(evidence, adaptationPlanEvidence(book))).toBe(
      true
    );
    book.documents.find(({ id }) => id === "outline")!.contentStamp =
      "fs-v1:changed";
    expect(sameAdaptationEvidence(evidence, adaptationPlanEvidence(book))).toBe(
      false
    );
  });
  it("skips only an untouched starter followed by an actual first episode, never a gap", () => {
    const book = guideBook();
    const [starter, saved] = book.draft.sections;
    Object.assign(starter!, { id: "episode-1", title: "第一集" });
    saved!.body.contentBytes = 70;
    expect(scriptEpisodeOffset(book.draft.sections)).toBe(0);
    saved!.title = "第1集 雨巷";
    expect(scriptEpisodeOffset(book.draft.sections)).toBe(1);
    expect(adaptationTrialEvidence(book)).toEqual({
      [saved!.body.id]: saved!.body.contentStamp,
      [saved!.characterState.id]: saved!.characterState.contentStamp
    });
    starter!.characterState.contentBytes = 1;
    expect(scriptEpisodeOffset(book.draft.sections)).toBe(0);
    starter!.characterState.contentBytes = 0;
    starter!.wordCountRequirement = "保留原稿";
    expect(scriptEpisodeOffset(book.draft.sections)).toBe(0);
    starter!.wordCountRequirement = "";
    starter!.body.contentBytes = 1;
    expect(scriptEpisodeOffset(book.draft.sections)).toBe(0);
  });
  it("records consecutive trial episodes and invalidates a read-through after text/state changes", () => {
    const book = guideBook();
    book.draft.sections[0]!.body.contentBytes = 50;
    book.draft.sections[2]!.body.contentBytes = 50;
    expect(Object.keys(adaptationTrialEvidence(book))).toHaveLength(2);
    book.draft.sections[1]!.body.contentBytes = 50;
    const evidence = adaptationTrialEvidence(book);
    expect(Object.keys(evidence)).toHaveLength(6);
    book.draft.sections[0]!.characterState.contentStamp = "fs-v1:changed";
    expect(
      sameAdaptationEvidence(evidence, adaptationTrialEvidence(book))
    ).toBe(false);
    expect(sameAdaptationEvidence({}, {})).toBe(false);
  });
});
