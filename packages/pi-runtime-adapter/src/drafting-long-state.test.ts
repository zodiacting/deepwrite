import { describe, expect, it, vi } from "vitest";
import {
  createLongWorkspaceNavigationSnapshot,
  longLedgerCommitFileId,
  type LongForeshadowing,
  type LongForeshadowingBeat,
  type LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts";
import {
  committedFixtureIndex,
  twoWrittenChaptersIndex,
  profile
} from "./long-agent-tools.test-support";
import { draftingLongState } from "./drafting-long-state";
import { draftingContextPreparation } from "./drafting-context-prefetch";
import type { AgentRunInput } from "./runtime-types";

function fixture() {
  const index = committedFixtureIndex();
  index.characters[0]!.name = "Alice";
  index.characters[0]!.aliases = ["Ace"];
  const projection = index.ledger.projection;
  const provenance = {
    sourceCommitId: "commit_one",
    sourceChapterCardId: "chapter_one",
    evidence: "Observed"
  };
  projection.facts.push({
    ...provenance,
    factId: "fact_secret",
    domain: "character",
    subjectId: "character_alice",
    field: "identity",
    value: "The guard is a spy"
  });
  projection.knowledge.push(
    {
      ...provenance,
      factId: "fact_secret",
      audienceType: "character",
      audienceId: "character_alice",
      level: "unknown"
    },
    {
      ...provenance,
      factId: "fact_secret",
      audienceType: "reader",
      audienceId: null,
      level: "knows"
    }
  );
  const read = vi.fn(async () => ({ content: "Wounded; hiding the key" }));
  return { index, read };
}
function thread(
  id: string,
  beat: Partial<LongForeshadowingBeat> = {},
  status: LongForeshadowing["status"] = "open"
): LongForeshadowing {
  return {
    id,
    title: id,
    coreQuestion: "Who holds the key?",
    truthEventId: null,
    expectedReaderEffect: "Curiosity",
    status,
    beats: [
      {
        id: `beat_${id}`,
        type: "reinforce",
        order: 1,
        eventId: null,
        placementId: null,
        chapterCardId: null,
        plannedScope: "Later",
        note: "Inspect the seal",
        status: "planned",
        commitId: null,
        ...beat
      }
    ]
  };
}
const cjk =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

describe("long scene state preview", () => {
  it("does not read a later chapter's character states, checkpoint, handoff or new knowledge when revisiting an earlier chapter", async () => {
    const { index } = fixture();
    const second = twoWrittenChaptersIndex();
    const later = second.chapters[1]!;
    later.commitId = "commit_later";
    later.characterContinuity = structuredClone(
      index.chapters[0]!.characterContinuity
    );
    later.characterContinuity[0]!.currentState.id = "future-state";
    index.chapters.unshift(later);
    index.plot.chapterCards.unshift(second.plot.chapterCards[1]!);
    index.ledger.commits.push({
      ...index.ledger.commits[0]!,
      mode: "text_files_batch",
      id: "commit_later",
      sequence: 2,
      chapterCardId: later.chapterCardId,
      checkpointChapterCardId: later.chapterCardId,
      chapterCardIds: [later.chapterCardId]
    });
    const projection = index.ledger.projection;
    projection.latestHandoff = {
      chapterCardId: later.chapterCardId,
      commitId: "commit_later",
      mustCarry: ["后文交接"],
      summary: "后文结局",
      openLoops: [],
      nextChapterConstraints: []
    };
    projection.knowledge[0]!.sourceChapterCardId = later.chapterCardId;
    projection.knowledge[0]!.level = "knows";
    projection.facts.push({
      ...projection.facts[0]!,
      factId: "fact_future",
      sourceChapterCardId: later.chapterCardId,
      value: "后文才揭晓的秘密"
    });
    projection.knowledge.push({
      ...projection.knowledge[1]!,
      factId: "fact_future"
    });
    const current = index.chapters[1]!.characterContinuity[0]!.currentState.id;
    const read = vi.fn(async (file: string) => ({
      content: file === current ? "仍在寻找" : "后文已知"
    }));
    const card = await draftingLongState(
      index,
      "chapter_one",
      { card: "Alice" },
      read
    );
    expect(read).toHaveBeenCalledExactlyOnceWith(current, 0, 280);
    expect(card).toContain("仍在寻找");
    expect(card).toContain("本章结尾");
    expect(card).toContain("读者 [knows]");
    expect(card).not.toMatch(/后文|Alice \[knows\]/u);
    projection.latestHandoff = null;
    read.mockClear();
    await draftingLongState(index, "chapter_one", { card: "Alice" }, read);
    expect(read).toHaveBeenCalledExactlyOnceWith(current, 0, 280);
  });
  it("matches aliases, reads committed states and shows concrete character/reader knowledge", async () => {
    const { index, read } = fixture();
    const text = await draftingLongState(
      index,
      "chapter_one",
      { card: "Ace enters" },
      read,
      "en-US"
    );
    expect(read).toHaveBeenCalledWith(
      index.chapters[0]!.characterContinuity[0]!.currentState.id,
      0,
      280
    );
    expect(text).toContain("Wounded; hiding the key");
    expect(text).toContain("Alice [unknown]: identity: The guard is a spy");
    expect(text).toContain("Reader [knows]: identity: The guard is a spy");
    expect(text).not.toMatch(cjk);
  });
  it.each(["suspects", "believes", "knows", "misled"] as const)(
    "keeps explicit knowledge level %s",
    async (level) => {
      const { index, read } = fixture();
      index.ledger.projection.knowledge[0]!.level = level;
      expect(
        await draftingLongState(index, "chapter_one", { card: "Alice" }, read)
      ).toContain(`[${level}]`);
    }
  );
  it("selects latest committed state by chapter order, sequence and id, excluding drafts", async () => {
    const { index, read } = fixture();
    const later = twoWrittenChaptersIndex().chapters[1]!;
    later.commitId = "commit_later";
    later.characterContinuity = structuredClone(
      index.chapters[0]!.characterContinuity
    );
    later.characterContinuity[0]!.currentState.id = "latest-state";
    index.chapters.push(later);
    index.plot.chapterCards.push(
      twoWrittenChaptersIndex().plot.chapterCards[1]!
    );
    const old = index.ledger.commits[0]!;
    index.ledger.commits.unshift({
      ...old,
      id: "commit_later",
      chapterCardId: "chapter_two",
      sequence: 1
    });
    index.ledger.commits.push({
      ...old,
      id: "commit_z",
      chapterCardId: "chapter_two",
      sequence: 1
    });
    later.commitId = "commit_z";
    index.ledger.commits.push({
      ...old,
      id: "commit_draft",
      chapterCardId: "chapter_two",
      sequence: 999
    });
    await draftingLongState(index, "chapter_two", { card: "Alice" }, read);
    expect(read).toHaveBeenCalledExactlyOnceWith("latest-state", 0, 280);
    read.mockClear();
    index.ledger.commits.find(({ id }) => id === "commit_draft")!.sequence = 1;
    later.commitId = "commit_later";
    await draftingLongState(index, "chapter_two", { card: "Alice" }, read);
    expect(read).toHaveBeenCalledExactlyOnceWith("latest-state", 0, 280);
  });
  it("supplements fewer than two card matches with tails and prioritizes protagonist/group/order, at most three parallel reads", async () => {
    const { index, read } = fixture();
    const original = index.characters[0]!;
    for (const [name, group, order] of [
      ["Bob", "major_supporting", 2],
      ["Cara", "major_supporting", 1],
      ["Dave", "passerby", 1]
    ] as const) {
      index.characters.push({
        ...original,
        id: `character_${name}`,
        name,
        aliases: [],
        group,
        order
      });
      index.chapters[0]!.characterContinuity.push({
        ...index.chapters[0]!.characterContinuity[0]!,
        characterId: `character_${name}`
      });
    }
    const text = await draftingLongState(
      index,
      "chapter_one",
      { card: "Ace", prevTail: "Bob and Dave", activeTail: "Cara" },
      read
    );
    expect(read).toHaveBeenCalledTimes(3);
    expect(text.indexOf("Alice")).toBeLessThan(text.indexOf("Cara"));
    expect(text.indexOf("Cara")).toBeLessThan(text.indexOf("Bob"));
    expect(text).not.toContain("Dave");
    read.mockClear();
    await draftingLongState(
      index,
      "chapter_one",
      { card: "Bob Cara", activeTail: "Alice Dave" },
      read
    );
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("prioritizes chapter/placement, arc, volume and open threads while skipping closed and committed beats", async () => {
    const { index, read } = fixture();
    index.plot.narrativePlacements.push({
      id: "placement_due",
      chapterCardId: "chapter_one"
    } as never);
    index.plot.foreshadowing = [
      thread("other"),
      thread("volume", { volumeId: "volume_one" }),
      thread("arc", { arcId: "arc_one" }),
      thread("placement", { placementId: "placement_due" }),
      thread("direct", { chapterCardId: "chapter_one" }),
      thread("resolved", { chapterCardId: "chapter_one" }, "resolved"),
      thread("abandoned", {}, "abandoned"),
      thread(
        "committed",
        { chapterCardId: "chapter_one", status: "committed" },
        "planned"
      )
    ];
    const text = await draftingLongState(
      index,
      "chapter_one",
      {},
      read,
      "en-US"
    );
    expect(text.indexOf("direct:")).toBeLessThan(text.indexOf("placement:"));
    expect(text.indexOf("placement:")).toBeLessThan(text.indexOf("arc:"));
    expect(text.indexOf("arc:")).toBeLessThan(text.indexOf("volume:"));
    for (const skipped of ["other:", "resolved:", "abandoned:", "committed:"])
      expect(text).not.toContain(skipped);
    expect(text).toContain("reinforce: Inspect the seal");
    expect(read).not.toHaveBeenCalled();
    index.plot.foreshadowing = [
      thread("open"),
      thread("progress", {}, "progressing"),
      thread("planned", {}, "planned")
    ];
    expect(await draftingLongState(index, "chapter_one", {}, read)).toContain(
      "progress:"
    );
    expect(
      await draftingLongState(index, "chapter_one", {}, read)
    ).not.toContain("planned:");
  });
  it("carries handoff constraints and supports summary-only handoffs within 300 characters", async () => {
    const { index, read } = fixture();
    index.ledger.projection.latestHandoff = {
      chapterCardId: "chapter_one",
      commitId: "commit_one",
      summary: "Recap",
      mustCarry: ["Keep wound"],
      nextChapterConstraints: ["No reveal"],
      openLoops: []
    };
    const text = await draftingLongState(
      index,
      "chapter_one",
      {},
      read,
      "en-US"
    );
    expect(text).toContain("Carry: Keep wound");
    expect(text).toContain("Next: No reveal");
    expect(text).not.toMatch(cjk);
    index.ledger.projection.latestHandoff.mustCarry = [];
    index.ledger.projection.latestHandoff.nextChapterConstraints = [];
    index.ledger.projection.latestHandoff.summary = "x".repeat(1000);
    const summary = await draftingLongState(index, "chapter_one", {}, read);
    expect(summary).toContain("摘要：".replace("：", ": ") + "x");
    expect(summary.split("最新交接\n")[1]!.length).toBeLessThanOrEqual(300);
  });
  it("reads v5 batch checkpoint handoff and character-state files when the projection lags", async () => {
    const { index } = fixture();
    const chapter = index.chapters[0]!;
    const oldCommit = structuredClone(index.ledger.commits[0]!);
    oldCommit.id = "commit_old";
    oldCommit.recordFile.id = longLedgerCommitFileId("commit_old");
    oldCommit.sequence = 1;
    index.ledger.commits = [
      oldCommit,
      {
        ...oldCommit,
        id: "commit_v5",
        mode: "text_files_batch",
        sequence: 2,
        chapterCardIds: [chapter.chapterCardId],
        checkpointChapterCardId: chapter.chapterCardId,
        recordFile: {
          ...oldCommit.recordFile,
          id: longLedgerCommitFileId("commit_v5")
        }
      }
    ];
    chapter.commitId = "commit_v5";
    index.ledger.projection.throughCommitId = "commit_old";
    index.ledger.projection.latestHandoff = {
      chapterCardId: chapter.chapterCardId,
      commitId: "commit_old",
      summary: "stale projection",
      mustCarry: [],
      nextChapterConstraints: [],
      openLoops: []
    };
    const read = vi.fn(async (fileId: string) => ({
      content:
        fileId === chapter.handoff.id
          ? "v5 handoff: the witness remains unseen"
          : fileId === chapter.characterState.id
            ? "v5 character state: the key is still hidden"
            : "character continuity"
    }));

    const text = await draftingLongState(
      index,
      chapter.chapterCardId,
      { card: "Alice" },
      read
    );

    expect(read).toHaveBeenCalledWith(chapter.handoff.id, 0, 420);
    expect(read).toHaveBeenCalledWith(chapter.characterState.id, 0, 420);
    expect(text).toContain("v5 handoff: the witness remains unseen");
    expect(text).toContain("v5 character state: the key is still hidden");
    expect(text).not.toContain("stale projection");
    expect(text.length).toBeLessThanOrEqual(1500);
  });
  it("preserves all state categories with large Unicode content within 1500 characters", async () => {
    const { index, read } = fixture();
    read.mockResolvedValue({ content: "😀".repeat(280) });
    index.plot.foreshadowing = Array.from({ length: 8 }, (_, i) => ({
      ...thread(`t${i}`),
      title: "😀".repeat(200),
      coreQuestion: "Q".repeat(200),
      beats: [{ ...thread("x").beats[0]!, note: "n".repeat(200) }]
    }));
    index.ledger.projection.latestHandoff = {
      chapterCardId: "chapter_one",
      commitId: "commit_one",
      summary: "s".repeat(1000),
      mustCarry: ["Keep"],
      nextChapterConstraints: ["Wait"],
      openLoops: []
    };
    const text = await draftingLongState(
      index,
      "chapter_one",
      { card: "Alice" },
      read
    );
    expect(text.length).toBeLessThanOrEqual(1500);
    expect(Array.from(text).length).toBeLessThanOrEqual(1500);
    for (const category of [
      "出场人物",
      "知情边界",
      "待推进伏笔",
      "最新交接",
      "Keep",
      "Wait"
    ])
      expect(text).toContain(category);
    expect(text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u);
  });
  it("fails open for missing/minimal indexes and failed state reads", async () => {
    const { index, read } = fixture();
    for (const minimal of [
      undefined,
      {},
      { characters: [] },
      { characters: [], plot: {} }
    ]) {
      expect(
        await draftingLongState(
          minimal as LongWorkspaceIndexSnapshot | undefined,
          "chapter_one",
          {},
          read
        )
      ).toBe("");
    }
    read.mockRejectedValue(new Error("Unavailable"));
    expect(
      await draftingLongState(
        index,
        "chapter_one",
        { card: "Alice" },
        read,
        "en-US"
      )
    ).toContain("[unknown]");
    index.ledger.projection.knowledge = [];
    expect(
      await draftingLongState(index, "chapter_one", { card: "Alice" }, read)
    ).toBe("");
  });
  it.each(["throws", "minimal"])(
    "keeps base prefetch when workspace index %s",
    async (mode) => {
      const index = twoWrittenChaptersIndex();
      const executor = vi.fn<NonNullable<AgentRunInput["longCommandExecutor"]>>(
        async (command) => {
          if (command.type === "long.getWorkspaceIndex") {
            if (mode === "throws") throw new Error("Unavailable");
            return {
              status: "accepted",
              requestId: command.id,
              payload: { bookId: index.bookId, workspaceIndex: {} }
            } as never;
          }
          if (command.type !== "long.readDocument")
            throw new Error("Unexpected mutation");
          const { fileId, offset = 0, maxCharacters = 50000 } = command.payload;
          const file = index.chapters
            .flatMap(({ body, card }) => [body, card])
            .find(({ id }) => id === fileId)!;
          return {
            status: "accepted",
            requestId: command.id,
            payload: {
              bookId: index.bookId,
              file,
              content: "A".slice(0, maxCharacters),
              offset,
              totalCharacters: 1,
              nextOffset: null
            }
          };
        }
      );
      const input: AgentRunInput = {
        runId: "state-test",
        sessionId: "state-test",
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
            activeChapterCardId: "chapter_two",
            navigation: createLongWorkspaceNavigationSnapshot(index)
          }
        }
      };
      const text = await draftingContextPreparation(input)!({
        signal: new AbortController().signal,
        emit: () => {}
      });
      expect(text).toContain("Active chapter card");
      expect(text).not.toContain("Scene State Card");
      expect(text).not.toMatch(cjk);
      expect(text!.length).toBeLessThanOrEqual(6500);
      expect(
        executor.mock.calls.filter(
          ([command]) => command.type === "long.getWorkspaceIndex"
        )
      ).toHaveLength(1);
    }
  );
});
