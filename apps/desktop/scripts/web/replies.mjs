import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

// A short-lived receipt bridges the interval between model completion and the
// browser's history commit. It never contains prompts, tool calls or credentials.
export function replyReceipts(directory, activeRuns) {
  let db;
  function open() {
    if (!db) {
      db = new DatabaseSync(join(directory, "pending-replies.sqlite"));
      db.exec(`PRAGMA secure_delete=ON;
     CREATE TABLE IF NOT EXISTS replies(run TEXT PRIMARY KEY,session TEXT NOT NULL,message TEXT NOT NULL,expires INTEGER NOT NULL,result TEXT NOT NULL)`);
    }
    db.prepare("DELETE FROM replies WHERE expires<=?").run(Date.now());
    return db;
  }
  return {
    completed({ id, timestamp, payload }) {
      const { sessionId, runId, messageId, content, usage } = payload;
      if (!sessionId || !runId || !messageId || !content) return;
      const result = JSON.stringify({ id, timestamp, content, usage });
      if (Buffer.byteLength(result) > 1024 * 1024) return;
      open()
        .prepare("INSERT OR IGNORE INTO replies VALUES (?,?,?,?,?)")
        .run(runId, sessionId, messageId, Date.now() + 7 * 86400000, result);
      db.exec(
        "DELETE FROM replies WHERE rowid NOT IN (SELECT rowid FROM replies ORDER BY rowid DESC LIMIT 64)"
      );
    },
    read({ sessionId, runId, messageId }) {
      if (
        ![sessionId, runId, messageId].every(
          (s) => typeof s === "string" && s.length > 0 && s.length <= 240
        )
      )
        throw new Error("会话标识无效");
      const row = open()
        .prepare(
          "SELECT result FROM replies WHERE session=? AND run=? AND message=?"
        )
        .get(sessionId, runId, messageId);
      if (row) return JSON.parse(row.result);
      return activeRuns.get(runId)?.sessionId === sessionId
        ? { running: true }
        : null;
    },
    committed(method, batch) {
      if (!batch?.sessionId) return;
      if (
        method === "conversationPersistence.history.purge" ||
        batch.operations?.some((op) => op.type === "setDeleted" && op.deleted)
      ) {
        open()
          .prepare("DELETE FROM replies WHERE session=?")
          .run(batch.sessionId);
        return;
      }
      for (const op of batch.operations || []) {
        const done =
          (op.type === "putMessage" && op.value?.status === "completed") ||
          (op.type === "patchMessage" &&
            op.changes.some(
              (c) =>
                c.op === "set" &&
                c.path.length === 1 &&
                c.path[0] === "status" &&
                c.value === "completed"
            ));
        const ids = done
          ? [op.messageId]
          : op.type === "removeMessages"
            ? op.messageIds
            : [];
        if (ids.length) {
          const remove = open().prepare(
            "DELETE FROM replies WHERE session=? AND message=?"
          );
          for (const id of ids) remove.run(batch.sessionId, id);
        }
      }
    },
    close() {
      db?.close();
    }
  };
}
