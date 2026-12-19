import { createHash } from "node:crypto";
import {
  describe,
  documentExecutor,
  expect,
  fixtureIndex,
  fixtureWorldFile,
  it,
  longTools,
  resultText,
  toRuntimeEvents,
  toolByName
} from "./long-agent-tools.test-support";

const sha256 = (text: string) =>
  createHash("sha256").update(text, "utf8").digest("hex");

describe("unified long-form tools: edits carry the text they changed", () => {
  it("sends the hash of the read text so Core can refuse user-edited files", async () => {
    const index = fixtureIndex();
    const worldFile = fixtureWorldFile(index);
    const tools = longTools({
      executor: documentExecutor(index, { [worldFile.id]: "旧规则。" })
    });
    await toolByName(tools, "read").execute("read-world", {
      id: "world_rules"
    });

    const edited = await toolByName(tools, "edit").execute("edit-world", {
      id: "world_rules",
      replacements: [{ original_text: "旧规则", new_text: "新规则" }],
      summary: "修订世界规则"
    });
    expect(edited.details).toMatchObject({
      kind: "long-worldbuilding-file-proposal",
      batch: {
        documentWrites: [
          {
            fileId: worldFile.id,
            mode: "replace",
            content: "新规则。",
            expectedSha256: sha256("旧规则。")
          }
        ]
      }
    });
  });

  it("asks for a fresh read when the file changed after the agent read it", async () => {
    const index = fixtureIndex();
    const worldFile = fixtureWorldFile(index);
    const contents = { [worldFile.id]: "旧规则。" };
    const tools = longTools({ executor: documentExecutor(index, contents) });
    await toolByName(tools, "read").execute("read-world", {
      id: "world_rules"
    });
    contents[worldFile.id] = "旧规则。用户运行中补写的一条。";

    const blocked = resultText(
      await toolByName(tools, "edit").execute("edit-world", {
        id: "world_rules",
        replacements: [{ original_text: "旧规则", new_text: "新规则" }],
        summary: "修订世界规则"
      })
    );
    expect(blocked).toContain("在你读取后已有改动");
    expect(blocked).toContain("请先用 read 完整读取");
  });
});

it.each(["", "母女守店。\n旧债到期。"])(
  "submits only a reviewable, versioned book_line change from planning: %j",
  async (before) => {
    const index = fixtureIndex();
    const target = { id: "book_line" };
    const fileId = index.bookLine.id;
    const contents = { [fileId]: before };
    const tools = longTools({
      index,
      conversationRole: "planning",
      executor: documentExecutor(index, contents)
    });
    await toolByName(tools, "read").execute("read-plan", target);
    const after = "母女守店。\n债主成了合伙人。";
    const result = await toolByName(tools, "edit").execute("propose-plan", {
      ...target,
      ...(before
        ? {
            replacements: [
              { original_text: "旧债到期。", new_text: "债主成了合伙人。" }
            ]
          }
        : { content: after }),
      summary: "更新第三阶段的债务转折"
    });
    const events = toRuntimeEvents(
      {
        type: "tool_execution_end",
        toolCallId: "propose-plan",
        toolName: "edit",
        result,
        isError: false
      },
      { runId: "run", sessionId: "session" },
      { provider: "deepwrite", model: "test", mode: "local-faux" },
      "message"
    );
    expect(
      events.filter((e) => e.type === "long.mutation_proposal")
    ).toMatchObject([
      {
        payload: {
          bookId: index.bookId,
          bookLineBeforeText: before,
          batch: {
            operations: [],
            documentWrites: [
              {
                fileId,
                mode: "replace",
                content: after,
                expectedSha256: sha256(before)
              }
            ]
          }
        }
      }
    ]);
    expect(contents[fileId]).toBe(before);
  }
);
