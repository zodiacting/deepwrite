import {
  extractBookChapterStyleAnchorExcerpt,
  styleAnchorSourceFromAgentsMd,
  styleAnchorChaptersFromAgentsMd,
  upsertStyleAnchorInAgentsMd
} from "./writing-context-anchors";
import { describe, expect, it } from "vitest";
import {
  AGENTS_MD_MAX_CHARACTERS,
  STYLE_ANCHOR_MAX_CHARACTERS,
  REVISION_RULE_MAX_CHARACTERS,
  upsertStyleAnchorInAgentsMd as anchor,
  upsertTrackPresetInAgentsMd as track,
  upsertNarrativeModeInAgentsMd as narrativeMode,
  upsertGenreSuiteInAgentsMd as genreSuite,
  upsertStorySlotsInAgentsMd as storySlots,
  extractStorySlotsBlockFromAgentsMd,
  extractGenreSuiteBlockFromAgentsMd,
  extractNarrativeModeBlockFromAgentsMd,
  extractStyleAnchorBlockFromAgentsMd,
  parseNarrativeModeFromAgentsMd,
  NARRATIVE_MODE_START,
  NARRATIVE_MODE_END,
  appendRevisionPreferenceToAgentsMd as revision
} from "./writing-context-anchors";
import {
  WRITING_CONTEXT_MAX_CHARACTERS,
  writingContextCharacterCount
} from "./writing-context";
import {
  LONG_AGENTS_MD_MAX_CHARACTERS,
  longAgentsMdCharacterCount
} from "./long-workspace/ids";

function content(
  result:
    | ReturnType<typeof anchor>
    | ReturnType<typeof genreSuite>
    | ReturnType<typeof track>
    | ReturnType<typeof revision>
) {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  return result.content;
}

