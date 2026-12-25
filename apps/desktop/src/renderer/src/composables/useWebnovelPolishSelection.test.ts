import { afterEach, describe, expect, it, vi } from "vitest";
import { useWebnovelPolishSelection } from "./useWebnovelPolishSelection";
import { registerRichMarkdownEditor } from "../utils/richMarkdownBridge";
import { uiMessage } from "../ui-feedback";
vi.mock("../ui-feedback", () => ({ uiMessage: { info: vi.fn() } }));
class Preview {
  closest() {
    return this;
  }
  querySelector() {
    return null;
  }
  contains() {
    return true;
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function fixture(content = "Before\r\nSelected\r\nAfter") {
  const source = {
    resourceId: "book",
    document: { id: "body", title: "Body", path: ["Book", "Body"], content }
  };
  let textarea = {
    selectionStart: 7,
    selectionEnd: 15
  } as HTMLTextAreaElement | null;
  let preview: HTMLElement | null = null;
  let disabled = false;
  const dispatch = vi.fn();
  const selection = useWebnovelPolishSelection({
    source: () => source,
    textarea: () => textarea,
    preview: () => preview,
    disabled: () => disabled,
    dispatch
  });
  return {
    ...selection,
    source,
    dispatch,
    setPreview: (next: HTMLElement) => {
      preview = next;
      textarea = null;
    },
    disable: () => {
      disabled = true;
    }
  };
}
describe("polish selection capture", () => {
  it("captures textarea offsets before toolbar focus and preserves CRLF source addressing", () => {
    const f = fixture();
    f.capture();
    f.select("de_ai_voice");
    expect(f.dispatch).toHaveBeenCalledWith({
      action: "de_ai_voice",
      isCurrent: expect.any(Function),
      reference: expect.objectContaining({
        documentId: "body",
        text: "Selected",
        start: 8,
        end: 16,
        startLine: 2
      })
    });
    const { isCurrent } = f.dispatch.mock.calls[0]![0];
    expect(isCurrent()).toBe(true);
    f.source.document.content += "changed during preflight";
    expect(isCurrent()).toBe(false);
  });
  it("uses the rich preview's exact source range for repeated formatted text", () => {
    const f = fixture("**Selected**\n\n**Selected**");
    const preview = new Preview() as unknown as HTMLElement;
    const start = f.source.document.content.lastIndexOf("Selected");
    const unregister = registerRichMarkdownEditor(preview, {
      selection: () => ({ start, end: start + 8 }),
      hasFocus: () => true,
      select() {},
      focus() {}
    });
    f.setPreview(preview);
    f.capture();
    f.select("sharpen_dialogue");
    unregister();
    expect(f.dispatch.mock.calls[0]![0].reference).toMatchObject({
      text: "Selected",
      start,
      end: start + 8,
      startLine: 3
    });
  });
  it("captures ordinary rendered Markdown selections only from the active preview", () => {
    const f = fixture("Plain selected text");
    const preview = new Preview();
    vi.stubGlobal("getSelection", () => ({
      rangeCount: 1,
      isCollapsed: false,
      toString: () => "selected",
      getRangeAt: () => ({ commonAncestorContainer: {} })
    }));
    f.setPreview(preview as unknown as HTMLElement);
    f.capture();
    f.select("expand_scene_detail");
    expect(f.dispatch.mock.calls[0]![0].reference.text).toBe("selected");
    preview.contains = () => false;
    f.capture();
    f.select("de_ai_voice");
    expect(f.dispatch).toHaveBeenCalledOnce();
    expect(uiMessage.info).toHaveBeenCalled();
  });
  it("takes the last 400 code points for the ending and requires selection for all other actions", () => {
    const f = fixture("Untouched " + "😀".repeat(399) + "!\n");
    f.setPreview(new Preview() as unknown as HTMLElement);
    f.capture();
    f.select("rewrite_ending_hook");
    const reference = f.dispatch.mock.calls[0]![0].reference;
    expect(Array.from(reference.text)).toHaveLength(400);
    expect(
      f.source.document.content.slice(reference.start, reference.end)
    ).toBe(reference.text);
    f.capture();
    f.select("set_style_anchor");
    expect(uiMessage.info).toHaveBeenLastCalledWith(
      expect.stringContaining("标杆正文")
    );
    f.capture();
    f.select("de_ai_voice");
    expect(f.dispatch).toHaveBeenCalledOnce();
  });
  it("rejects stale content, switched documents and a busy race without dispatching", () => {
    const f = fixture();
    f.capture();
    f.source.document.content += "Changed";
    f.select("set_style_anchor");
    expect(f.dispatch).not.toHaveBeenCalled();
    f.capture();
    f.source.document.id = "other";
    f.select("de_ai_voice");
    expect(f.dispatch).not.toHaveBeenCalled();
    f.capture();
    f.disable();
    f.select("rewrite_ending_hook");
    expect(f.dispatch).not.toHaveBeenCalled();
  });
});
