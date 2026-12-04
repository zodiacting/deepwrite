import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TeamResultReadResultSchema,
  type ConversationHistoryJson
} from "@maomaoxiezuo/contracts";
import { ConversationDatabase } from "./database";
import { JsonNodes } from "./json-nodes";

const resources: { root: string; database: ConversationDatabase }[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const { root, database } of resources.splice(0)) {
    database.close();
    await rm(root, { recursive: true, force: true });
  }
});
const identity = {
  key: "conversation-history:team-test",
  sessionId: "session-team"
};
async function open(run: ConversationHistoryJson) {
  const root = await mkdtemp(join(tmpdir(), "maomao-team-results-"));
  const path = join(root, "history.sqlite");
  const database = new ConversationDatabase(path);
  const resource = { root, database };
  resources.push(resource);
  database.commit({
    ...identity,
    batchId: "save",
    expectedRevision: 0,
    generation: 0,
    sequence: 1,
    operations: [
      {
        type: "putMessage",
        messageId: "message",
        position: 0,
        value: {
          id: "message",
          role: "assistant",
          status: "completed",
          subagentRuns: [run]
        }
      }
    ]
  });
  database.close();
  resource.database = new ConversationDatabase(path);
  return resource.database;
}
const query = {
  sessionId: identity.sessionId,
  resultId: "child",
  offset: 0,
  limit: 7999
};

describe("persisted team result queries", () => {
  it("preserves interleaved historical parts without reporting false section boundaries", async () => {
    const database = await open({
      subagentRunId: "child",
      resultSections: { "ep1/part1": "one", ep2: "bee", ep1: "two" },
      result: {
        characterCount: 13,
        complete: true,
        completedSections: ["ep1/part1", "ep2", "ep1"],
        missingSections: []
      }
    });
    const page = database.teamResult(query);
    expect(page?.content).toBe("one\n\nbee\n\ntwo");
    expect(page?.sectionLengths).toBeUndefined();
  });

  it("pages the exact long result after reopen without hydrating unrelated conversation text", async () => {
    const output = "😀人物：沈宁\n△门开了。\n沈宁：请交给我。\n".repeat(6_000);
    const database = await open({
      subagentRunId: "child",
      name: "写手",
      output,
      result: {
        characterCount: output.length,
        complete: true,
        completedSections: ["ep1"],
        missingSections: []
      }
    });
    const read = vi.spyOn(JsonNodes.prototype, "read");
    let received = "",
      offset = 0;
    for (;;) {
      const page = TeamResultReadResultSchema.parse(
        database.teamResult({
          ...query,
          offset,
          limit: offset === 0 ? 1 : query.limit
        })
      );
      expect(page?.complete).toBe(true);
      expect(page!.content).not.toMatch(/[\uD800-\uDBFF]$/u);
      received += page!.content;
      if (page!.nextOffset === null) break;
      expect(page!.nextOffset).toBeGreaterThan(offset);
      offset = page!.nextOffset;
    }
    expect(received).toBe(output);
    expect(read.mock.results.some((r) => r.value === output)).toBe(false);
    expect(
      database.teamResult({ ...query, sessionId: "other-session" })
    ).toBeNull();
  });

  it("recovers submitted checkpoints in declared order and excludes deleted sessions", async () => {
    const database = await open({
      subagentRunId: "child",
      name: "写手",
      output: "临时进度文字",
      resultSections: { ep2: "第二集", ep1: "第一集" },
      result: {
        characterCount: 8,
        complete: false,
        completedSections: ["ep1", "ep2"],
        missingSections: ["ep3"]
      }
    });
    expect(database.teamResult(query)).toMatchObject({
      content: "第一集\n\n第二集",
      complete: false,
      sectionLengths: [3, 3],
      missingSections: ["ep3"]
    });
    expect(
      database.teamResult({ ...query, resultId: "list" })?.content
    ).toContain("child｜写手");
    database.commit({
      ...identity,
      batchId: "delete",
      expectedRevision: 1,
      generation: 0,
      sequence: 2,
      operations: [{ type: "setDeleted", deleted: true }]
    });
    expect(database.teamResult(query)).toBeNull();
    expect(database.teamResult({ ...query, resultId: "list" })?.content).toBe(
      ""
    );
  });
});
