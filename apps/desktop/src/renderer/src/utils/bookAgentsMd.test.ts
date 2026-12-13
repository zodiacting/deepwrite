import { describe, expect, it, vi } from "vitest";
import {
  upsertStyleAnchorInAgentsMd,
  upsertTrackPresetInAgentsMd,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  saveDerivedBookStyleAnchor,
  clearBookStyleAnchor,
  inspectBookAgentsMd,
  readBookAgentsMd,
  removeStyleAnchorFromAgentsMd,
  saveBookNarrativeMode,
  migrateBookToOpenStoryDirections,
  type WritableBook
} from "./bookAgentsMd";

const STYLE_START = "<!-- maomao:style-anchor:start -->";
const STYLE_END = "<!-- maomao:style-anchor:end -->";
const TRACK_START = "<!-- maomao:track-preset:start -->";
const TRACK_END = "<!-- maomao:track-preset:end -->";
const STYLE_INSTRUCTION =
  "创作或润色正文时，请优先贴合以下基准段落的句式节奏、用词质感、情绪张力与对白密度（不要照搬具体情节）：";

function apiFor(content = "# Book") {
  let stored = content;
  const readAgentsMd = vi.fn(async ({ bookId }: { bookId: string }) => ({
    bookId,
    content: stored,
    truncated: false
  }));
  const readWritingContext = vi.fn(async ({ bookId }: { bookId: string }) => ({
    bookId,
    workspaceType: "short" as const,
    content: stored,
    truncated: false
  }));
  const writeAgentsMd = vi.fn(async ({ content }: { content: string }) => {
    stored = content;
    return { bookId: "book" };
  });
  const writeWritingContext = vi.fn(
    async ({ content }: { content: string }) => {
      stored = content;
      return { bookId: "book", workspaceType: "short" as const };
    }
  );
  return {
    api: {
      long: { readAgentsMd, writeAgentsMd },
      catalog: { readWritingContext, writeWritingContext }
    } as unknown as MaomaoxiezuoApi,
    readAgentsMd,
    readWritingContext,
    writeAgentsMd,
    writeWritingContext,
    getStored: () => stored
  };
}

const book = (workspaceType: WritableBook["workspaceType"]): WritableBook => ({
  id: "book",
  title: "Book",
  workspaceType
});

describe("inspectBookAgentsMd", () => {
  it("classifies an absent or empty style anchor as none", () => {
    expect(inspectBookAgentsMd("hello")).toMatchObject({
      styleAnchorKind: "none",
      narrativeMode: null
    });
    expect(
      inspectBookAgentsMd(`${STYLE_START}\n${STYLE_END}`).styleAnchorKind
    ).toBe("none");
  });

  it.each([
    ["initial_preset", "《悬疑》的初始文风锚点：冷峻克制"],
    ["fingerprint", "来源：本地真实样章分析\n【实测定量节奏指纹】短句"],
    ["author_prose", "天色暗下来。她没有回头。"]
  ] as const)("classifies %s anchors", (kind, text) => {
    const inspection = inspectBookAgentsMd(
      `${STYLE_START}\n${text}\n${STYLE_END}`
    );
    expect(inspection.styleAnchorKind).toBe(kind);
    expect(inspection.styleAnchorText).toBe(text);
    expect(inspection.styleAnchorCharCount).toBe(Array.from(text).length);
  });

  it("cleans the generated prose block and counts Unicode code points", () => {
    const content = [
      STYLE_START,
      "## 本书文风锚点（Style Anchor）",
      STYLE_INSTRUCTION,
      "> 第一行😀",
      "> 第二行",
      STYLE_END
    ].join("\n");
    const inspection = inspectBookAgentsMd(content);
    expect(inspection.styleAnchorText).toBe("第一行😀\n第二行");
    expect(inspection.styleAnchorCharCount).toBe(8);
    expect(inspection.totalCharCount).toBe(Array.from(content).length);
  });

  it("reads a clean track-preset preview", () => {
    const inspection = inspectBookAgentsMd(
      `${TRACK_START}\n  连载节奏\n每章留钩子  \n${TRACK_END}`
    );
    expect(inspection.hasTrackPreset).toBe(true);
    expect(inspection.trackPresetPreview).toBe("连载节奏\n每章留钩子");
  });
});

