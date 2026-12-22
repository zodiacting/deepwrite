import { effectScope, nextTick, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import {
  readAdaptationCheckpoint,
  writeAdaptationCheckpoint
} from "@maomaoxiezuo/contracts/renderer";
import { guideBook } from "../../../../../../packages/contracts/src/script-adaptation-progress.test-support";
import { useScriptAdaptationGuide } from "./useScriptAdaptationGuide";

const scopes: ReturnType<typeof effectScope>[] = [];
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()));
async function settle() {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
}
function fixture(initialContent = "# 改编进度\n\n作者原有记录\n") {
  const book = shallowRef(guideBook());
  let content = initialContent;
  let blocked = false;
  const readDocument = vi.fn(async () => ({
    content,
    projectRevision: book.value.projectRevision,
    revision: "v1:4:12345678"
  }));
  const saveDocument = vi.fn(async (input: { content: string }) => {
    content = input.content;
  });
  const index = vi.fn(async () => ({ books: [book.value] }));
  const prepareScriptAdaptation = vi.fn();
  const error = vi.fn();
  const success = vi.fn();
  const scope = effectScope();
  scopes.push(scope);
  const guide = scope.run(() =>
    useScriptAdaptationGuide({
      book: () => book.value,
      blocked: () => blocked,
      api: () =>
        ({
          readDocument,
          saveDocument,
          index,
          prepareScriptAdaptation
        }) as unknown as MaomaoxiezuoApi["catalog"],
      refresh: vi.fn(async () => {}),
      error,
      success,
      changed: () => new Error("changed")
    })
  )!;
  return {
    guide,
    scope,
    book,
    readDocument,
    saveDocument,
    index,
    prepareScriptAdaptation,
    error,
    success,
    content: () => content,
    block: (value: boolean) => {
      blocked = value;
    }
  };
}

describe("adaptation confirmation and recovery", () => {
  it("records an explicit author action with both content and project revisions, and restores it on reopening", async () => {
    const f = fixture();
    await settle();
    expect(f.guide.state.value.planConfirmed).toBe(false);
    await Promise.all([f.guide.confirm("plan"), f.guide.confirm("plan")]);
    expect(f.saveDocument).toHaveBeenCalledOnce();
    expect(f.saveDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        baseRevision: "v1:4:12345678",
        baseProjectRevision: 4
      })
    );
    expect(f.content()).toContain("作者原有记录");
    expect(f.guide.state.value.planConfirmed).toBe(true);
    f.scope.stop();
    const reopened = fixture(f.content());
    await settle();
    expect(reopened.guide.state.value.planConfirmed).toBe(true);
    const book = structuredClone(reopened.book.value);
    book.documents.find(({ id }) => id === "outline")!.contentStamp =
      "fs-v1:changed";
    reopened.book.value = book;
    expect(reopened.guide.state.value.planChanged).toBe(true);
  });
  it("keeps confirmation pending on a save conflict or when saved evidence changes before confirmation", async () => {
    const f = fixture();
    await settle();
    f.saveDocument.mockRejectedValueOnce(new Error("conflict"));
    await f.guide.confirm("plan");
    expect(f.guide.state.value.planConfirmed).toBe(false);
    expect(f.success).not.toHaveBeenCalled();
    const changed = structuredClone(f.book.value);
    changed.documents.find(({ id }) => id === "outline")!.contentStamp =
      "fs-v1:new";
    f.index.mockResolvedValueOnce({ books: [changed] });
    await f.guide.confirm("plan");
    expect(f.saveDocument).toHaveBeenCalledTimes(1);
    expect(f.error).toHaveBeenLastCalledWith(new Error("changed"));
  });
  it("does not confirm while a proposal, run or unsaved editor change blocks the action", async () => {
    const f = fixture();
    await settle();
    f.block(true);
    await f.guide.confirm("plan");
    expect(f.saveDocument).not.toHaveBeenCalled();
    f.block(false);
    await f.guide.confirm("readThrough");
    expect(f.saveDocument).not.toHaveBeenCalled();
  });
  it("requires saved end states for read-through and ignores generated progress claims", async () => {
    const f = fixture("模型说：方案确认且首集已完成。人工连读通过。");
    await settle();
    f.book.value.draft.sections[0]!.body.contentBytes = 50;
    f.book.value = structuredClone(f.book.value);
    await f.guide.confirm("readThrough");
    expect(f.saveDocument).not.toHaveBeenCalled();
    const saved = structuredClone(f.book.value);
    saved.draft.sections[0]!.characterState.contentBytes = 30;
    f.book.value = saved;
    await f.guide.confirm("readThrough");
    expect(readAdaptationCheckpoint(f.content()).readThrough).toBeDefined();
    expect(f.guide.state.value.planConfirmed).toBe(false);
  });
  it("recovers a failed progress read and never overwrites a malformed author record", async () => {
    const f = fixture("<!-- maomao-adaptation-checkpoint\ninvalid\n-->");
    await settle();
    expect(f.guide.unavailable.value).toBe(true);
    await f.guide.confirm("plan");
    expect(f.saveDocument).not.toHaveBeenCalled();
    f.readDocument.mockResolvedValue({
      content: writeAdaptationCheckpoint("作者修复的进度", { version: 1 }),
      projectRevision: 4,
      revision: "v1:4:12345678"
    });
    await f.guide.refresh();
    expect(f.guide.unavailable.value).toBe(false);
  });
  it("ignores a late progress read after switching works", async () => {
    const f = fixture();
    await settle();
    let finish!: (value: {
      content: string;
      projectRevision: number;
      revision: string;
    }) => void;
    f.readDocument.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const loading = f.guide.refresh();
    await settle();
    f.book.value = guideBook("another_book");
    await settle();
    finish({
      content: "broken old record",
      projectRevision: 4,
      revision: "old"
    });
    await loading;
    await settle();
    expect(f.guide.unavailable.value).toBe(false);
    expect(f.guide.state.value.planConfirmed).toBe(false);
  });
});

it("keeps legacy settings until author saves and invalidates both old approvals", async () => {
  const f = fixture();
  await settle();
  expect(f.guide.production.value).toMatchObject({
    strategy: "commercial",
    mode: "auto",
    format: "classic"
  });
  f.book.value.draft.sections[0]!.body.contentBytes = 24;
  f.book.value.draft.sections[0]!.characterState.contentBytes = 15;
  f.book.value = structuredClone(f.book.value);
  await f.guide.confirm("plan");
  await f.guide.confirm("readThrough");
  expect(f.guide.state.value.trialConfirmed).toBe(true);
  const next = {
    strategy: "commercial",
    mode: "narrated",
    format: "studio"
  } as const;
  await f.guide.confirm(next);
  expect(readAdaptationCheckpoint(f.content())).toEqual({
    version: 1,
    production: next
  });
  expect(f.guide.state.value.planConfirmed).toBe(false);
  expect(f.content()).toContain("作者原有记录");
  const reopened = fixture(f.content());
  await settle();
  expect(reopened.guide.production.value).toEqual(next);
});
