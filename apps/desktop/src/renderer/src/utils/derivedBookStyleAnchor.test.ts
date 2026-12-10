import { describe, expect, it, vi } from "vitest";
import {
  upsertStyleAnchorInAgentsMd,
  styleAnchorChaptersFromAgentsMd,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  listBookStyleAnchorChapters,
  saveSelectedBookStyleAnchor
} from "./derivedBookStyleAnchor";
const clean = Array.from(
  { length: 32 },
  (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
).join("\n\n");
function fixture(type: "long" | "short", initial = "# Book") {
  let stored = initial;
  const entries = [1, 2, 3].map((i) => ({
    id: `c${i}`,
    kind: type === "long" ? "chapter" : "section",
    documentId: `body${i}`,
    title: `Chapter ${i}`
  }));
  const write = vi.fn(async ({ content, expectedContent }) => {
    if (expectedContent !== stored) throw new Error("conflict");
    stored = content;
  });
  const read = vi.fn(async ({ fileId, documentId }) => ({
    bookId: "book",
    file: { id: fileId },
    content: clean,
    nextOffset: null as number | null,
    target: "document",
    documentId,
    projectId: "book"
  }));
  const api = {
    long: {
      readAgentsMd: async () => ({
        bookId: "book",
        content: stored,
        truncated: false
      }),
      writeAgentsMd: write,
      getWorkspaceIndex: async () => ({
        bookId: "book",
        workspaceIndex: {
          bookId: "book",
          plot: {
            volumes: [{ id: "v", order: 0 }],
            chapterCards: entries.map((c, i) => ({
              id: c.id,
              title: c.title,
              volumeId: "v",
              narrativeOrder: i
            }))
          },
          chapters: entries.map((c) => ({
            chapterCardId: c.id,
            body: { id: c.documentId }
          }))
        }
      }),
      readDocument: read
    },
    catalog: {
      readWritingContext: async () => ({
        bookId: "book",
        content: stored,
        truncated: false
      }),
      writeWritingContext: write,
      index: async () => ({
        books: [
          {
            id: "book",
            bookType: "short",
            draft: {
              sections: entries.map((c) => ({
                id: c.id,
                title: c.title,
                body: { id: c.documentId }
              }))
            }
          }
        ]
      }),
      readDocument: read
    }
  } as unknown as MaomaoxiezuoApi;
  return {
    api,
    write,
    read,
    entries,
    book: { id: "book", title: "Book", workspaceType: type },
    content: () => stored,
    replaceContent: (content: string) => {
      stored = content;
    }
  };
}
describe.each(["short", "long"] as const)(
  "manual %s chapter anchors",
  (type) => {
    it("explicitly replaces or clears a legacy automatic first-chapter anchor", async () => {
      const old = upsertStyleAnchorInAgentsMd(
        "# Book\nKeep author rules",
        "Old first chapter",
        "book_chapter_1"
      );
      if (!old.ok) throw new Error("fixture");
      const f = fixture(type, old.content);
      expect(f.write).not.toHaveBeenCalled();
      expect(
        (await saveSelectedBookStyleAnchor(f.api, f.book, ["c2"])).ok
      ).toBe(true);
      expect(f.content()).toContain("style-source:book_chapters");
      expect(f.content()).not.toContain("Old first chapter");
      expect(f.content()).toContain("Keep author rules");
      const clear = fixture(type, old.content);
      expect(
        (await saveSelectedBookStyleAnchor(clear.api, clear.book, [])).ok
      ).toBe(true);
      expect(clear.content()).not.toContain("style-anchor");
      expect(clear.content()).toContain("Keep author rules");
    });
    it("selects non-first and multiple chapters, then removes and clears", async () => {
      const f = fixture(type);
      expect(await listBookStyleAnchorChapters(f.api, f.book)).toEqual(
        f.entries
      );
      expect(
        await saveSelectedBookStyleAnchor(f.api, f.book, ["c2", "c3"])
      ).toMatchObject({ ok: true });
      expect(
        styleAnchorChaptersFromAgentsMd(f.content()).map((c) => c.id)
      ).toEqual(["c2", "c3"]);
      expect(f.read).toHaveBeenCalledTimes(2);
      expect(
        (await saveSelectedBookStyleAnchor(f.api, f.book, ["c3"])).ok
      ).toBe(true);
      expect(
        styleAnchorChaptersFromAgentsMd(f.content()).map((c) => c.id)
      ).toEqual(["c3"]);
      expect((await saveSelectedBookStyleAnchor(f.api, f.book, [])).ok).toBe(
        true
      );
      expect(f.content()).toBe("# Book");
    });
    it("rejects foreign IDs and missing clean prose without replacing author anchors", async () => {
      const anchor = upsertStyleAnchorInAgentsMd(
        "# Book",
        "作者原文",
        "author_prose"
      );
      if (!anchor.ok) throw new Error("fixture");
      const f = fixture(type, anchor.content);
      expect(
        (await saveSelectedBookStyleAnchor(f.api, f.book, ["foreign"])).ok
      ).toBe(false);
      f.read.mockResolvedValue({
        bookId: "book",
        file: { id: "body2" },
        content: "殊不知，一场风暴正在酝酿。",
        nextOffset: null,
        target: "document",
        documentId: "body2",
        projectId: "book"
      });
      expect(
        (await saveSelectedBookStyleAnchor(f.api, f.book, ["c2"])).ok
      ).toBe(false);
      expect(f.write).not.toHaveBeenCalled();
      expect(f.content()).toBe(anchor.content);
    });
    it("keeps a newer author anchor when AGENTS changes during chapter readback", async () => {
      const f = fixture(type);
      const original = f.read.getMockImplementation()!;
      f.read.mockImplementation(async (args) => {
        const page = await original(args);
        f.replaceContent("## Style Anchor\nNew author wording");
        return page;
      });
      expect(
        (await saveSelectedBookStyleAnchor(f.api, f.book, ["c2"])).ok
      ).toBe(false);
      expect(f.content()).toBe("## Style Anchor\nNew author wording");
    });
    it("rejects incomplete or mismatched chapter reads", async () => {
      const f = fixture(type);
      f.read.mockResolvedValue({
        bookId: "other",
        file: { id: "body2" },
        content: clean,
        nextOffset: 100,
        target: "document",
        documentId: "body2",
        projectId: "other"
      });
      expect(
        (await saveSelectedBookStyleAnchor(f.api, f.book, ["c2"])).ok
      ).toBe(false);
      expect(f.write).not.toHaveBeenCalled();
    });
  }
);
