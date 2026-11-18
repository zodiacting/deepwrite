import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  MaomaoxiezuoApi,
  DecompositionWritingSource
} from "@maomaoxiezuo/contracts";
import {
  createDecompositionWritingContinuation,
  writingContinuationPending
} from "./decompositionWritingContinuation";

afterEach(() => {
  writingContinuationPending.value = false;
});
function fixture() {
  const openWritingSource = vi.fn<() => Promise<DecompositionWritingSource>>(
    async () => ({ bookId: "source_book" })
  );
  const prepareConversation = vi.fn(async () => ({
    sourceBookId: "source_book",
    kind: "screenplay_adaptation" as const,
    planningNotes: "完整已保存的规划"
  }));
  const openOriginal = vi.fn(async () => true);
  const openTarget = vi.fn(async () => {});
  const adapt = vi.fn(async () => {});
  const decompose = vi.fn(async () => {});
  const warn = vi.fn();
  const list = vi.fn(async () => [] as unknown[]);
  const api = {
    longBookDecomposition: { openWritingSource },
    longBookTransformation: { prepareConversation, list }
  } as unknown as MaomaoxiezuoApi;
  return {
    openWritingSource,
    prepareConversation,
    list,
    openOriginal,
    openTarget,
    adapt,
    decompose,
    warn,
    bridge: createDecompositionWritingContinuation({
      api: () => api,
      openOriginal,
      openTarget,
      adapt,
      decompose,
      warn
    })
  };
}
describe("decomposition conversation entry routing", () => {
  it("opens a saved adaptation task directly in the screenplay conversation", async () => {
    const f = fixture();
    f.openWritingSource.mockResolvedValue({
      bookId: "source_book",
      writingIntent: "screenplay_adaptation"
    });
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "adaptation_job" }
    });
    expect(f.adapt).toHaveBeenCalledWith("source_book", {
      preferExisting: true,
      planningNotes: ""
    });
    expect(f.openOriginal).not.toHaveBeenCalled();
    expect(f.prepareConversation).not.toHaveBeenCalled();
    expect(f.openWritingSource).toHaveBeenCalledOnce();
  });
  it("keeps explicit novel refinement ahead of a saved adaptation purpose", async () => {
    const f = fixture();
    f.openWritingSource.mockResolvedValue({
      bookId: "source_book",
      writingIntent: "screenplay_adaptation"
    });
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "adaptation_job" },
      kind: "condensation"
    });
    expect(f.openOriginal).toHaveBeenCalledWith("source_book");
    expect(f.adapt).not.toHaveBeenCalled();
  });
  it("reuses a historical plan and blocks running batches for saved adaptation intent", async () => {
    const f = fixture();
    f.openWritingSource.mockResolvedValue({
      bookId: "source_book",
      writingIntent: "screenplay_adaptation"
    });
    f.list.mockResolvedValue([
      {
        id: "saved",
        source: { kind: "decomposition", jobId: "adaptation_job" },
        kind: "screenplay_adaptation",
        status: "stopped"
      }
    ]);
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "adaptation_job" }
    });
    expect(f.prepareConversation).toHaveBeenCalledWith({ jobId: "saved" });
    expect(f.adapt).toHaveBeenCalledWith("source_book", {
      preferExisting: true,
      planningNotes: "完整已保存的规划"
    });
    f.list.mockResolvedValue([
      {
        id: "live",
        source: { kind: "decomposition", jobId: "adaptation_job" },
        kind: "screenplay_adaptation",
        status: "running"
      }
    ]);
    f.adapt.mockClear();
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "adaptation_job" }
    });
    expect(f.adapt).not.toHaveBeenCalled();
    expect(f.warn).toHaveBeenCalledWith(expect.any(Error));
  });
  it("opens the original writing conversation without choosing adaptation or refinement", async () => {
    const f = fixture();
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "materials_job" }
    });
    expect(f.openWritingSource).toHaveBeenCalledWith("materials_job");
    expect(f.openOriginal).toHaveBeenCalledWith("source_book");
    expect(f.adapt).not.toHaveBeenCalled();
    expect(f.list).not.toHaveBeenCalled();
    expect(f.prepareConversation).not.toHaveBeenCalled();
  });
  it("keeps the full saved batch plan when continuing an existing task without a target", async () => {
    const f = fixture();
    await f.bridge.start({ jobId: "saved_job" });
    expect(f.adapt).toHaveBeenCalledWith("source_book", {
      preferExisting: true,
      planningNotes: "完整已保存的规划"
    });
  });
  it("opens existing drafts for chat rather than creating a second screenplay", async () => {
    const f = fixture();
    const target = {
      kind: "script" as const,
      bookId: "existing_script",
      title: "已写剧本"
    };
    f.prepareConversation.mockResolvedValueOnce({
      sourceBookId: "source_book",
      kind: "screenplay_adaptation",
      planningNotes: "规划",
      target
    } as never);
    await f.bridge.start({ jobId: "saved_job" });
    expect(f.openTarget).toHaveBeenCalledWith(target);
    expect(f.adapt).not.toHaveBeenCalled();
  });
  it("opens the original for refinement and uses decomposition for imported-only sources", async () => {
    const f = fixture();
    await f.bridge.start({
      source: { kind: "long", bookId: "source_book" },
      kind: "condensation"
    });
    expect(f.openOriginal).toHaveBeenCalledWith("source_book");
    expect(f.adapt).not.toHaveBeenCalled();
    await f.bridge.start({
      source: {
        kind: "imported",
        sourceId: "source",
        sourceRevision: 1,
        confirmationId: "confirmed"
      },
      kind: "screenplay_adaptation"
    });
    expect(f.decompose).toHaveBeenCalledOnce();
    expect(f.decompose).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "imported", sourceId: "source" }),
      "screenplay_adaptation"
    );
  });
  it("keeps the current page when source preparation or navigation fails and releases the busy state", async () => {
    const f = fixture();
    f.openWritingSource.mockRejectedValueOnce(new Error("原文缺失"));
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "broken" },
      kind: "screenplay_adaptation"
    });
    expect(f.openOriginal).not.toHaveBeenCalled();
    expect(f.warn).toHaveBeenCalled();
    f.openOriginal.mockResolvedValueOnce(false);
    await f.bridge.start({
      source: { kind: "long", bookId: "source_book" }
    });
    expect(f.adapt).not.toHaveBeenCalled();
    expect(f.bridge.pending.value).toBe(false);
    f.adapt.mockRejectedValueOnce(new Error("剧本创建失败"));
    await f.bridge.start({
      source: { kind: "long", bookId: "source_book" },
      kind: "screenplay_adaptation"
    });
    expect(f.warn).toHaveBeenLastCalledWith(new Error("剧本创建失败"));
    expect(f.bridge.pending.value).toBe(false);
  });
  it("reuses the saved task from a completed decomposition entry and blocks a matching live batch", async () => {
    const f = fixture();
    f.list.mockResolvedValueOnce([
      {
        id: "saved",
        source: { kind: "decomposition", jobId: "materials_job" },
        kind: "screenplay_adaptation",
        status: "stopped"
      }
    ]);
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "materials_job" },
      kind: "screenplay_adaptation"
    });
    expect(f.prepareConversation).toHaveBeenCalledWith({ jobId: "saved" });
    expect(f.adapt).toHaveBeenCalledWith("source_book", {
      preferExisting: true,
      planningNotes: "完整已保存的规划"
    });
    f.list.mockResolvedValueOnce([
      {
        id: "live",
        source: { kind: "decomposition", jobId: "materials_job" },
        kind: "screenplay_adaptation",
        status: "running"
      }
    ]);
    f.adapt.mockClear();
    await f.bridge.start({
      source: { kind: "decomposition", jobId: "materials_job" },
      kind: "screenplay_adaptation"
    });
    expect(f.adapt).not.toHaveBeenCalled();
    expect(f.warn).toHaveBeenCalledWith(expect.any(Error));
  });
});
