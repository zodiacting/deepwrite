import { rm } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  fusionShortlist,
  indexFusionChapters,
  type FusionGene
} from "./fusion-candidates";
import { MATERIAL_CATALOG_FIRST_PAGE } from "../material-query-scope";
import { readLongMaterialSource } from "./source-reader";
import { longMaterialFixture } from "./test-support";

const book = (bookId: string) => ({
  bookId,
  chapters: [
    { id: `${bookId}:one`, number: 1 },
    { id: `${bookId}:two`, number: 2 }
  ]
});
const books = indexFusionChapters(["城", "商", "探", "医"].map(book));
const gene = (
  bookId: string,
  mechanism: string,
  tags: Partial<FusionGene> = {}
): FusionGene => ({
  bookId,
  mechanism,
  chapterIds: [`${bookId}:two`],
  needs: [],
  provides: [],
  effects: [],
  ...tags
});
const anchor = gene("城", "收到明日灾报", {
  needs: ["取信于人"],
  provides: ["未来情报"],
  effects: ["抢先布局"]
});
const insurance = gene("商", "赔付担保", {
  provides: ["取信于人"],
  needs: ["未来情报"]
});
const detective = gene("探", "悬赏破案", { needs: ["未来情报"] });
const triage = gene("医", "预置救援", { effects: ["抢先布局"] });

describe("cross-book fusion shortlist", () => {
  it("finds a two-way dependency without a shared phrase in the mechanism, and keeps its evidence", () => {
    const [first] = fusionShortlist(
      books,
      anchor,
      [triage, detective, insurance],
      1
    );
    expect(first).toEqual({
      bookId: "商",
      mechanism: "赔付担保",
      chapters: [{ id: "商:two", number: 2 }],
      meetsAnchorNeeds: ["取信于人"],
      usesAnchorSupply: ["未来情报"],
      sharedEffects: []
    });
  });

  it("adds a new connection before repeating an earlier one, then favors a fresh book on ties", () => {
    const similar = gene("商", "商会背书", { provides: ["取信于人"] });
    const pool = Object.freeze([insurance, similar, detective, triage]);
    const result = fusionShortlist(books, anchor, pool, 3);
    expect(result.map((item) => item.mechanism)).toEqual([
      "赔付担保",
      "预置救援",
      "悬赏破案"
    ]);
    expect(fusionShortlist(books, anchor, pool, 3)).toEqual(result);
  });

  it("does not fill empty slots with unrelated material, self-matches or duplicate mechanisms", () => {
    const pool = [
      gene("城", "预言", { effects: anchor.effects }),
      { ...triage, mechanism: " 收到明日灾报 " },
      gene("探", "收到明日灾报的续集"),
      { ...insurance, provides: ["取信于人", " 取信于人 ", ""] },
      { ...detective, mechanism: " 赔付担保 " }
    ];
    const result = fusionShortlist(books, anchor, pool, 5);
    expect(result).toHaveLength(1);
    expect(result[0]?.meetsAnchorNeeds).toEqual(["取信于人"]);
  });

  it("requires every cited chapter to belong to the selected source, including for the anchor", () => {
    const invalid = [
      gene("未选", "未选书", { effects: anchor.effects }),
      { ...insurance, chapterIds: ["商:one", "探:one"] },
      { ...insurance, chapterIds: [] },
      { ...insurance, chapterIds: ["已删除"] }
    ];
    expect(fusionShortlist(books, anchor, invalid, 3)).toEqual([]);
    expect(
      fusionShortlist(
        books,
        { ...anchor, chapterIds: ["商:two"] },
        [insurance],
        1
      )
    ).toEqual([]);
  });

  it("does not count empty tags, and returns no candidates for invalid budgets", () => {
    const blank = { ...anchor, effects: ["  "] };
    expect(
      fusionShortlist(books, blank, [{ ...triage, effects: [""] }], 3)
    ).toEqual([]);
    for (const size of [0, -1, 0.5, NaN, Infinity]) {
      expect(fusionShortlist(books, anchor, [insurance], size)).toEqual([]);
    }
  });

  it("bounds ranking to one catalog page and preserves input order on ties", () => {
    const pool = Array.from(
      { length: MATERIAL_CATALOG_FIRST_PAGE + 10 },
      (_, i) => gene("医", `方案${i}`, { effects: anchor.effects })
    );
    const result = fusionShortlist(books, anchor, pool, pool.length);
    expect(result.map((item) => item.mechanism)).toEqual(
      pool.slice(0, MATERIAL_CATALOG_FIRST_PAGE).map((item) => item.mechanism)
    );
  });

  it("searches past duplicate hits across 1,000 sources without generating all pairs", () => {
    const others = Array.from({ length: 999 }, (_, i) => book(`book-${i}`));
    const index = indexFusionChapters([book("城"), ...others]);
    const entries = others.flatMap(({ bookId }) =>
      Array.from({ length: 10 }, (_, i) =>
        gene(bookId, `线索${i}`, { effects: anchor.effects })
      )
    );
    entries.push(
      gene("book-998", "末尾互补", {
        needs: anchor.provides,
        provides: anchor.needs
      })
    );
    expect(
      fusionShortlist(index, anchor, entries, 3).map((item) => item.bookId)
    ).toEqual(["book-998", "book-0", "book-1"]);
  });

  it("resolves references against Core chapter cards without returning source prose", async () => {
    const fixture = await longMaterialFixture(4);
    try {
      const source = await readLongMaterialSource(
        fixture.longs,
        fixture.workspaceDirectory,
        fixture.bookId,
        [],
        undefined,
        true
      );
      expect(source.bodies?.length).toBeGreaterThan(0);
      const { id, number } = source.chapters[2]!;
      const partner = gene(source.bookId, "凭声音预警", {
        chapterIds: [id, id],
        effects: anchor.effects
      });
      const index = indexFusionChapters([book("城"), source]);
      const [match] = fusionShortlist(index, anchor, [partner], 1);
      expect(match?.chapters).toEqual([{ id, number }]);
      expect(JSON.stringify(match)).not.toContain("沈砚");
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
    }
  });
});
