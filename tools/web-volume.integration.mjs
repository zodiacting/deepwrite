import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, rename, writeFile, realpath } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { WritingPool } from "../dist/writing-server/pool.mjs";

test("停写后备份并恢复原挂载路径，拒绝在线复制、损坏快照和覆盖原目录", async (t) => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "writing-recovery-"))
  );
  const live = join(root, "live"),
    copy = join(root, "copy");
  let pool = new WritingPool(live);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const snapshot = (...args) =>
    execFileSync(
      process.execPath,
      ["dist/writing-server/volume.mjs", ...args],
      { stdio: "pipe" }
    );
  const book = await pool.run("author", "catalog.createShortBook", [
    { title: "备份样本", genre: "悬疑" }
  ]);
  const key = "conversation-history:backup",
    sessionId = "old";
  await pool.run("author", "conversationPersistence.history.commit", [
    {
      key,
      sessionId,
      sequence: 1,
      generation: 0,
      expectedRevision: 0,
      batchId: "backup-fixture",
      operations: [
        { type: "setMetadata", value: { sessionId, draft: "待完成的结尾" } }
      ]
    }
  ]);
  assert.throws(() => snapshot("backup", live, copy));
  await pool.close();
  snapshot("backup", live, copy);
  snapshot("verify", copy);
  assert.throws(() => snapshot("restore", copy, live));
  await rename(live, join(root, "previous"));
  snapshot("restore", copy, live);
  pool = new WritingPool(live);
  const result = await pool.run("author", "catalog.index");
  assert.equal(result.books[0].id, book.id);
  const restored = await pool.run(
    "author",
    "conversationPersistence.history.session",
    [{ key, sessionId }]
  );
  assert.equal(restored.metadata.draft, "待完成的结尾");
  await writeFile(join(copy, "data", "corruption"), "damaged");
  assert.throws(() => snapshot("verify", copy));
});

test("逐账号在线快照可恢复，复制时同账号等待，忙碌超时禁止交付残缺备份", async (t) => {
  const { snapshot } = await import("../dist/writing-server/snapshot.mjs");
  const { userKey } = await import("../dist/writing-server/pool.mjs");
  const { mkdir } = await import("node:fs/promises");
  const root = await realpath(await mkdtemp(join(tmpdir(), "mm-snapshot-"))),
    live = join(root, "people"),
    stage = join(root, "copy");
  let pool = new WritingPool(live);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  await mkdir(stage);
  const book = await pool.run("a", "catalog.createShortBook", [
    { title: "夜雪", genre: "悬疑" }
  ]);
  const signal = new AbortController().signal;
  await pool.copyWhenIdle(userKey("a"), async () => {
    const blocked = join(root, "failed");
    await mkdir(blocked);
    await assert.rejects(snapshot(pool, blocked, signal, 0), /busy/);
  });
  const copy = pool.copyWhenIdle.bind(pool);
  let read,
    finished = false;
  pool.copyWhenIdle = (key, fn) =>
    copy(key, async () => {
      read = pool.run("a", "catalog.index").then((value) => {
        finished = true;
        return value;
      });
      await fn();
      assert.equal(finished, false);
    });
  await snapshot(pool, stage, signal);
  assert.equal((await read).books[0].id, book.id);
  await pool.close();
  await rename(live, join(root, "old"));
  execFileSync(
    process.execPath,
    ["dist/writing-server/volume.mjs", "restore", stage, live],
    { stdio: "pipe" }
  );
  pool = new WritingPool(live);
  assert.equal((await pool.run("a", "catalog.index")).books[0].id, book.id);
});
