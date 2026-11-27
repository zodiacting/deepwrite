import { expect, it, vi } from "vitest";
import {
  createLongWorkspaceNavigationSnapshot,
  LongWorkspaceIndexResultSchema
} from "@maomaoxiezuo/contracts";
import {
  committedFixtureIndex,
  profile,
  toolByName,
  resultText
} from "./long-agent-tools.test-support";
import { draftingContextPreparation } from "./drafting-context-prefetch";
import { buildLongWorkspaceTools } from "./long-agent-tools";
import type { AgentRunInput } from "./runtime-types";

it("renders a bounded scene card through the Core bridge without granting full-read edit permission", async () => {
  const index = committedFixtureIndex();
  const chapter = index.chapters[0]!;
  index.characters[0]!.name = "Alice";
  index.ledger.projection.throughCommitId = "commit_one";
  index.ledger.projection.latestHandoff = {
    chapterCardId: "chapter_one",
    commitId: "commit_one",
    summary: "Wait for dawn",
    mustCarry: ["Keep the key"],
    nextChapterConstraints: ["Stay hidden"],
    openLoops: []
  };
  const files = [
    chapter.card,
    chapter.body,
    chapter.characterContinuity[0]!.currentState
  ];
  const contents = new Map([
    [chapter.card.id, "Alice " + "C".repeat(2494)],
    [chapter.body.id, "A".repeat(3000)],
    [
      chapter.characterContinuity[0]!.currentState.id,
      "Wounded " + "S".repeat(500)
    ]
  ]);
  const executor = vi.fn<NonNullable<AgentRunInput["longCommandExecutor"]>>(
    async (command) => {
      if (command.type === "long.getWorkspaceIndex")
        return {
          status: "accepted",
          requestId: command.id,
          payload: LongWorkspaceIndexResultSchema.parse({
            bookId: index.bookId,
            workspaceIndex: index
          })
        };
      if (command.type !== "long.readDocument")
        throw new Error("Preview attempted mutation");
      const { fileId, offset = 0, maxCharacters = 50000 } = command.payload;
      const text = Array.from(contents.get(fileId)!);
      const content = text.slice(offset, offset + maxCharacters).join("");
      const end = offset + Array.from(content).length;
      return {
        status: "accepted",
        requestId: command.id,
        payload: {
          bookId: index.bookId,
          file: files.find(({ id }) => id === fileId)!,
          offset,
          content,
          totalCharacters: text.length,
          nextOffset: end < text.length ? end : null
        }
      };
    }
  );
  const input: AgentRunInput = {
    runId: "scene-run",
    sessionId: "scene-session",
    prompt: "Continue",
    promptLocale: "en-US",
    longAgentProfile: profile("long"),
    longCommandExecutor: executor,
    workspaceContext: {
      longWorkspace: {
        bookId: index.bookId,
        title: "Book",
        activeRoot: "draft",
        activeAgentId: "long",
        activeChapterCardId: "chapter_one",
        navigation: createLongWorkspaceNavigationSnapshot(index)
      }
    }
  };
  const tools = buildLongWorkspaceTools({
    workspace: input.workspaceContext!.longWorkspace!,
    profile: profile("long"),
    runId: input.runId,
    sessionId: input.sessionId,
    executor
  });
  const text = await draftingContextPreparation(input)!({
    signal: new AbortController().signal,
    emit: () => {}
  });
  expect(text).toContain("Scene State Card");
  expect(text).toContain("Wounded");
  expect(text).toContain("Keep the key");
  expect(text).toContain("Stay hidden");
  expect(text).not.toMatch(
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
  );
  expect(text!.length).toBeLessThanOrEqual(6500);
  expect(
    executor.mock.calls.filter(
      ([command]) => command.type === "long.getWorkspaceIndex"
    )
  ).toHaveLength(1);
  const write = toolByName(tools, "edit");
  const result = await write.execute("blocked", {
    kind: "chapter",
    id: "chapter_one",
    document: "body",
    content: "Overwrite",
    overwrite_mode: "replace_all"
  });
  expect(resultText(result)).toMatch(/完整读取|read/iu);
  expect(
    executor.mock.calls.every(
      ([command]) =>
        command.type === "long.getWorkspaceIndex" ||
        command.type === "long.readDocument"
    )
  ).toBe(true);
});