describe("book style anchor utilities", () => {
  it("reads and persists the narrative mode through the serialized AGENTS.md merge", async () => {
    const store = apiFor("# Book");
    const saved = await saveBookNarrativeMode(
      store.api,
      book("short"),
      "standard_webnovel",
      "zh-CN"
    );
    expect(saved.ok).toBe(true);
    expect(store.writeWritingContext).toHaveBeenCalledOnce();
    expect(store.getStored()).toContain("maomao:narrative-mode:start");
    expect(inspectBookAgentsMd(store.getStored()).narrativeMode).toBe(
      "standard_webnovel"
    );
  });

  it("round-trips style anchors and track presets together", () => {
    const withStyle = upsertStyleAnchorInAgentsMd(
      "# Book",
      "《悬疑》的初始文风锚点：冷峻克制"
    );
    expect(withStyle.ok).toBe(true);
    if (!withStyle.ok) return;
    const withTrack = upsertTrackPresetInAgentsMd(
      withStyle.content,
      "连载节奏\n每章留钩子"
    );
    expect(withTrack.ok).toBe(true);
    if (!withTrack.ok) return;
    const inspected = inspectBookAgentsMd(withTrack.content);
    expect(inspected.styleAnchorKind).toBe("initial_preset");
    expect(inspected.styleAnchorText).toBe("《悬疑》的初始文风锚点：冷峻克制");
    expect(inspected.hasTrackPreset).toBe(true);
    expect(inspected.trackPresetPreview).toBe("连载节奏\n每章留钩子");
  });

  it("migrates legacy routing while preserving author rules and style prose", async () => {
    const oldSuite = `<!-- maomao:genre-suite:start -->
## 旧题材方向：强制账本与倒计时
旧套件规则
<!-- maomao:genre-suite:end -->`;
    const legacyStyle = "《悬疑》的初始文风锚点（冷峻｜匹配标签：悬疑｜A档）：";
    const content = [
      "# Book",
      "作者手写：不要替主角加超能力。",
      TRACK_START,
      "每章必须对账并反转",
      TRACK_END,
      oldSuite,
      STYLE_START,
      legacyStyle,
      "> 夜雨落在玻璃上。她没有开灯。",
      STYLE_END
    ].join("\n\n");
    const fixture = apiFor(content);

    const result = await migrateBookToOpenStoryDirections(
      fixture.api,
      book("long")
    );

    expect(result.ok).toBe(true);
    const saved = fixture.getStored();
    expect(saved).toContain("作者手写：不要替主角加超能力。");
    expect(saved).toContain("> 夜雨落在玻璃上。她没有开灯。");
    expect(saved).not.toContain(TRACK_START);
    expect(saved).not.toContain("旧题材方向：强制账本与倒计时");
    expect(saved).toContain("自由创作");
  });

  it("removes only the style anchor and preserves the preset and user notes", () => {
    const content = [
      "# Book",
      "保留的用户备注",
      TRACK_START,
      "连载节奏",
      TRACK_END,
      STYLE_START,
      "正文锚点",
      STYLE_END,
      "结尾备注"
    ].join("\n\n");
    const result = removeStyleAnchorFromAgentsMd(content);
    expect(result).toContain("保留的用户备注");
    expect(result).toContain(TRACK_START);
    expect(result).toContain("结尾备注");
    expect(result).not.toContain(STYLE_START);
    expect(result).not.toMatch(/\n{3,}/u);
    expect(
      removeStyleAnchorFromAgentsMd(`${STYLE_START}\nx\n${STYLE_END}`)
    ).toBe("");
  });
});

describe("book agents markdown API helpers", () => {
  it.each(["long", "short"] as const)(
    "reads and clears the style anchor for %s books through the serialized API path",
    async (workspaceType) => {
      const fixture = apiFor(
        `# Book\n\n${TRACK_START}\nPreset\n${TRACK_END}\n\n${STYLE_START}\nAnchor\n${STYLE_END}`
      );
      const target = book(workspaceType);
      const inspection = await readBookAgentsMd(fixture.api, target);
      expect(inspection.styleAnchorText).toBe("Anchor");
      if (workspaceType === "long")
        expect(fixture.readAgentsMd).toHaveBeenCalledWith({ bookId: "book" });
      else
        expect(fixture.readWritingContext).toHaveBeenCalledWith({
          bookId: "book"
        });

      await expect(clearBookStyleAnchor(fixture.api, target)).resolves.toEqual({
        ok: true
      });
      expect(fixture.getStored()).toContain("Preset");
      expect(fixture.getStored()).toContain("# Book");
      expect(fixture.getStored()).not.toContain(STYLE_START);
      if (workspaceType === "long")
        expect(fixture.writeAgentsMd).toHaveBeenCalledOnce();
      else expect(fixture.writeWritingContext).toHaveBeenCalledOnce();
    }
  );

  it("returns a truncated result without writing when the source is incomplete", async () => {
    const fixture = apiFor(`${STYLE_START}\nAnchor\n${STYLE_END}`);
    vi.mocked(fixture.api.long.readAgentsMd).mockResolvedValue({
      bookId: "book",
      content: fixture.getStored(),
      truncated: true
    });
    await expect(
      clearBookStyleAnchor(fixture.api, book("long"))
    ).resolves.toEqual({ ok: false, reason: "truncated" });
    expect(fixture.writeAgentsMd).not.toHaveBeenCalled();
  });
});

describe("accepting prose never promotes a style anchor", () => {
  it.each(["short", "long"] as const)(
    "leaves %s contexts untouched",
    async (workspaceType) => {
      const h = apiFor("# Author context");
      const result = await saveDerivedBookStyleAnchor(
        h.api,
        { id: "book", title: "Book", workspaceType },
        {
          accepted: true,
          documentId: "body",
          content: "正文".repeat(500)
        }
      );
      expect(result).toEqual({
        ok: false,
        reason: "manual_selection_required"
      });
      expect(h.readAgentsMd).not.toHaveBeenCalled();
      expect(h.readWritingContext).not.toHaveBeenCalled();
      expect(h.writeAgentsMd).not.toHaveBeenCalled();
      expect(h.writeWritingContext).not.toHaveBeenCalled();
    }
  );
});

it("distinguishes the automatic first-chapter anchor from manual chapter selections", () => {
  const content =
    "<!-- maomao:style-anchor:start -->\n<!-- maomao:style-source: book_chapter_1 -->\n旧正文\n<!-- maomao:style-anchor:end -->";
  expect(inspectBookAgentsMd(content).styleAnchorKind).toBe(
    "legacy_auto_chapter"
  );
  expect(inspectBookAgentsMd(content).chapters).toEqual([]);
  expect(inspectBookAgentsMd(content).styleAnchorText).toBe("旧正文");
});
