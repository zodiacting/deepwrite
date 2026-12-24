import {
  LONG_BOOK_GENRES,
  SHORT_BOOK_GENRES,
  SCRIPT_BOOK_GENRES
} from "@maomaoxiezuo/contracts/renderer";
import { describe, expect, it } from "vitest";
import {
  WEBNOVEL_GENRE_SUITES,
  genreSuitesForSelection,
  resolveGenreSuiteProfile
} from "./webnovelGenreSuites";
import { openDirections } from "./webnovel-genre-suites/openDirections";

describe("open story directions", () => {
  it("keeps stable unique IDs and complete bilingual content", () => {
    const ids = WEBNOVEL_GENRE_SUITES.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const suite of WEBNOVEL_GENRE_SUITES) {
      expect(suite.label["zh-CN"].trim()).not.toBe("");
      expect(suite.label["en-US"].trim()).not.toBe("");
      expect(suite.hint["zh-CN"].trim()).not.toBe("");
      expect(suite.hint["en-US"].trim()).not.toBe("");
    }
  });

  it("offers an independent open direction for every top-level long and short genre", () => {
    expect(LONG_BOOK_GENRES).toHaveLength(30);
    expect(LONG_BOOK_GENRES).toContain("冒险探索");
    expect(LONG_BOOK_GENRES).toContain("神话传说");
    expect(LONG_BOOK_GENRES).toContain("其他");
    expect(SHORT_BOOK_GENRES).toHaveLength(15);
    expect(SCRIPT_BOOK_GENRES).toEqual(expect.arrayContaining(["都市逆袭","玄幻修仙",
      "世情",
      "追妻",
      "科幻",
      "悬疑",
      "其他"
    ]));
    for (const genre of LONG_BOOK_GENRES)
      expect(
        genreSuitesForSelection("long", genre).some((s) =>
          s.genres.includes(genre)
        ),
        genre
      ).toBe(true);
    for (const genre of SHORT_BOOK_GENRES)
      expect(
        genreSuitesForSelection("short", genre).some((s) =>
          s.genres.includes(genre)
        ),
        genre
      ).toBe(true);
  });

  it("keeps 60 long and 33 short open directions alongside legacy IDs", () => {
    expect(
      openDirections.filter((item) => item.workspaceTypes.includes("long"))
    ).toHaveLength(61);
    expect(
      openDirections.filter((item) => item.workspaceTypes.includes("short"))
    ).toHaveLength(33);
    expect(
      WEBNOVEL_GENRE_SUITES.filter(
        (item) => item.id.startsWith("open_long_") && !item.id.endsWith("_open")
      )
    ).toHaveLength(60);
    expect(
      WEBNOVEL_GENRE_SUITES.filter(
        (item) =>
          item.id.startsWith("open_short_") && !item.id.endsWith("_open")
      )
    ).toHaveLength(32);
  });

  it("keeps new directions open and does not prescribe a plot mechanism", () => {
    const directions = WEBNOVEL_GENRE_SUITES.filter((item) =>
      item.id.startsWith("open_")
    );
    for (const suite of directions) {
      expect(suite.trackPresetId).toBe("none");
      expect(suite.narrativeMode).toBe("standard_webnovel");
      expect(suite.cadenceRule).toContain("可选视角");
      expect(suite.cadenceRule).not.toMatch(
        /账本|扣费|每章|必须|严禁|倒计时|反派|打脸/u
      );
    }
  });

  it("defaults to free writing and custom genres stay open", () => {
    expect(resolveGenreSuiteProfile("long", "仙侠").id).toBe("free");
    expect(resolveGenreSuiteProfile("short", "悬疑").id).toBe("free");
    expect(
      genreSuitesForSelection("long", "自定义题材").map((s) => s.id)
    ).toEqual(["free"]);
    expect(
      genreSuitesForSelection("short", "自定义题材").map((s) => s.id)
    ).toEqual(["free"]);
  });

  it("keeps saved legacy suite IDs resolvable for existing books", () => {
    for (const [kind, id] of [
      ["long", "xianxia_goudao"],
      ["long", "ancient_farming_homestead"],
      ["short", "short_family_slap"]
    ] as const) {
      const suite = resolveGenreSuiteProfile(kind, "其他", id);
      expect(suite.id).toBe(id);
      expect(suite.workspaceTypes).toContain(kind);
    }
  });
});
