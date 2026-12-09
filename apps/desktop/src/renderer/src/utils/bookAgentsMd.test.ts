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

describe("accepted first-chapter bootstrap", () => {
  const clean = Array.from(
    { length: 32 },
    (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
  ).join("\n\n");
  const book: WritableBook = {
    id: "book",
    title: "书",
    workspaceType: "short"
  };
  function source(initial = "# Book", body = clean, first = "body-1") {
    const h = apiFor(initial);
    Object.assign(h.api.catalog, {
      index: vi.fn(async () => ({
        books: [
          {
            id: "book",
            bookType: "short",
            draft: { sections: [{ body: { id: first } }] }
          }
        ]
      })),
      readDocument: vi.fn(async () => ({
        target: "document",
        projectId: "book",
        documentId: "body-1",
        content: body
      }))
    });
    return h;
  }
  it("writes only after accepted Core content is read back and audited", async () => {
    const h = source();
    expect(
      (
        await saveDerivedBookStyleAnchor(h.api, book, {
          accepted: false,
          documentId: "body-1",
          content: clean
        })
      ).ok
    ).toBe(false);
    expect(h.writeWritingContext).not.toHaveBeenCalled();
    expect(
      (
        await saveDerivedBookStyleAnchor(h.api, book, {
          accepted: true,
          documentId: "body-1",
          content: clean
        })
      ).ok
    ).toBe(true);
    expect(inspectBookAgentsMd(h.getStored()).styleAnchorKind).toBe(
      "book_chapter"
    );
    expect(h.writeWritingContext).toHaveBeenCalledTimes(1);
  });
  it.each([
    "## Style Anchor\n作者原句",
    "<!-- maomao:style-anchor:start -->\n作者自定义\n<!-- maomao:style-anchor:end -->"
  ])("never overwrites author anchors: %s", async (initial) => {
    const h = source(initial);
    expect(
      (
        await saveDerivedBookStyleAnchor(h.api, book, {
          accepted: true,
          documentId: "body-1",
          content: clean
        })
      ).ok
    ).toBe(false);
    expect(h.getStored()).toBe(initial);
    expect(h.writeWritingContext).not.toHaveBeenCalled();
  });
  it("rejects failed audits, stale content and non-first chapters", async () => {
    for (const [body, accepted, first] of [
      ["他眼神微眯。\n\n" + clean, "他眼神微眯。\n\n" + clean, "body-1"],
      [clean, clean + "变动", "body-1"],
      [clean, clean, "body-0"]
    ]) {
      const h = source("# Book", body, first);
      expect(
        (
          await saveDerivedBookStyleAnchor(h.api, book, {
            accepted: true,
            documentId: "body-1",
            content: accepted!
          })
        ).ok
      ).toBe(false);
      expect(h.writeWritingContext).not.toHaveBeenCalled();
    }
  });
  it("replaces only an initial preset and is idempotent", async () => {
    const preset = upsertStyleAnchorInAgentsMd(
      "# Book",
      "《书》的初始文风锚点：口语",
      "initial_preset"
    );
    if (!preset.ok) throw new Error("preset");
    const h = source(preset.content);
    const accepted = { accepted: true, documentId: "body-1", content: clean };
    expect((await saveDerivedBookStyleAnchor(h.api, book, accepted)).ok).toBe(
      true
    );
    expect((await saveDerivedBookStyleAnchor(h.api, book, accepted)).ok).toBe(
      false
    );
    expect(h.writeWritingContext).toHaveBeenCalledTimes(1);
  });
});

it("does not derive beside an unmarked author anchor or an edited preset", async () => {
  const preset = upsertStyleAnchorInAgentsMd(
    "# Book",
    "《书》的初始文风锚点：口语",
    "initial_preset"
  );
  if (!preset.ok) throw new Error("preset");
  for (const content of [
    preset.content + "\n\n## Style Anchor\n作者专属风格",
    preset.content.replace("：口语", "：用户改写")
  ]) {
    const h = apiFor(content);
    const result = await saveDerivedBookStyleAnchor(
      h.api,
      { id: "book", title: "书", workspaceType: "short" },
      { accepted: true, documentId: "body", content: "已存" }
    );
    expect(result.ok).toBe(false);
    expect(h.writeWritingContext).not.toHaveBeenCalled();
  }
});
it("passes the original AGENTS content to Core as a compare-and-set condition", async () => {
  const clean = Array.from(
    { length: 32 },
    (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
  ).join("\n\n");
  const h = apiFor("# Original");
  let finish!: () => void;
  let announce!: () => void;
  const reading = new Promise<void>((resolve) => {
    announce = resolve;
  });
  let stored = "# Original";
  h.api.catalog.index = vi.fn(
    async () =>
      ({
        books: [
          {
            id: "book",
            bookType: "short",
            draft: { sections: [{ body: { id: "body" } }] }
          }
        ]
      }) as never
  );
  h.api.catalog.readDocument = vi.fn(async () => {
    announce();
    await new Promise<void>((resolve) => {
      finish = resolve;
    });
    return {
      target: "document",
      projectId: "book",
      documentId: "body",
      content: clean
    };
  }) as never;
  h.api.catalog.writeWritingContext = vi.fn(async (args) => {
    expect(args.expectedContent).toBe("# Original");
    if (args.expectedContent !== stored) throw new Error("changed");
    stored = args.content;
    return { bookId: "book", workspaceType: "short" as const };
  });
  const result = saveDerivedBookStyleAnchor(
    h.api,
    { id: "book", title: "书", workspaceType: "short" },
    { accepted: true, documentId: "body", content: clean }
  );
  await reading;
  stored = "## Style Anchor\n新的作者锚点";
  finish();
  expect((await result).ok).toBe(false);
  expect(stored).toContain("新的作者锚点");
});
it("does not derive when a bound library contains the author's style sample", async () => {
  const clean = Array.from(
    { length: 32 },
    (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
  ).join("\n\n");
  const h = apiFor();
  h.api.catalog.index = vi.fn(
    async () =>
      ({
        books: [
          {
            id: "book",
            bookType: "short",
            linkedMaterialIdsByKind: { draft: ["lib"] },
            draft: { sections: [{ body: { id: "body" } }] }
          }
        ],
        materials: [
          { id: "lib", title: "素材", entries: [{ title: "作者样章" }] }
        ],
        materialGroups: []
      }) as never
  );
  h.api.catalog.readDocument = vi.fn(
    async () =>
      ({
        target: "document",
        projectId: "book",
        documentId: "body",
        content: clean
      }) as never
  );
  expect(
    (
      await saveDerivedBookStyleAnchor(
        h.api,
        { id: "book", title: "书", workspaceType: "short" },
        { accepted: true, documentId: "body", content: clean }
      )
    ).ok
  ).toBe(false);
  expect(h.writeWritingContext).not.toHaveBeenCalled();
});

it("derives from the first long chapter in narrative order after a full readback", async () => {
  const clean = Array.from(
    { length: 32 },
    (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
  ).join("\n\n");
  const h = apiFor();
  h.api.long.getWorkspaceIndex = vi.fn(
    async () =>
      ({
        bookId: "book",
        metadata: { id: "book", linkedMaterialIdsByKind: {} },
        workspaceIndex: {
          bookId: "book",
          plot: {
            volumes: [{ id: "v", order: 0 }],
            chapterCards: [
              { id: "second", volumeId: "v", narrativeOrder: 2 },
              { id: "first", volumeId: "v", narrativeOrder: 1 }
            ]
          },
          chapters: [
            { chapterCardId: "first", body: { id: "first:body" } },
            { chapterCardId: "second", body: { id: "second:body" } }
          ]
        }
      }) as never
  );
  h.api.long.readDocument = vi.fn(async () => ({
    bookId: "book",
    file: { id: "first:body" },
    content: clean,
    nextOffset: null
  })) as never;
  const book = { id: "book", title: "Long", workspaceType: "long" as const };
  expect(
    (
      await saveDerivedBookStyleAnchor(h.api, book, {
        accepted: true,
        documentId: "second:body",
        content: clean
      })
    ).ok
  ).toBe(false);
  expect(
    (
      await saveDerivedBookStyleAnchor(h.api, book, {
        accepted: true,
        documentId: "first:body",
        content: clean
      })
    ).ok
  ).toBe(true);
  expect(h.writeAgentsMd).toHaveBeenCalledWith(
    expect.objectContaining({ expectedContent: "# Book" })
  );
});

it("does not assume missing members of a bound material group contain no user sample", async () => {
  const clean = Array.from(
    { length: 32 },
    (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
  ).join("\n\n");
  const h = apiFor();
  h.api.catalog.index = vi.fn(
    async () =>
      ({
        books: [
          {
            id: "book",
            bookType: "short",
            linkedMaterialIdsByKind: { draft: ["group"] },
            draft: { sections: [{ body: { id: "body" } }] }
          }
        ],
        materials: [],
        materialGroups: [{ id: "group", members: { draft: "missing-lib" } }]
      }) as never
  );
  h.api.catalog.readDocument = vi.fn(
    async () =>
      ({
        target: "document",
        projectId: "book",
        documentId: "body",
        content: clean
      }) as never
  );
  expect(
    (
      await saveDerivedBookStyleAnchor(
        h.api,
        { id: "book", title: "书", workspaceType: "short" },
        { accepted: true, documentId: "body", content: clean }
      )
    ).ok
  ).toBe(false);
  expect(h.writeWritingContext).not.toHaveBeenCalled();
});
