import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { createZip } from "../apps/desktop/src/main/zip-writer.ts";
import { WritingPool } from "../dist/writing-server/pool.mjs";

const entry = {
  value: "openai-compatible:test-main::writer",
  label: "Cloud writer",
  providerName: "Test main line",
  writing: {
    contextWindow: 128000,
    maxTokens: 8192,
    inputPrice: 1,
    outputPrice: 2,
    supportsTools: true,
    supportsStreaming: true,
    protocol: "chat-completions",
    systemRole: "system",
    isDefault: true,
    tags: []
  }
};
const item = {
  skillId: "skill-a",
  slug: "skill-a",
  name: "叙事节奏",
  summary: "节奏检查方法",
  tags: [],
  status: "published",
  enabledClients: ["maomaoxiezuo"],
  defaultChannel: "stable",
  latestByChannel: { stable: "1.0.0" }
};
const bytes = createZip([
  {
    name: "SKILL.md",
    data: Buffer.from(
      "---\nname: narrative-pacing\ndescription: 节奏规则\n---\n\n仅限运行时的指令。"
    )
  }
]);
const artifactUrl =
  "/api/desktop/skills/artifacts/skill-a/1.0.0?client=maomaoxiezuo";
const resolveSkill = {
  skillId: "skill-a",
  channel: "stable",
  resolvedVersion: "1.0.0",
  artifactUrl,
  checksum: createHash("sha256").update(bytes).digest("hex"),
  manifest: { entry: "SKILL.md", assets: [], remoteDependencies: [] },
  catalog: item
};

test(
  "真实 Agent 使用云授权，技能仅返回元数据，流式回复可恢复并能停止",
  { timeout: 20000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "writing-cloud-"));
    const grant = {
      token: "invalid-test-token",
      expiresAt: Date.now() + 300000
    };
    const calls = [];
    const waiting = Promise.withResolvers();
    let requests = 0;
    const server = createServer(async (req, res) => {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) body += chunk;
      calls.push({
        url: req.url,
        safe: !body.includes(grant.token),
        authorized: req.headers.authorization === `Bearer ${grant.token}`
      });
      if (req.url === "/api/desktop/writing/llm") {
        requests++;
        if (requests > 1) {
          waiting.resolve();
          return;
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        for (const [delta, finish_reason] of [
          [{ role: "assistant", content: "雨夜" }, null],
          [{ content: "来了。" }, null],
          [{}, "stop"]
        ])
          res.write(
            "data: " +
              JSON.stringify({
                id: "chatcmpl-fake",
                object: "chat.completion.chunk",
                model: "writer",
                created: 1721120000,
                choices: [{ index: 0, delta, finish_reason }]
              }) +
              "\n\n"
          );
        res.end("data: [DONE]\n\n");
        return;
      }
      if (req.url === artifactUrl) {
        res.setHeader("Content-Type", "application/zip");
        res.end(bytes);
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify(
          req.url.includes("models")
            ? { llm: [entry] }
            : req.url.includes("/resolve")
              ? resolveSkill
              : { items: [item], revision: 1 }
        )
      );
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const pool = new WritingPool(
      root,
      `http://127.0.0.1:${server.address().port}`
    );
    t.after(async () => {
      server.closeAllConnections();
      server.close();
      await pool.close();
      await rm(root, { recursive: true, force: true });
    });
    const call = (method, ...args) => pool.run("source", method, args, grant);
    const initial = await call("events");
    let position = initial;
    const models = await call("models.list");
    assert.equal(models.models[0].modelId, entry.value);
    assert.equal(
      (await call("maomaoCloudSkills.listCatalog")).items[0].skillId,
      item.skillId
    );
    const skills = await call("maomaoCloudSkills.loadRuntimeSkills", {
      skillIds: [item.skillId]
    });
    assert.equal(skills.skills[0].id, "cloud:skill-a");
    assert.equal(skills.skills[0].content, undefined);
    const events = [];
    async function finish(id) {
      for (;;) {
        position = await call("events", {
          cursor: position.cursor,
          instance: position.instance
        });
        events.push(...position.events);
        const end = events.find(
          (e) =>
            e.payload.runId === id &&
            ["agent.error", "agent.message_completed"].includes(e.type)
        );
        if (end) return end;
      }
    }
    const accepted = await call("session.prompt", {
      sessionId: "web-test",
      message: "你好，小说！"
    });
    assert.equal((await finish(accepted.runId)).payload.content, "雨夜来了。");
    const query = {
      sessionId: accepted.sessionId,
      runId: accepted.runId,
      messageId: events.find((e) => e.type === "agent.message_completed")
        .payload.messageId
    };
    const recovery = "conversationPersistence.history.recoverReply";
    assert.equal((await call(recovery, query)).content, "雨夜来了。");
    assert.equal(
      await call(recovery, { ...query, sessionId: "wrong-session" }),
      null
    );
    assert.equal(
      await call(recovery, { ...query, messageId: "wrong-message" }),
      null
    );
    assert.equal(await pool.run("other", recovery, [query]), null);
    const replay = await call("events", initial);
    assert.deepEqual(replay.events, events);
    assert.equal(replay.reset, false);
    assert.equal(
      events
        .filter((e) => e.type === "agent.message_delta")
        .map((e) => e.payload.delta)
        .join(""),
      "雨夜来了。"
    );
    const next = await call("session.prompt", {
      sessionId: "web-abort",
      message: "停止测试"
    });
    await waiting.promise;
    await call("session.abort", {
      sessionId: next.sessionId,
      runId: next.runId
    });
    assert.equal((await finish(next.runId)).payload.code, "pi_agent.aborted");
    assert.ok(calls.every((c) => c.authorized && c.safe));
    for (const account of pool.accounts.values()) await pool.retire(account);
    assert.equal((await call(recovery, query)).content, "雨夜来了。");
    await call("conversationPersistence.history.commit", {
      key: "conversation-history:recovery",
      sessionId: query.sessionId,
      expectedRevision: 0,
      generation: 0,
      sequence: 1,
      batchId: "recovered",
      operations: [
        {
          type: "putMessage",
          messageId: query.messageId,
          position: 0,
          value: { status: "completed" }
        }
      ]
    });
    assert.equal(await call(recovery, query), null);
    assert.equal(requests, 2);
    assert.ok(calls.some((c) => c.url === artifactUrl));
    assert.ok(!JSON.stringify([models, skills, events]).includes(grant.token));
    assert.ok(
      !JSON.stringify([models, skills, events]).includes("仅限运行时的指令")
    );
  }
);

test("限制单一写入服务，空闲标签页不占用工作线程，回收后作品仍可读", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "writing-idle-"));
  const pool = new WritingPool(root, undefined, 1);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  assert.throws(() => new WritingPool(root), /writer/);
  await Promise.all(
    Array.from({ length: 50 }, (_, i) => pool.run(`owner-${i}`, "events"))
  );
  assert.equal(pool.accounts.size, 0);
  const book = await pool.run("writer", "catalog.createShortBook", [
    { title: "浮云", genre: "悬疑" }
  ]);
  const empty = await pool.run("other", "catalog.index");
  assert.ok(!JSON.stringify(empty).includes(book.id));
  assert.ok(
    JSON.stringify(await pool.run("writer", "catalog.index")).includes(book.id)
  );
});
