import { describe, expect, it } from "vitest";
import { session } from "./plotFusion.test-support";
import {
  adoptAssistantDraft,
  replaceDraftTarget,
  saveEditedDraft
} from "./plotFusionDrafts";

describe("plot fusion current draft revisions", () => {
  it("adopts assistant replies and saves manual edits as linked versions", () => {
    const original = session("draft-test");
    const first = adoptAssistantDraft(
      original,
      "开头\n目标段。\n结尾",
      "turn-1"
    );
    expect(first).not.toBeNull();
    const version1 = first!.drafts[0]!;
    expect(version1).toMatchObject({
      version: 1,
      parentDraftId: null,
      sourceTurnId: "turn-1"
    });

    const withFirst = { ...original, ...first! };
    const second = saveEditedDraft(withFirst, "手工调整后的正文");
    expect(second).toMatchObject({ activeDraftId: expect.any(String) });
    expect(second!.drafts).toMatchObject([
      { version: 1 },
      {
        version: 2,
        parentDraftId: version1.draftId,
        content: "手工调整后的正文",
        sourceTurnId: "turn-1"
      }
    ]);
    expect(saveEditedDraft(original, "没有当前稿时不能凭空保存")).toBeNull();
  });

  it("replaces only the confirmed local target and preserves Unicode anchors byte-for-byte", () => {
    const base = {
      ...session("draft-replace"),
      drafts: [],
      activeDraftId: null
    };
    const accepted = adoptAssistantDraft(
      base,
      "前文🏮\n目标段落。\n后文不动",
      "turn-2"
    )!;
    const draft = accepted.drafts[0]!;
    const content = draft.content;
    const start = content.indexOf("目标段落。");
    const target = {
      draftId: draft.draftId,
      start,
      end: start + "目标段落。".length,
      text: "目标段落。",
      before: content.slice(0, start),
      after: content.slice(start + "目标段落。".length)
    };

    const replaced = replaceDraftTarget(draft, target, "新目标！");
    expect(replaced).toBe("前文🏮\n新目标！\n后文不动");
    expect(replaced!.slice(0, start)).toBe(target.before);
    expect(replaced!.slice(start + "新目标！".length)).toBe(target.after);
    expect(
      replaceDraftTarget(draft, { ...target, text: "旧稿已变化" }, "替换")
    ).toBeNull();
  });
});
