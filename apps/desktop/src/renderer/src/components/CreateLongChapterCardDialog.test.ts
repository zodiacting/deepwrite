import { describe, expect, it } from "vitest";
import { expectSourceToContain } from "../../../test-utils/sourceText";
import source from "./CreateLongChapterCardDialog.vue?raw";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import CreateLongChapterCardDialog from "./CreateLongChapterCardDialog.vue";

describe("CreateLongChapterCardDialog", () => {
  it.each([false, true])(
    "renders manuscript section creation with pending=%s",
    async (pending) => {
      const context: { teleports?: Record<string, string> } = {};
      await renderToString(
        createSSRApp(CreateLongChapterCardDialog, {
          open: true,
          volumeTitle: "第一卷",
          arcOptions: [],
          pending
        }),
        context
      );
      const html = context.teleports?.body ?? "";
      expect(html).toContain("正文 · 第一卷");
      expect(html).toContain("新建小节");
      expect(html).toContain("关联剧情点（可选）");
      const fieldset = html.match(/<fieldset[^>]*>/)?.[0] ?? "";
      expect(fieldset.includes("disabled")).toBe(pending);
    }
  );

  it("uses a focused create form instead of the full structure manager", () => {
    expect(source).toContain("newMessage");
    expect(source).toContain("sectionName");
    expect(source).toContain("linkedPlotPointOptional");
    expect(source).toContain("noLinkedPlotPoint");
    expect(source).toContain("enterValue");
    expect(source).toContain("<PopupSelect");
    expect(source).not.toContain("<select");
    expect(source).toContain('<Teleport to="body">');
    expect(source).not.toContain("LongStructureManager");
  });

  it("warns that creating a draft section also creates a chapter card", () => {
    expect(source).toContain(
      "aMatchingChapterCardWillBeCreatedConsiderPreparing"
    );
    expectSourceToContain(
      source,
      "aMatchingChapterCardWillBeCreatedConsiderPreparing"
    );
    expect(source).toContain("creating");
    expect(source).not.toContain("is-danger");
  });

  it("submits the title with an optional plot point", () => {
    expect(source).toContain(
      "submit: [input: { title: string; primaryArcId: string | null }]"
    );
    expect(source).toContain("title: normalizedTitle");
    expect(source).toContain("primaryArcId: primaryArcId.value || null");
    expect(source).toContain('primaryArcId.value = ""');
    expect(source).not.toContain("请选择主剧情点");
  });
});
