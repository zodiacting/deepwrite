import { describe, expect, it, vi } from "vitest";
import {
  createLongWorkspaceNavigationSnapshot,
  createShortWorkspaceContentRevision,
  upsertStyleAnchorInAgentsMd,
  type WritingReadCommand
} from "@maomaoxiezuo/contracts";
import { PiAgentRuntimeAdapter } from "./adapter";
import type { AgentRuntimeEvent } from "./runtime-types";
import { draftingContextPreparation } from "./drafting-context-prefetch";
import { buildLongWorkspaceTools } from "./long-agent-tools";
import { buildShortWorkspaceTools } from "./short-agent-tools";
import { createWritingReader } from "./short-agent-tools/core-reader";
import {
  twoWrittenChaptersIndex,
  profile,
  toolByName,
  resultText
} from "./long-agent-tools.test-support";
import {
  shortWorkspace,
  expertSection,
  shortProfile
} from "./short-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";

async function preview(input: AgentRunInput) {
  return (
    (await draftingContextPreparation(input)?.({
      signal: new AbortController().signal,
      emit: () => {}
    })) ?? ""
  );
}
function longHarness() {
  const index = twoWrittenChaptersIndex();
  const files = index.chapters.flatMap((chapter) => [
    chapter.card,
    chapter.body
  ]);
  const bodies = new Map(
    files.map((file) => [
      file.id,
      file.id.includes("card")
        ? "CARD".repeat(800)
        : "start" + "b".repeat(2200) + "END"
    ])
  );
  const executor = vi.fn<NonNullable<AgentRunInput["longCommandExecutor"]>>(
    async (command) => {
      if (command.type === "long.getWorkspaceIndex")
        return {
          status: "accepted",
          requestId: command.id,
          payload: { bookId: index.bookId, workspaceIndex: index }
        };
      if (command.type !== "long.readDocument")
        throw new Error("Unexpected mutation");
      const { fileId, offset = 0, maxCharacters = 50000 } = command.payload;
      const text = Array.from(bodies.get(fileId)!);
      const content = text.slice(offset, offset + maxCharacters).join("");
      const end = offset + Array.from(content).length;
      return {
        status: "accepted",
        requestId: command.id,
        payload: {
          bookId: index.bookId,
          file: files.find((file) => file.id === fileId)!,
          content,
          offset,
          totalCharacters: text.length,
          nextOffset: end < text.length ? end : null
        }
      };
    }
  );
  const input: AgentRunInput = {
    runId: "preview-run",
    sessionId: "preview-session",
    prompt: "Write prose",
    longAgentProfile: profile("long"),
    longCommandExecutor: executor,
    workspaceContext: {
      longWorkspace: {
        bookId: index.bookId,
        title: "Synthetic book",
        activeRoot: "draft",
        activeAgentId: "long",
        activeChapterCardId: "chapter_two",
        navigation: createLongWorkspaceNavigationSnapshot(index)
      }
    }
  };
  return { input, executor, bodies, index };
}
function writingInput(script = false): AgentRunInput {
  const workspace = shortWorkspace("draft");
  workspace.activeSectionId = "second";
  workspace.expertDraft.sections = [
    expertSection("first", "First", "P".repeat(2000) + "PREV_END"),
    expertSection("second", "Second", "A".repeat(2000) + "ACTIVE_END")
  ];
  return {
    runId: "writing-run",
    sessionId: "writing-session",
    prompt: "Write prose",
    workspaceContext: script
      ? { scriptWorkspace: { ...workspace, activeAgentId: "script" } }
      : { shortWorkspace: workspace }
  };
}

