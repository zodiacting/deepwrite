import { describe, expect, it } from "vitest";
import {
  AGENTS_MD_MAX_CHARACTERS,
  STYLE_ANCHOR_MAX_CHARACTERS,
  REVISION_RULE_MAX_CHARACTERS,
  upsertStyleAnchorInAgentsMd as anchor,
  upsertTrackPresetInAgentsMd as track,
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
    | ReturnType<typeof track>
    | ReturnType<typeof revision>
) {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.reason);
  return result.content;
}

describe("book writing context anchor helpers", () => {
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
