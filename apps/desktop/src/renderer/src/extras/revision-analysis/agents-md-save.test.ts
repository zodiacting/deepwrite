import { describe, expect, it, vi, afterEach } from "vitest";
import { ref } from "vue";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import { createRevisionAgentsMdSave } from "./agents-md-save";
import { uiMessage } from "../../ui-feedback";
import { upsertStyleAnchorInAgentsMd } from "@maomaoxiezuo/contracts/renderer";
import { mergeBookAgentsMd } from "../../utils/bookAgentsMd";
vi.mock("../../ui-feedback", () => ({
  uiMessage: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}));
afterEach(() => vi.clearAllMocks());
function fixture(content = "# Book\nExisting rules") {
  const readWritingContext = vi.fn(async ({ bookId }: { bookId: string }) => ({
    bookId,
    content,
    truncated: false
  }));
  const readAgentsMd = vi.fn(async ({ bookId }: { bookId: string }) => ({
    bookId,
    content,
    truncated: false
  }));
  const writeWritingContext = vi.fn<
      (input: { bookId: string; content: string }) => Promise<object>
    >(async () => ({})),
    writeAgentsMd = vi.fn<
      (input: { bookId: string; content: string }) => Promise<object>
    >(async () => ({}));
  const api = {
    catalog: { readWritingContext, writeWritingContext },
    long: { readAgentsMd, writeAgentsMd }
  } as unknown as MaomaoxiezuoApi;
  const result = ref({
    title: "Keep tension",
    description: "Revision preference",
    body: "Show actions instead of explanations",
    report: ""
  });
  return {
    api,
    result,
    readWritingContext,
    readAgentsMd,
    writeWritingContext,
    writeAgentsMd,
    ...createRevisionAgentsMdSave(() => api, result)
  };
}
describe("revision analysis to book writing rules", () => {
  it.each(["short", "script", "long"] as const)(
    "reads, merges and writes rules to %s without saving report or creating a skill",
    async (workspaceType) => {
      const f = fixture();
      expect(
        await f.persistToBookAgentsMd({
          id: "book",
          title: "Book",
          workspaceType
        })
      ).toBe(true);
      const read =
        workspaceType === "long" ? f.readAgentsMd : f.readWritingContext;
      const write =
        workspaceType === "long" ? f.writeAgentsMd : f.writeWritingContext;
      expect(read).toHaveBeenCalledWith({ bookId: "book" });
      expect(write).toHaveBeenCalledWith({
        bookId: "book",
        content: expect.stringContaining("### Keep tension")
      });
      expect(write.mock.calls[0]?.[0]).toMatchObject({
        content: expect.stringContaining("# Book\nExisting rules")
      });
      expect(
        workspaceType === "long" ? f.writeWritingContext : f.writeAgentsMd
      ).not.toHaveBeenCalled();
      expect(f.savingBookRules.value).toBe(false);
      expect(uiMessage.success).toHaveBeenCalledOnce();
    }
  );
  it.each(["short", "script", "long"] as const)(
    "rejects 10000-character overflow for %s before writing",
    async (workspaceType) => {
      const f = fixture("x".repeat(10000));
      expect(
        await f.persistToBookAgentsMd({
          id: "book",
          title: "Book",
          workspaceType
        })
      ).toBe(false);
      expect(f.writeWritingContext).not.toHaveBeenCalled();
      expect(f.writeAgentsMd).not.toHaveBeenCalled();
      expect(uiMessage.error).toHaveBeenCalledWith(
        expect.stringContaining("10,000")
      );
    }
  );
  it("reports truncation and handles read/write failures while retaining the editable result", async () => {
    const f = fixture();
    f.result.value.body = "😀".repeat(1201);
    expect(
      await f.persistToBookAgentsMd({
        id: "book",
        title: "Book",
        workspaceType: "long"
      })
    ).toBe(true);
    expect(uiMessage.success).toHaveBeenCalledWith(
      expect.stringContaining("1,200")
    );
    f.writeAgentsMd.mockRejectedValueOnce(new Error("Write failed"));
    expect(
      await f.persistToBookAgentsMd({
        id: "book",
        title: "Book",
        workspaceType: "long"
      })
    ).toBe(false);
    f.readAgentsMd.mockRejectedValueOnce(new Error("Read failed"));
    expect(
      await f.persistToBookAgentsMd({
        id: "book",
        title: "Book",
        workspaceType: "long"
      })
    ).toBe(false);
    expect(f.result.value.body).toBe("😀".repeat(1201));
    expect(f.savingBookRules.value).toBe(false);
  });
  it("blocks duplicate saves and snapshots the chosen book and rule before async reads", async () => {
    const f = fixture();
    let finish!: (value: {
      bookId: string;
      content: string;
      truncated: boolean;
    }) => void;
    f.readWritingContext.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const target = {
      id: "book",
      title: "Book",
      workspaceType: "short" as const
    };
    const pending = f.persistToBookAgentsMd(target);
    await Promise.resolve();
    expect(await f.persistToBookAgentsMd(target)).toBe(false);
    f.result.value.title = "Changed";
    target.id = "other";
    finish({ bookId: "book", content: "# Original", truncated: false });
    await pending;
    expect(f.writeWritingContext).toHaveBeenCalledWith({
      bookId: "book",
      content: expect.stringContaining("### Keep tension")
    });
  });
  it("never writes truncated or mismatched reads, or empty rules", async () => {
    const f = fixture();
    f.readAgentsMd.mockResolvedValueOnce({
      bookId: "other",
      content: "bad",
      truncated: false
    });
    expect(
      await f.persistToBookAgentsMd({
        id: "book",
        title: "Book",
        workspaceType: "long"
      })
    ).toBe(false);
    f.readAgentsMd.mockResolvedValueOnce({
      bookId: "book",
      content: "partial",
      truncated: true
    });
    expect(
      await f.persistToBookAgentsMd({
        id: "book",
        title: "Book",
        workspaceType: "long"
      })
    ).toBe(false);
    f.result.value.body = " ";
    expect(
      await f.persistToBookAgentsMd({
        id: "book",
        title: "Book",
        workspaceType: "long"
      })
    ).toBe(false);
    expect(f.writeAgentsMd).not.toHaveBeenCalled();
  });
  it("serializes revision and style-anchor entry points against the latest book context", async () => {
    const f = fixture();
    let content = "# Book";
    f.readAgentsMd.mockImplementation(async ({ bookId }) => ({
      bookId,
      content,
      truncated: false
    }));
    f.writeAgentsMd.mockImplementation(async (...args: unknown[]) => {
      content = (args[0] as { content: string }).content;
      return {};
    });
    const book = { id: "book", title: "Book", workspaceType: "long" as const };
    await Promise.all([
      f.persistToBookAgentsMd(book),
      mergeBookAgentsMd(f.api, book, (text) =>
        upsertStyleAnchorInAgentsMd(text, "Favorite prose")
      )
    ]);
    expect(content).toContain("### Keep tension");
    expect(content).toContain("> Favorite prose");
  });
});
