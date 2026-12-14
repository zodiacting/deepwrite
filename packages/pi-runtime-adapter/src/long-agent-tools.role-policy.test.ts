import {
  describe,
  expect,
  it,
  fixtureIndex,
  documentExecutor,
  longTools,
  toolByName,
  resultText
} from "./long-agent-tools.test-support";

const card =
  "## 当前场景\n当铺内\n## 主角当下目标\n拿回借据\n## 主角主动动作\n把账簿递给掌柜\n## 具体阻滞\n掌柜不肯签字\n## 本章可见变化\n借据退回\n## 结尾动作或台词\n还差多少钱？";

describe("explicit long conversation write boundaries", () => {
  it.each(["planning", "review"] as const)(
    "blocks %s body writes and ledger commits",
    async (conversationRole) => {
      const executor = documentExecutor(fixtureIndex());
      const tools = longTools({ executor, conversationRole });
      await expect(
        toolByName(tools, "edit").execute("body", {
          id: "chapter_one",
          document: "body",
          content: "她把借据放回桌上。"
        })
      ).rejects.toThrow(/通道/);
      await expect(
        toolByName(tools, "propose_continuity_commit").execute("commit", {
          summary: "归档",
          foreshadowing_touchpoint_decisions: []
        })
      ).rejects.toThrow(/通道/);
    }
  );
  it.each(["drafting", "review"] as const)(
    "blocks %s structure creation, metadata edits and deletion",
    async (conversationRole) => {
      const tools = longTools({
        executor: documentExecutor(fixtureIndex()),
        conversationRole
      });
      await expect(
        toolByName(tools, "create").execute("create", {
          kind: "volume",
          meta: { title: "第二卷" }
        })
      ).rejects.toThrow(/规划 \/ 大纲/);
      await expect(
        toolByName(tools, "edit").execute("meta", {
          id: "chapter_one",
          document: "body",
          meta: { title: "新标题" }
        })
      ).rejects.toThrow(/规划 \/ 大纲/);
      await expect(
        toolByName(tools, "delete").execute("delete", {
          id: "chapter_one"
        })
      ).rejects.toThrow(/规划 \/ 大纲/);
    }
  );
  it("allows drafting body proposals while refusing chapter cards and core profiles", async () => {
    const tools = longTools({
      executor: documentExecutor(fixtureIndex()),
      conversationRole: "drafting"
    });
    const result = await toolByName(tools, "edit").execute("body", {
      id: "chapter_one",
      document: "body",
      content: "她把借据放回桌上。"
    });
    expect(result.details).toMatchObject({
      kind: "long-chapter-write-proposal"
    });
    for (const target of [
      { id: "chapter_one", document: "card" },
      { id: "character_alice", document: "core_profile" }
    ]) {
      await expect(
        toolByName(tools, "edit").execute("blocked", {
          ...target,
          content: card
        })
      ).rejects.toThrow(/规划 \/ 大纲/);
    }
  });
  it("validates planning create and edit contents without emitting proposals", async () => {
    const tools = longTools({
      executor: documentExecutor(fixtureIndex()),
      conversationRole: "planning"
    });
    const created = await toolByName(tools, "create").execute("create", {
      kind: "chapter_card",
      meta: { title: "第二章", volume_id: "volume_one" },
      content: `${card}\n爽点：拿回借据`
    });
    expect(resultText(created)).toContain("策划黑话");
    expect(created.details).toEqual({ kind: "none" });
    const edited = await toolByName(tools, "edit").execute("edit", {
      id: "volume_one",
      content: "铺垫：她把账簿递给掌柜。"
    });
    expect(resultText(edited)).toContain("策划黑话");
    expect(edited.details).toEqual({ kind: "none" });
  });
  it("requires reader experience before proposing a new card or filling a blank card", async () => {
    const tools = longTools({
      executor: documentExecutor(fixtureIndex()),
      conversationRole: "planning"
    });
    const create = await toolByName(tools, "create").execute("new", {
      kind: "chapter_card",
      meta: { title: "下一章", volume_id: "volume_one" },
      content: card
    });
    const edit = await toolByName(tools, "edit").execute("fill", {
      id: "chapter_one",
      document: "card",
      content: card
    });
    for (const result of [create, edit]) {
      expect(resultText(result)).toContain("读者体验");
      expect(result.details).toEqual({ kind: "none" });
    }
  });
  it("preserves a six-field legacy card when making a local edit", async () => {
    const index = fixtureIndex();
    const tools = longTools({
      executor: documentExecutor(index, { [index.chapters[0]!.card.id]: card }),
      conversationRole: "planning"
    });
    const target = { id: "chapter_one", document: "card" };
    await toolByName(tools, "read").execute("legacy", target);
    const result = await toolByName(tools, "edit").execute("patch", {
      ...target,
      replacements: [{ original_text: "当铺内", new_text: "当铺门外" }],
      summary: "改地点"
    });
    expect(result.details).toMatchObject({ kind: "long-mutation-proposal" });
  });
  it("validates handoffs before reading or proposing a continuity commit", async () => {
    const executor = documentExecutor(fixtureIndex());
    const tools = longTools({ executor, conversationRole: "drafting" });
    const result = await toolByName(tools, "propose_continuity_commit").execute(
      "commit",
      {
        summary: "归档",
        foreshadowing_touchpoint_decisions: [],
        documents: {
          chapter_end_state: "借据已拿回",
          handoff: "下一章制造期待感"
        }
      }
    );
    expect(resultText(result)).toContain("策划黑话");
    expect(executor).not.toHaveBeenCalled();
  });
  it.each(["chapter_one", "volume_one"])(
    "blocks planning deletion of %s and its body files",
    async (id) => {
      const tools = longTools({
        executor: documentExecutor(fixtureIndex()),
        conversationRole: "planning"
      });
      await expect(
        toolByName(tools, "delete").execute("delete", { id })
      ).rejects.toThrow(/正文写作/);
    }
  );
  it("preserves auto legacy access", async () => {
    const tools = longTools({
      executor: documentExecutor(fixtureIndex()),
      conversationRole: "auto"
    });
    expect(
      (
        await toolByName(tools, "create").execute("create", {
          kind: "volume",
          meta: { title: "第二卷" },
          content: "新卷"
        })
      ).details
    ).toMatchObject({ kind: "long-mutation-proposal" });
  });
});
