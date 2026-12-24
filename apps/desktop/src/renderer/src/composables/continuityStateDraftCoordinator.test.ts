import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createContinuityStateDraftCoordinator,
  isCurrentContinuityStateDraft
} from "./continuityStateDraftCoordinator";
import type {
  ContinuityStateDraft,
  ContinuityStateTaskInput
} from "@maomaoxiezuo/contracts";

const input = (sourceRevision: string, body = "saved chapter body"): ContinuityStateTaskInput => ({
  jobId: `job_${sourceRevision}`,
  workspaceType: "long",
  workspaceId: "longbook_alpha",
  sectionId: "chapter_one",
  sectionTitle: "第一章",
  sourceRevision,
  body,
  foreshadowing: []
});

const draft = (sourceRevision: string): ContinuityStateDraft => ({
  workspaceType: "long",
  workspaceId: "longbook_alpha",
  sectionId: "chapter_one",
  sectionTitle: "第一章",
  sourceRevision,
  chapterEndState: "人物抵达城门。",
  handoff: "下一章从城门处继续。",
  characterState: "长篇不适用。",
  foreshadowing: []
});

afterEach(() => vi.useRealTimers());

describe("continuity state draft coordinator", () => {
  it("debounces repeated saves for the same chapter", async () => {
    vi.useFakeTimers();
    const extract = vi.fn(async (value: ContinuityStateTaskInput) => draft(value.sourceRevision));
    const onDraft = vi.fn();
    const coordinator = createContinuityStateDraftCoordinator({ extract, onDraft });
    coordinator.schedule(input("v1"));
    coordinator.schedule(input("v2"));
    await vi.advanceTimersByTimeAsync(17_999);
    expect(extract).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await Promise.resolve();
    expect(extract).toHaveBeenCalledTimes(1);
    expect(extract).toHaveBeenCalledWith(input("v2"), expect.any(AbortSignal));
    expect(onDraft).toHaveBeenCalledWith(draft("v2"));
    coordinator.dispose();
  });

  it("ignores an older extraction that resolves after a newer save", async () => {
    vi.useFakeTimers();
    let resolveOld!: (value: ContinuityStateDraft) => void;
    const extract = vi
      .fn<(value: ContinuityStateTaskInput) => Promise<ContinuityStateDraft>>()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveOld = resolve)))
      .mockImplementationOnce(async (value) => draft(value.sourceRevision));
    const onDraft = vi.fn();
    const coordinator = createContinuityStateDraftCoordinator({ extract, onDraft });
    coordinator.schedule(input("v1"));
    await vi.advanceTimersByTimeAsync(18_000);
    coordinator.schedule(input("v2"));
    resolveOld(draft("v1"));
    await Promise.resolve();
    expect(onDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(18_000);
    await Promise.resolve();
    expect(onDraft).toHaveBeenCalledExactlyOnceWith(draft("v2"));
    coordinator.dispose();
  });

  it("requires the returned revision and every quoted passage to match saved text", () => {
    const source = input("v1", "她推开门，桌上留着一封信。");
    expect(isCurrentContinuityStateDraft(source, draft("v1"))).toBe(true);
    source.foreshadowing=[{beatId:"beat_one",title:"信",note:""}];
    expect(isCurrentContinuityStateDraft(source,{...draft("v1"),foreshadowing:[{beatId:"beat_one",status:"committed",note:"信",quote:"一封信"}]})).toBe(true);
    expect(
      isCurrentContinuityStateDraft(source, {
        ...draft("v1"),
        foreshadowing: [
          { beatId: "beat_one", status: "committed", note: "已兑现", quote: "空中出现火球" }
        ]
      })
    ).toBe(false);
    expect(isCurrentContinuityStateDraft(source, draft("v0"))).toBe(false);
  });
});
