import { describe, expect, it, vi } from "vitest";
import {
  TEAM_RESULT_MAX_CHARACTERS,
  type TeamResultReadQuery
} from "@maomaoxiezuo/contracts";
import { createTeamResultCapture } from "./team-result-capture";
import {
  createTeamResultStore,
  type StoredTeamResult
} from "./team-result-store";

function result(
  id: string,
  text: string,
  overrides: Partial<StoredTeamResult["metadata"]> = {}
): StoredTeamResult {
  return {
    id,
    name: "Writer",
    text,
    metadata: {
      characterCount: text.length,
      complete: true,
      completedSections: [],
      missingSections: [],
      ...overrides
    }
  };
}

function paged(
  id: string,
  text: string,
  query: TeamResultReadQuery,
  completedSections: string[] = []
) {
  const content = text.slice(query.offset, query.offset + query.limit);
  const end = query.offset + content.length;
  return {
    resultId: id,
    content,
    totalCharacters: text.length,
    nextOffset: end < text.length ? end : null,
    complete: true,
    completedSections,
    missingSections: []
  };
}

describe("verbatim team results", () => {
  it.each(["live", "persisted"] as const)(
    "restores declared order across a %s continuation",
    async (source) => {
      const root = createTeamResultCapture(["ep1", "ep2"], 2000, () => {});
      await root.tool.execute("submit", {
        section_id: "ep2",
        content: "Second\n\nunit"
      });
      const resumed = createTeamResultCapture([], 2000, () => {}, "root");
      for (const [section_id, content] of [
        ["extraB", "First extra"],
        ["ep1", "First unit"],
        ["extraA", "Second extra"]
      ]) {
        await resumed.tool.execute("submit", { section_id, content });
      }
      const live = createTeamResultStore("test");
      live.put({
        ...result("root", root.text(), root.metadata()),
        sections: root.sectionTexts()
      });
      live.put({
        ...result("resumed", resumed.text(), resumed.metadata(true)),
        sections: resumed.sectionTexts()
      });
      const store =
        source === "live"
          ? live
          : createTeamResultStore("test", (query) =>
              live.read(query.resultId, query.offset, query.limit)
            );
      await expect(store.resolveFullText("resumed")).resolves.toMatchObject({
        text: "First unit\n\nSecond\n\nunit\n\nFirst extra\n\nSecond extra"
      });
    }
  );

  it("blocks an undeclared multipart prefix until its terminal section arrives", async () => {
    const capture = createTeamResultCapture([], 2000, () => {});
    const store = createTeamResultStore("test");
    const save = () =>
      store.put({
        ...result("multipart", capture.text(), capture.metadata(true)),
        sections: capture.sectionTexts()
      });
    await capture.tool.execute("submit", {
      section_id: "ep1/part1",
      content: "First part"
    });
    save();
    expect(capture.metadata(true)).toMatchObject({
      complete: false,
      missingSections: ["ep1"]
    });
    await expect(store.resolveFullText("multipart")).rejects.toThrow(
      "resume_result_id"
    );
    await capture.tool.execute("submit", {
      section_id: "ep1",
      content: "Final part"
    });
    save();
    await expect(store.resolveFullText("multipart")).resolves.toMatchObject({
      text: "First part\n\nFinal part"
    });
  });
  it("groups out-of-order units and orders every part before its base", async () => {
    const capture = createTeamResultCapture(["20", "1"], 2000, () => {});
    for (const [section_id, content] of [
      ["1", "Second unit\n"],
      ["20/part1", "  First line 😀"],
      ["20/part2", "Middle\n"],
      ["20", "End  "]
    ]) {
      await capture.tool.execute("submit", { section_id, content });
    }
    const first = "  First line 😀\n\nMiddle\n\n\nEnd  ";
    expect(capture.sectionTexts()).toEqual({
      "20": first,
      "1": "Second unit\n"
    });
    const store = createTeamResultStore("test");
    store.put({
      ...result("finished", capture.text(), capture.metadata(true)),
      sections: capture.sectionTexts()
    });
    await expect(
      store.resolveFullText("finished", { sectionId: "20" })
    ).resolves.toEqual({
      resultId: "finished",
      sectionId: "20",
      name: "Writer",
      text: first
    });
    await expect(store.resolveFullText("finished")).resolves.toMatchObject({
      text: first + "\n\nSecond unit\n"
    });
  });

  it("reconstructs persisted pages verbatim and rejects a section lookup on flat text", async () => {
    const text = " 😀甲\n乙  ".repeat(3000);
    const read = vi.fn(async (query: TeamResultReadQuery) =>
      query.resultId === "stored" ? paged("stored", text, query, ["ep1"]) : null
    );
    const store = createTeamResultStore("test", read);
    await expect(store.resolveFullText("stored")).resolves.toEqual({
      resultId: "stored",
      text
    });
    expect(read.mock.calls.length).toBeGreaterThan(2);
    expect(read.mock.calls.every(([query]) => query.sessionId === "test")).toBe(
      true
    );
    await expect(
      store.resolveFullText("stored", { sectionId: "ep1", locale: "en-US" })
    ).rejects.toThrow(/ep1.*Flat persisted text/);
  });

  it("recovers section boundaries from historical result pages", async () => {
    const text = "第一集\n\n第二集";
    const store = createTeamResultStore("test", async (query) => ({
      ...paged("historical", text, query, ["ep1", "ep2"]),
      sectionLengths: [3, 3]
    }));
    await expect(
      store.resolveFullText("historical", { sectionId: "ep2" })
    ).resolves.toMatchObject({ text: "第二集", sectionId: "ep2" });
  });

  it("merges resumed parts and finds completed sections in earlier checkpoints", async () => {
    const store = createTeamResultStore("test");
    store.put({
      ...result("partial", "one\n\nother", {
        complete: false,
        completedSections: ["a/part1", "b"],
        missingSections: ["a"]
      }),
      sections: { a: "one", b: "other" }
    });
    store.put({
      ...result("resumed", "two\n\nnew", {
        continuedFrom: "partial",
        completedSections: ["a", "c"]
      }),
      sections: { a: "two", c: "new" }
    });
    await expect(store.resolveFullText("resumed")).resolves.toMatchObject({
      text: "one\n\ntwo\n\nother\n\nnew"
    });
    await expect(
      store.resolveFullText("resumed", { sectionId: "a" })
    ).resolves.toMatchObject({ text: "one\n\ntwo" });
    await expect(
      store.resolveFullText("resumed", { sectionId: "b" })
    ).resolves.toMatchObject({ text: "other" });
    await expect(store.resolveFullText("partial")).rejects.toThrow(
      "resume_result_id"
    );
    await expect(
      store.resolveFullText("resumed", { sectionId: "z" })
    ).rejects.toThrow(/z.*a\/part1、b、a、c/);
  });

  it("keeps all text when only part of a continuation chain has section data", async () => {
    const store = createTeamResultStore("test", async (query) =>
      query.resultId === "old"
        ? { ...paged("old", "prefix", query, ["ep1/part1"]), complete: false }
        : null
    );
    store.put({
      ...result("new", "suffix", {
        continuedFrom: "old",
        completedSections: ["ep1"]
      }),
      sections: { ep1: "suffix" }
    });
    await expect(store.resolveFullText("new")).resolves.toMatchObject({
      text: "prefix\n\nsuffix"
    });
    await expect(
      store.resolveFullText("new", { sectionId: "ep1" })
    ).rejects.toThrow("ep1/part1");
  });

  it("rejects stale complete results with an unfinished multipart section in their chain", async () => {
    const store = createTeamResultStore("test", async (query) =>
      query.resultId === "partial-history"
        ? paged("partial-history", "first part", query, ["ep1/part1"])
        : null
    );
    store.put(
      result("continued", "later text", {
        continuedFrom: "partial-history",
        completedSections: ["ep2"]
      })
    );
    await expect(store.resolveFullText("continued")).rejects.toThrow(
      "resume_result_id"
    );
  });

  it("rejects cycles, excess depth, missing IDs and empty results", async () => {
    const store = createTeamResultStore("test");
    store.put(result("cycle-a", "x", { continuedFrom: "cycle-b" }));
    store.put(result("cycle-b", "y", { continuedFrom: "cycle-a" }));
    await expect(
      store.resolveFullText("cycle-a", { locale: "en-US" })
    ).rejects.toThrow("cycle");
    for (let i = 0; i < 21; i++) {
      store.put(
        result(`link-${i}`, "x", i ? { continuedFrom: `link-${i - 1}` } : {})
      );
    }
    await expect(store.resolveFullText("link-20")).rejects.toThrow("20");
    await expect(store.resolveFullText("missing")).rejects.toThrow("missing");
    store.put(result("empty", " \n"));
    await expect(store.resolveFullText("empty")).rejects.toThrow("为空");
  });

  it("aborts and refuses stalled or oversized pagination", async () => {
    const controller = new AbortController();
    const aborting = createTeamResultStore("test", async (query) => {
      controller.abort();
      return paged("aborted", "whole", query);
    });
    await expect(
      aborting.resolveFullText("aborted", { signal: controller.signal })
    ).rejects.toMatchObject({ name: "AbortError" });
    const bad = createTeamResultStore("test", async (query) => ({
      ...paged(query.resultId, "first", query),
      ...(query.resultId === "stalled"
        ? { nextOffset: 0 }
        : { totalCharacters: TEAM_RESULT_MAX_CHARACTERS + 1 })
    }));
    await expect(bad.resolveFullText("stalled")).rejects.toThrow(
      "分页没有推进"
    );
    await expect(bad.resolveFullText("oversized")).rejects.toThrow(
      "超过保存上限"
    );
  });
});