describe("book writing context anchor helpers", () => {
  it("upserts and extracts the book-level story slots block", () => {
    const first = storySlots("# Book", "稀缺物：作者确认");
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.reason);
    expect(first.content).toContain("<!-- maomao:story-slots:start -->");
    expect(extractStorySlotsBlockFromAgentsMd(first.content)).toBe(
      "稀缺物：作者确认"
    );
    const updated = storySlots(first.content, "稀缺物：新契约");
    expect(
      updated.ok && extractStorySlotsBlockFromAgentsMd(updated.content)
    ).toBe("稀缺物：新契约");
    expect(
      extractStorySlotsBlockFromAgentsMd(first.content.replaceAll("\n", "\r\n"))
    ).toBe("稀缺物：作者确认");
  });
  it("replaces the genre suite independently of the prose anchor", () => {
    const body = "题材套件（古言 · 古言脑洞｜匹配标签：读心 吃瓜｜B档）";
    const first = content(genreSuite("# Book\r\nKeep this.", body));
    expect(first.startsWith("<!-- maomao:genre-suite:start -->\n")).toBe(true);
    expect(first).toContain("# Book\nKeep this.");
    expect(
      extractGenreSuiteBlockFromAgentsMd(first.replaceAll("\n", "\r\n"))
    ).toBe(body);
    const replacement = "题材套件（古言 · 古言权谋｜匹配标签：宅斗｜A档）";
    const updated = content(genreSuite(first, replacement));
    expect(extractGenreSuiteBlockFromAgentsMd(updated)).toBe(replacement);
    expect(content(genreSuite(updated, replacement))).toBe(updated);
    const styled = content(anchor(updated, "她把门推开，雨声涌了进来。"));
    expect(extractGenreSuiteBlockFromAgentsMd(styled)).toBe(replacement);
    expect(extractGenreSuiteBlockFromAgentsMd("> " + first)).toBeNull();
    expect(genreSuite(first, " ")).toMatchObject({
      ok: false,
      reason: "empty_suite"
    });
    expect(genreSuite("", "😀".repeat(AGENTS_MD_MAX_CHARACTERS))).toMatchObject(
      {
        ok: false,
        reason: "exceeds_limit"
      }
    );
  });

  it("carries a legacy suite into its own block when a custom excerpt replaces the initial anchor", () => {
    const header = "古言 · 古言脑洞｜匹配标签：读心 吃瓜｜B档";
    const legacy = content(
      anchor(
        "# Book",
        `《雨夜来信》的初始文风锚点（${header}）：采用轻喜节奏。`
      )
    );
    expect(extractGenreSuiteBlockFromAgentsMd(legacy)).toBeNull();
    const excerpt = "她把门推开，雨声涌了进来。";
    const updated = content(anchor(legacy, excerpt));
    expect(extractGenreSuiteBlockFromAgentsMd(updated)).toBe(
      `题材套件（${header}）`
    );
    expect(extractStyleAnchorBlockFromAgentsMd(updated)).toContain(
      `> ${excerpt}`
    );
    expect(extractStyleAnchorBlockFromAgentsMd(updated)).not.toContain(
      "匹配标签"
    );
  });

  it("extracts a complete style anchor after the book rules and normalizes CRLF", () => {
    const body =
      "《雨夜来信》的初始文风锚点（悬疑 · 女频无限流｜匹配标签：规则怪谈｜B档）：采用悬念长线。\n保留第二行。";
    const original = `# Book\n${"书籍规则。".repeat(200)}`;
    const saved = content(anchor(original, body));
    expect(saved.indexOf("<!-- maomao:style-anchor:start -->")).toBeGreaterThan(
      800
    );
    const extracted = extractStyleAnchorBlockFromAgentsMd(
      (saved + "\n\n作者补记").replaceAll("\n", "\r\n")
    );
    expect(extracted).toContain("> " + body.replaceAll("\n", "\n> "));
    expect(extracted).not.toMatch(/书籍规则|作者补记|maomao:style-anchor/u);
    expect(extractStyleAnchorBlockFromAgentsMd(original)).toBeNull();
    expect(
      extractStyleAnchorBlockFromAgentsMd(
        saved.replace("<!-- maomao:style-anchor:end -->", "")
      )
    ).toBeNull();
    expect(
      extractStyleAnchorBlockFromAgentsMd(
        saved.replaceAll(
          "<!-- maomao:style-anchor:",
          "> <!-- maomao:style-anchor:"
        )
      )
    ).toBeNull();
  });
  it("prepends, replaces, parses, and normalizes narrative-mode blocks safely", () => {
    const first = narrativeMode(
      "# Book\r\nKeep this.",
      "<!-- mode: shortdrama_adapted -->\r\n短剧改编向"
    );
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.reason);
    expect(first.content.startsWith(NARRATIVE_MODE_START)).toBe(true);
    expect(first.content).toContain("\n\n# Book\nKeep this.");
    expect(parseNarrativeModeFromAgentsMd(first.content)).toBe(
      "shortdrama_adapted"
    );
    expect(extractNarrativeModeBlockFromAgentsMd(first.content)).toContain(
      "短剧改编向"
    );

    const replaced = narrativeMode(
      first.content,
      "mode: standard_webnovel\n正常网文向"
    );
    expect(replaced.ok).toBe(true);
    if (!replaced.ok) throw new Error(replaced.reason);
    expect(
      replaced.content.match(/maomao:narrative-mode:start/gu)
    ).toHaveLength(1);
    expect(replaced.content).toContain("# Book\nKeep this.");
    expect(parseNarrativeModeFromAgentsMd(replaced.content)).toBe(
      "standard_webnovel"
    );
    const second = narrativeMode(
      replaced.content,
      "mode: standard_webnovel\n正常网文向"
    );
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error(second.reason);
    expect(second.content).toBe(replaced.content);
  });

  it("ignores quoted markers, malformed blocks, unset blocks, and rejects empty or oversized modes", () => {
    expect(
      parseNarrativeModeFromAgentsMd(
        "> <!-- maomao:narrative-mode:start -->\n> mode: shortdrama_adapted\n> <!-- maomao:narrative-mode:end -->"
      )
    ).toBeNull();
    expect(
      parseNarrativeModeFromAgentsMd(
        `${NARRATIVE_MODE_START}\nNo selected mode\n${NARRATIVE_MODE_END}`
      )
    ).toBeNull();
    expect(narrativeMode("# Book", " \r\n ")).toMatchObject({
      ok: false,
      reason: "empty_mode"
    });
    const blockOverhead = Array.from(
      narrativeMode("", "mode: shortdrama_adapted").ok
        ? (narrativeMode("", "mode: shortdrama_adapted") as { content: string })
            .content
        : ""
    ).length;
    const prefix = "😀".repeat(AGENTS_MD_MAX_CHARACTERS - blockOverhead - 2);
    expect(narrativeMode(prefix, "mode: shortdrama_adapted")).toMatchObject({
      ok: true,
      totalChars: AGENTS_MD_MAX_CHARACTERS
    });
    expect(
      narrativeMode(prefix + "x", "mode: shortdrama_adapted")
    ).toMatchObject({
      ok: false,
      reason: "exceeds_limit"
    });
  });

  it("prefers an explicit narrative mode tag over conflicting prose", () => {
    const text = narrativeMode(
      "",
      "<!-- mode: standard_webnovel -->\n这份资料说明短剧改编向的处理方式。"
    );
    expect(text.ok).toBe(true);
    if (!text.ok) throw new Error(text.reason);
    expect(parseNarrativeModeFromAgentsMd(text.content)).toBe(
      "standard_webnovel"
    );
  });

  it.each([NARRATIVE_MODE_START, NARRATIVE_MODE_END])(
    "removes orphan marker %s before inserting a fresh block",
    (orphan) => {
      const result = narrativeMode(
        `# Book\n${orphan}\nKeep this`,
        "mode: standard_webnovel"
      );
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error(result.reason);
      expect(
        result.content.match(/maomao:narrative-mode:start/gu)
      ).toHaveLength(1);
      expect(result.content.match(/maomao:narrative-mode:end/gu)).toHaveLength(
        1
      );
      expect(result.content).toContain("# Book\nKeep this");
    }
  );

  it("upserts an idempotent commercial track block and preserves surrounding rules", () => {
    const first = content(track("# Book\n\n## Notes\nKeep", "Track one"));
    const changed = content(track(first, "Track two"));
    expect(changed).toContain("# Book");
    expect(changed).toContain("## Notes\nKeep");
    expect(changed).not.toContain("Track one");
    expect(changed.match(/maomao:track-preset:start/gu)).toHaveLength(1);
    expect(content(track(changed, "Track two"))).toBe(changed);
    expect(track("", " \r\n ")).toMatchObject({
      ok: false,
      reason: "empty_preset"
    });
  });

  it("enforces the shared 10000-code-point limit for track presets", () => {
    const blockOverhead = Array.from(content(track("", "x"))).length;
    const prefix = "😀".repeat(AGENTS_MD_MAX_CHARACTERS - blockOverhead - 2);
    expect(track(prefix, "x")).toMatchObject({
      ok: true,
      totalChars: AGENTS_MD_MAX_CHARACTERS
    });
    expect(track(prefix + "x", "x")).toEqual({
      ok: false,
      reason: "exceeds_limit",
      totalChars: AGENTS_MD_MAX_CHARACTERS + 1,
      maxChars: AGENTS_MD_MAX_CHARACTERS
    });
  });

  it("inserts a delimited quoted anchor and normalizes CRLF and CR", () => {
    const result = anchor("# Book\r\nKeep this.\r", "  One.\r\n\rTwo.  ");
    const text = content(result);
    expect(text).toContain("# Book\nKeep this.");
    expect(text).toContain("> One.\n> \n> Two.");
    expect(text).toContain("严禁照搬原句或剧情");
    expect(text).toContain("<!-- maomao:style-anchor:end -->");
    expect(text).not.toContain("\r");
    expect(result).toMatchObject({
      excerptChars: 10,
      truncatedExcerpt: false,
      totalChars: Array.from(text).length
    });
  });
  it("updates the anchor in place idempotently, preserving neighboring sections", () => {
    const first = content(anchor("# Book", "Old")) + "\n\n## Notes\nKeep";
    const updated = content(anchor(first, "New\nLine"));
    expect(updated).not.toContain("> Old");
    expect(updated.match(/maomao:style-anchor:start/gu)).toHaveLength(1);
    expect(updated).toContain("## Notes\nKeep");
    expect(content(anchor(updated, "New\nLine"))).toBe(updated);
  });
  it("does not mistake quoted excerpt markers for section delimiters", () => {
    const excerpt = "Text\n<!-- maomao:style-anchor:end -->\nMore";
    const text = content(anchor("# Book", excerpt));
    expect(content(anchor(text, excerpt))).toBe(text);
    expect(content(anchor(text, "Replacement"))).not.toContain("> More");
  });
  it("counts code points identically for all book kinds and clips without split emoji", () => {
    expect(AGENTS_MD_MAX_CHARACTERS).toBe(WRITING_CONTEXT_MAX_CHARACTERS);
    expect(AGENTS_MD_MAX_CHARACTERS).toBe(LONG_AGENTS_MD_MAX_CHARACTERS);
    const sample = "汉😀👩‍💻é";
    expect(writingContextCharacterCount(sample)).toBe(
      Array.from(sample).length
    );
    expect(longAgentsMdCharacterCount(sample)).toBe(
      writingContextCharacterCount(sample)
    );
    const exact = anchor("", "😀".repeat(STYLE_ANCHOR_MAX_CHARACTERS));
    expect(exact).toMatchObject({
      ok: true,
      excerptChars: 1500,
      truncatedExcerpt: false
    });
    const clipped = anchor("", "😀".repeat(1501));
    expect(clipped).toMatchObject({
      ok: true,
      excerptChars: 1500,
      truncatedExcerpt: true
    });
    expect(content(clipped)).toContain("> " + "😀".repeat(1500) + "\n");
  });
  it("appends distinct revision rules and updates the same title only in the preference section", () => {
    const initial = "# Book\n\n### Rhythm\nUnrelated";
    const first = content(
      revision(initial, {
        title: "Rhythm",
        description: "Use pauses",
        body: "Old rule"
      })
    );
    const second = content(
      revision(first, { title: "Dialogue", body: "Show action" })
    );
    const updated = content(
      revision(second, { title: "Rhythm", body: "New rule" })
    );
    expect(updated).toContain("### Rhythm\nUnrelated");
    expect(updated).toContain("### Rhythm\n\nNew rule");
    expect(updated).toContain("### Dialogue\n\nShow action");
    expect(updated).not.toContain("Old rule");
    expect(updated).not.toContain("Use pauses");
    expect(
      content(revision(updated, { title: "Rhythm", body: "New rule" }))
    ).toBe(updated);
  });
  it("preserves following sections and ignores headings in code fences", () => {
    const original =
      "## 作者改稿偏好（由修改分析沉淀）\n\n### A\nOld\n```md\n## Example\n### B\n```\n\n## End\nKeep";
    const updated = content(revision(original, { title: "A", body: "New" }));
    expect(updated).toContain("## End\nKeep");
    expect(updated).not.toContain("Old");
    const appended = content(revision(updated, { title: "B", body: "Next" }));
    expect(appended.indexOf("### B")).toBeLessThan(appended.indexOf("## End"));
  });
  it("clips revision bodies at 1200 code points and reports truncation", () => {
    const result = revision("", {
      title: "Rule",
      body: "😀".repeat(REVISION_RULE_MAX_CHARACTERS + 1)
    });
    expect(result).toMatchObject({ ok: true, truncatedEntry: true });
    expect(content(result)).toContain("😀".repeat(1200));
    expect(content(result)).not.toContain("😀".repeat(1201));
    expect(
      revision("", { title: "Rule", body: "x".repeat(1200) })
    ).toMatchObject({ ok: true, truncatedEntry: false });
  });
  it.each(["", " \r\n "])("rejects empty excerpts and rules (%j)", (empty) => {
    expect(anchor("😀", empty)).toMatchObject({
      ok: false,
      reason: "empty_excerpt",
      totalChars: 1,
      maxChars: 10000
    });
    expect(revision("", { title: "Rule", body: empty })).toMatchObject({
      ok: false,
      reason: "empty_entry"
    });
    expect(revision("", { title: empty, body: "Rule" })).toMatchObject({
      ok: false,
      reason: "empty_entry"
    });
  });
  it.each(["anchor", "revision"])(
    "accepts exactly 10000 code points and rejects overflow (%s)",
    (kind) => {
      const apply = (text: string) =>
        kind === "anchor"
          ? anchor(text, "x")
          : revision(text, { title: "Rule", body: "x" });
      const overhead = Array.from(content(apply(""))).length + 2;
      const prefix = "😀".repeat(10000 - overhead);
      expect(apply(prefix)).toMatchObject({ ok: true, totalChars: 10000 });
      expect(apply(prefix + "x")).toEqual({
        ok: false,
        reason: "exceeds_limit",
        totalChars: 10001,
        maxChars: 10000
      });
    }
  );
});