describe("read-only drafting context prefetch", () => {
  it("uses unconfirmed notes for the immediate predecessor only, never for another book",async()=>{
    const {input}=longHarness(); const workspaceId=input.workspaceContext!.longWorkspace!.bookId;
    const note={workspaceId,sectionId:"chapter_one",sourceRevision:"a".repeat(64),text:"PENDING_ONLY"};
    input.workspaceContext!.pendingContinuity=[note];
    expect(await preview(input)).toContain("待确认草稿参考");
    input.workspaceContext!.pendingContinuity=[{...note,workspaceId:"another"},{...note,sectionId:"chapter_two"}];
    expect(await preview(input)).not.toContain("PENDING_ONLY");
    const script=writingInput(true);const book=script.workspaceContext!.scriptWorkspace!;
    script.workspaceContext!.pendingContinuity=[{...note,workspaceId:book.id,sectionId:"first"}];
    book.expertDraft.sections[0]!.characterState.content="";
    expect(await preview(script)).toContain("PENDING_ONLY");
    book.expertDraft.sections[0]!.characterState.content="CONFIRMED";
    expect(await preview(script)).not.toContain("PENDING_ONLY");
  });
  it("preloads the active card and both chapter tails with exactly one index read", async () => {
    const { input, executor } = longHarness();
    const text = await preview(input);
    expect(text).toContain("只读预览");
    expect(text).toContain("CARD".repeat(500));
    expect(text).toContain("Previous chapter tail: chapter_one/body");
    expect(text).toContain("Active chapter tail: chapter_two/body");
    expect(text.match(/END/gu)).toHaveLength(2);
    expect(text).not.toContain("start");
    expect(text.length).toBeLessThanOrEqual(6500);
    expect(executor).toHaveBeenCalledTimes(7);
    expect(
      executor.mock.calls.filter(
        ([command]) => command.type === "long.getWorkspaceIndex"
      )
    ).toHaveLength(1);
  });
  it("uses an index fallback when the active chapter is missing from the navigation", async () => {
    const { input, executor } = longHarness();
    input.workspaceContext!.longWorkspace!.navigation.chapterCards = [];
    expect(await preview(input)).toContain("chapter_two/body");
    expect(executor.mock.calls[0]![0].type).toBe("long.getWorkspaceIndex");
  });
  it("falls back to the first unwritten chapter when activeChapterCardId is unset, and honors explicit chapter hints", async () => {
    const { input, bodies, index } = longHarness();
    index.chapters[1]!.body.updatedAt = index.chapters[1]!.body.updatedAt;
    bodies.set(index.chapters[1]!.body.id, "");
    input.workspaceContext!.longWorkspace!.navigation.chapterCards[1]!.bodyStatus =
      "empty";
    delete input.workspaceContext!.longWorkspace!.activeChapterCardId;

    const fallbackText = await preview(input);
    expect(fallbackText).toContain("[Active chapter card: chapter_two]");
    expect(fallbackText).toContain("Previous chapter tail: chapter_one/body");

    const hintedText =
      (await draftingContextPreparation(
        input,
        "按章卡 chapter_one 精修第1章正文"
      )?.({
        signal: new AbortController().signal,
        emit: () => {}
      })) ?? "";
    expect(hintedText).toContain("[Active chapter card: chapter_one]");
  });
  it.each([false, true])(
    "preloads bounded in-memory short/script tails (script=%s)",
    async (script) => {
      const input = writingInput(script);
      const text = await preview(input);
      expect(text).toContain("PREV_END");
      expect(text).toContain("ACTIVE_END");
      expect(text.length).toBeLessThanOrEqual(3500);
      expect(text).not.toContain("P".repeat(1200));
    }
  );
  it.each([false, true])(
    "reads authoritative short/script tails through Core (script=%s)",
    async (script) => {
      const input = writingInput(script);
      const workspace =
        input.workspaceContext!.scriptWorkspace ??
        input.workspaceContext!.shortWorkspace!;
      workspace.readSource = "core";
      const executor = vi.fn(async (command: WritingReadCommand) => {
        if (command.payload.query.mode === "index")
          return {
            status: "accepted" as const,
            requestId: command.id,
            payload: {
              mode: "index",
              title: workspace.title,
              overview: { id: "overview", title: "Overview" },
              characterStructure: workspace.characterStructure,
              plotStages: workspace.plotStages,
              sections: workspace.expertDraft.sections.map((section) => ({
                id: section.id,
                title: section.title,
                wordCountRequirement: section.wordCountRequirement,
                body: { id: section.body.documentId, title: section.title },
                characterState: {
                  id: section.characterState.documentId,
                  title: "State"
                }
              })),
              createdSections: [],
              counts: []
            }
          };
        const query = command.payload.query;
        const section = workspace.expertDraft.sections.find(
          (section) => section.body.documentId === query.documentId
        )!;
        const content = section ? section.body.content + "_CORE" : "CONFIRMED_STATE_CORE";
        return {
          status: "accepted" as const,
          requestId: command.id,
          payload: {
            mode: "file",
            id: query.documentId,
            content: content.slice(
              query.offset ?? 0,
              (query.offset ?? 0) + (query.limit ?? content.length)
            ),
            revision: createShortWorkspaceContentRevision(content),
            length: content.length,
            characters: content.length
          }
        };
      });
      input.writingCommandExecutor = executor;
      const text = await preview(input);
      expect(text).toContain("PREV_END_CORE");
      expect(text).toContain("ACTIVE_END_CORE");
      expect(executor).toHaveBeenCalledTimes(script ? 5 : 4);
      if(script)expect(text).toContain("CONFIRMED_STATE_CORE");
      expect(
        executor.mock.calls.every(
          ([command]) =>
            command.payload.bookType === (script ? "script" : "short")
        )
      ).toBe(true);
      const tools = buildShortWorkspaceTools({
        workspace: workspace as never,
        profile: shortProfile(),
        writingReader: createWritingReader(
          input,
          workspace.id,
          script ? "script" : "short"
        )!
      });
      const edit = await toolByName(tools, "edit").execute("edit", {
        kind: "draft_section",
        id: "second",
        document: "body",
        content: "replacement",
        overwrite_mode: "replace_all"
      });
      expect(resultText(edit)).toContain("请先用 read 完整读取");
    }
  );
  it("uses CJK-free English labels and enforces a hard cap even with large identifiers", async () => {
    const { input } = longHarness();
    input.promptLocale = "en-US";
    const text = await preview(input);
    expect(text).not.toMatch(/[㐀-鿿]/u);
    expect(text).toContain("read-only preview");
    const short = writingInput();
    const workspace = short.workspaceContext!.shortWorkspace!;
    workspace.expertDraft.sections[0]!.id = "i".repeat(5000);
    expect((await preview(short)).length).toBeLessThanOrEqual(3500);
  });
  it("never grants long-form full-read evidence for edits", async () => {
    const { input } = longHarness();
    const tools = buildLongWorkspaceTools({
      workspace: input.workspaceContext!.longWorkspace!,
      profile: profile("long"),
      runId: input.runId,
      sessionId: input.sessionId,
      executor: input.longCommandExecutor!
    });
    await preview(input);
    const edit = await toolByName(tools, "edit").execute("edit", {
      id: "chapter_two",
      document: "body",
      content: "replacement",
      overwrite_mode: "replace_all"
    });
    expect(resultText(edit)).toContain("完整读取");
  });
  it("refreshes the preview before every run without retaining an earlier system snapshot", async () => {
    const runtime = new PiAgentRuntimeAdapter({
      tokensPerSecond: 0,
      evaluationMode: true
    });
    const input = writingInput();
    input.agentProfile = shortProfile();
    const anchor = upsertStyleAnchorInAgentsMd(
      "",
      "Author supplied prose reference for the preview fixture.",
      "author_prose"
    );
    if (!anchor.ok) throw new Error("fixture");
    input.workspaceContext!.shortWorkspace!.agentsMd = anchor.content;
    const section =
      input.workspaceContext!.shortWorkspace!.expertDraft.sections[1]!;
    section.body.content = "OLD_PRIVATE_DRAFT";
    const snapshot = async () => {
      const events: AgentRuntimeEvent[] = [];
      for await (const event of runtime.start(input)) events.push(event);
      expect(events.some((event) => event.type === "agent.completed")).toBe(
        true
      );
      return JSON.stringify(
        events.find((event) => event.type === "agent.evaluation_snapshot")
      );
    };
    expect(await snapshot()).toContain("OLD_PRIVATE_DRAFT");
    section.body.content = "NEW_PRIVATE_DRAFT";
    input.runId = "second-run";
    const refreshed = await snapshot();
    expect(refreshed).toContain("NEW_PRIVATE_DRAFT");
    expect(refreshed).not.toContain("OLD_PRIVATE_DRAFT");
  });
  it("fails open for missing targets/executors and rejected, malformed or throwing reads", async () => {
    expect(
      await preview({ runId: "run", sessionId: "session", prompt: "hello" })
    ).toBe("");
    const { input } = longHarness();
    delete input.longCommandExecutor;
    expect(await preview(input)).toBe("");
    for (const reply of [
      undefined,
      { status: "accepted", payload: {} },
      { status: "rejected" }
    ]) {
      input.longCommandExecutor = vi.fn(async () => reply as never);
      expect(await preview(input)).toBe("");
    }
    input.longCommandExecutor = vi.fn(async () => {
      throw new Error("Core unavailable");
    });
    expect(await preview(input)).toBe("");
    const short = writingInput();
    short.workspaceContext!.shortWorkspace!.readSource = "core";
    expect(await preview(short)).toBe("");
  });
  it("drops mismatched Core replies and a tail whose version changed after probing", async () => {
    const { input, executor } = longHarness();
    input.longCommandExecutor = async (command, signal) => {
      const result = await executor(command, signal);
      if (result.status !== "accepted") return result;
      return {
        ...result,
        payload: { ...(result.payload as object), bookId: "longbook_other" }
      } as never;
    };
    expect(await preview(input)).toBe("");
    input.longCommandExecutor = async (command, signal) => {
      const result = await executor(command, signal);
      if (
        command.type === "long.readDocument" &&
        command.payload.offset > 0 &&
        result.status === "accepted"
      ) {
        const payload = result.payload as { file: object };
        return {
          ...result,
          payload: {
            ...payload,
            file: { ...payload.file, updatedAt: "2026-11-26T00:00:00.000Z" }
          }
        } as never;
      }
      return result;
    };
    const text = await preview(input);
    expect(text).toContain("Active chapter card");
    expect(text).not.toContain("chapter tail");
  });
  it("omits empty chapter bodies and bounds executors that ignore cancellation", async () => {
    const { input, bodies, index } = longHarness();
    for (const chapter of index.chapters) bodies.set(chapter.body.id, "");
    expect(await preview(input)).not.toContain("chapter tail");
    vi.useFakeTimers();
    try {
      input.longCommandExecutor = () => new Promise(() => {});
      const pending = preview(input);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await pending).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });
});

it.each(["## 写作叮嘱", "写作叮嘱：", "**写作叮嘱**：", "Writing reminders:"])(
  "preloads %s at the end of a long card",
  async (heading) => {
    const { input, bodies, index } = longHarness();
    input.conversationRole = "drafting";
    bodies.set(
      index.chapters[1]!.card.id,
      "具体章卡内容".repeat(1800) +
        `\n## 读者体验\n读者知道借据是假的，担心林岚签字。\n${heading}\n- 掌柜说短句。\n- 写清借据在谁手里。\n- 不要替林岚解释心事。`
    );
    const text = await preview(input);
    expect(text).toContain("读者知道借据是假的，担心林岚签字。");
    expect(text).toContain("Previous chapter tail: chapter_one/body");
    expect(text).toContain("掌柜说短句。");
    expect(text).toContain("写清借据在谁手里。");
    expect(text.length).toBeLessThanOrEqual(6500);
  }
);
