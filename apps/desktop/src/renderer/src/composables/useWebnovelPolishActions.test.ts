import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "./useAgentConversation";
import { useWebnovelPolishActions } from "./useWebnovelPolishActions";
import { createEditorTextReference } from "../utils/editorTextReferences";
import type { WritableBook } from "../utils/bookAgentsMd";
import { uiMessage } from "../ui-feedback";
vi.mock("../ui-feedback", () => ({
  uiMessage: { info: vi.fn(), error: vi.fn(), success: vi.fn() }
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const reference = createEditorTextReference({
  id: "ref",
  resourceId: "book",
  document: {
    id: "body",
    title: "Body",
    path: ["Book"],
    content: "Favorite prose"
  },
  start: 0,
  end: 14
})!;
function fixture(workspaceType: WritableBook["workspaceType"] = "short") {
  const book = ref<WritableBook>({ id: "book", title: "Book", workspaceType });
  const draft = ref("Unsent author notes");
  const sessionId = ref<string | null>("session");
  const busy = ref(false),
    pendingReview = ref(false);
  const controller = {
    draft,
    sessionId,
    isBusy: busy,
    hasPendingEditReview: pendingReview,
    canSend: computed(() => Boolean(draft.value))
  } as unknown as AgentConversationController;
  const send = vi.fn(async () => {
    draft.value = "";
  });
  const read = vi.fn(async ({ bookId }: { bookId: string }) => ({
    bookId,
    content: "# Existing",
    truncated: false
  }));
  const write = vi.fn(async () => ({}));
  const api = {
    catalog: { readWritingContext: read, writeWritingContext: write },
    long: { readAgentsMd: read, writeAgentsMd: write }
  } as unknown as MaomaoxiezuoApi;
  vi.stubGlobal("window", { maomaoxiezuo: api });
  const actions = useWebnovelPolishActions({
    book: () => book.value,
    controller: () => controller,
    busy: () => controller.isBusy.value,
    send
  });
  return {
    book,
    busy,
    pendingReview,
    controller,
    draft,
    sessionId,
    send,
    read,
    write,
    ...actions
  };
}
describe("polish action dispatch", () => {
  it("sends bounded local instructions with the editor attachment and restores unsent input", async () => {
    const f = fixture();
    let sent = "";
    f.send.mockImplementation(async () => {
      sent = f.draft.value;
      f.draft.value = "";
    });
    await f.dispatch({ action: "de_ai_voice", reference });
    expect(sent).toContain("replacements");
    expect(f.send).toHaveBeenCalledWith([
      expect.objectContaining({
        content: "Favorite prose",
        mediaType: "text/plain; source=editor-selection"
      })
    ]);
    expect(f.draft.value).toBe("Unsent author notes");
    expect(f.write).not.toHaveBeenCalled();
  });
  it.each(["short", "script", "long"] as const)(
    "saves a style anchor to the current %s context without running an agent",
    async (workspaceType) => {
      const f = fixture(workspaceType);
      await f.dispatch({ action: "set_style_anchor", reference });
      expect(f.read).toHaveBeenCalledWith({ bookId: "book" });
      expect(f.write).toHaveBeenCalledWith({
        bookId: "book",
        content: expect.stringContaining("> Favorite prose")
      });
      expect(f.send).not.toHaveBeenCalled();
      expect(f.draft.value).toBe("Unsent author notes");
    }
  );
  it("reports overflow and clipped excerpts without overwriting an oversized context", async () => {
    const f = fixture();
    f.read.mockResolvedValueOnce({
      bookId: "book",
      content: "x".repeat(10000),
      truncated: false
    });
    await f.dispatch({ action: "set_style_anchor", reference });
    expect(f.write).not.toHaveBeenCalled();
    expect(uiMessage.error).toHaveBeenCalledWith(
      expect.stringContaining("10,000")
    );
    await f.dispatch({
      action: "set_style_anchor",
      reference: { ...reference, text: "x".repeat(1501) }
    });
    expect(uiMessage.success).toHaveBeenCalledWith(
      expect.stringContaining("1,500")
    );
  });
  it("blocks busy/review races and restores the draft on send failure", async () => {
    const f = fixture();
    f.busy.value = true;
    await f.dispatch({ action: "sharpen_dialogue", reference });
    expect(f.send).not.toHaveBeenCalled();
    f.busy.value = false;
    f.pendingReview.value = true;
    await f.dispatch({ action: "sharpen_dialogue", reference });
    expect(f.send).not.toHaveBeenCalled();
    f.pendingReview.value = false;
    f.send.mockRejectedValueOnce(new Error("Send failed"));
    await f.dispatch({ action: "expand_scene_detail", reference });
    expect(f.draft.value).toBe("Unsent author notes");
    expect(f.pending.value).toBe(false);
    expect(uiMessage.error).toHaveBeenCalled();
  });
  it("does not overwrite text typed while sending or restore notes into another session", async () => {
    const f = fixture();
    f.send.mockImplementationOnce(async () => {
      f.draft.value = "New input";
    });
    await f.dispatch({ action: "de_ai_voice", reference });
    expect(f.draft.value).toBe("New input");
    f.send.mockImplementationOnce(async () => {
      f.draft.value = "";
      f.sessionId.value = "another";
    });
    await f.dispatch({ action: "de_ai_voice", reference });
    expect(f.draft.value).toBe("");
  });
});