describe("first-chapter style anchors", () => {
  const clean = Array.from(
    { length: 32 },
    (_, i) => `编号${i}的杯子放在架子左边，他搬开木箱走进屋。`
  ).join("\n\n");
  it("extracts 500–800 non-whitespace characters at paragraph boundaries", () => {
    const excerpt = extractBookChapterStyleAnchorExcerpt(clean)!;
    expect(excerpt.replace(/\s/gu, "").length).toBeGreaterThanOrEqual(500);
    expect(excerpt.replace(/\s/gu, "").length).toBeLessThanOrEqual(800);
    expect(clean.startsWith(excerpt)).toBe(true);
    expect(excerpt.endsWith("。")).toBe(true);
  });
  it("skips system boxes and flagged paragraphs", () => {
    const excerpt = extractBookChapterStyleAnchorExcerpt(
      "【任务完成】\n\n他眼神微眯。\n\n" + clean
    )!;
    expect(excerpt).not.toContain("任务完成");
    expect(excerpt).not.toContain("微眯");
  });
  it("preserves explicit and unmarked author anchors", () => {
    expect(styleAnchorSourceFromAgentsMd("## Style Anchor\n作者原句")).toBe(
      "author_prose"
    );
    const author = upsertStyleAnchorInAgentsMd(
      "",
      "《书》的初始文风锚点：作者手改",
      "author_prose"
    );
    expect(author.ok && styleAnchorSourceFromAgentsMd(author.content)).toBe(
      "author_prose"
    );
    const derived = upsertStyleAnchorInAgentsMd("", clean, "book_chapter_1");
    expect(derived.ok && styleAnchorSourceFromAgentsMd(derived.content)).toBe(
      "book_chapter_1"
    );
  });
});

it("round-trips manual multi-chapter identity safely and rejects malformed metadata", () => {
  const chapters = [
    {
      id: "c1",
      kind: "chapter" as const,
      documentId: "d1",
      title: "甲 --> </script>\n乙"
    },
    { id: "s2", kind: "section" as const, documentId: "d2", title: "Second" }
  ];
  const result = upsertStyleAnchorInAgentsMd(
    "# Book",
    "真实片段。",
    "book_chapters",
    chapters
  );
  if (!result.ok) throw new Error("failed");
  expect(styleAnchorSourceFromAgentsMd(result.content)).toBe("book_chapters");
  expect(styleAnchorChaptersFromAgentsMd(result.content)).toEqual(chapters);
  expect(result.content).not.toContain("</script>");
  expect(
    upsertStyleAnchorInAgentsMd("# Book", "片段", "book_chapters", []).ok
  ).toBe(false);
  expect(
    upsertStyleAnchorInAgentsMd("# Book", "片段", "book_chapters", [
      chapters[0]!,
      chapters[0]!
    ]).ok
  ).toBe(false);
  expect(
    styleAnchorChaptersFromAgentsMd(
      result.content.replace(/style-chapters:[^ ]+/u, "style-chapters:%zz")
    )
  ).toEqual([]);
});
