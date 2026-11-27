import { readFile, mkdtemp, rm } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { conversationHistoryKeyFor } from "@maomaoxiezuo/contracts";
import { parseStoredMessage } from "../../renderer/src/composables/agent-conversation/parse-message";
import { approvalItemsForMessage } from "../../renderer/src/components/conversationToolPresentation";
import { processingItems } from "../../renderer/src/components/conversationProcessingItems";
import { ConversationDatabase } from "./database";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true }))
  );
});

// This SQL was exported from the retired syncApply writer, before removing it.
// Do not regenerate it with the current commit API: it tests an existing database.
it.each(["book-legacy:chat", "long:long-legacy:chat"])(
  "reopens and fully reads previously synced active and archived messages: %s",
  async (logicalKey) => {
    const root = await mkdtemp(join(tmpdir(), "maomao-retired-sync-"));
    roots.push(root);
    const path = join(root, "history.sqlite");
    const legacy = new DatabaseSync(path);
    try {
      // SQLite dumps restore tables in name order, before all FK parents exist.
      legacy.exec("PRAGMA foreign_keys = OFF");
      legacy.exec(
        await readFile(
          new URL("../fixtures/conversation-sync-retired.sql", import.meta.url),
          "utf8"
        )
      );
    } finally {
      legacy.close();
    }
    const database = new ConversationDatabase(path);
    const key = conversationHistoryKeyFor(logicalKey);
    try {
      expect(
        database.list({ key }).sessions.map((row) => row.sessionId)
      ).toEqual(["synced-active"]);
      expect(
        database
          .list({ key, includeDeleted: true })
          .sessions.map((row) => [row.sessionId, row.deleted, row.messageCount])
      ).toEqual([
        ["synced-active", false, 2],
        ["synced-archived", true, 2]
      ]);
      for (const sessionId of ["synced-active", "synced-archived"]) {
        const query = { key, sessionId };
        const first = database.messages({ ...query, limit: 1, maxBytes: 4096 });
        expect(first.messages[0]?.value.content).toBe("请写第一章。");
        const second = database.messages({
          ...query,
          afterPosition: first.nextPosition!,
          limit: 1,
          maxBytes: 4096
        });
        expect(second.messages[0]?.messageId).toBe("assistant-1");
        expect(second.nextPosition).toBeNull();
        let offset = 0;
        let json = "";
        let chunks = 0;
        for (;;) {
          const detail = database.detail({
            ...query,
            messageId: "assistant-1",
            path: [],
            expectedRevision: second.revision,
            offset,
            maxBytes: 1024
          });
          json += detail.chunk;
          chunks++;
          if (detail.nextOffset === null) break;
          expect(detail.nextOffset).toBeGreaterThan(offset);
          offset = detail.nextOffset;
        }
        expect(chunks).toBeGreaterThan(1);
        const stored = JSON.parse(json);
        const message = parseStoredMessage(stored)!;
        expect(message).toEqual(stored);
        expect(message.content).toBe("旧同步正文😀。".repeat(600));
        expect(message.thinking).toBe("旧同步思考。".repeat(300));
        expect(message.remote).toMatchObject({
          recordHash: "a".repeat(64),
          device: "测试设备",
          proposals: [{ summary: "旧同步提案", status: "pending" }],
          subagents: [{ output: "保留完整审校结果" }],
          compactions: [{ summary: "旧同步上下文摘要" }],
          attachments: [{ name: "设定.md", kind: "text", size: 120 }]
        });
        expect(processingItems(message)[0]).toMatchObject({
          type: "subagent",
          runs: [{ output: "保留完整审校结果" }]
        });
        expect(approvalItemsForMessage(message, [])[0]).toMatchObject({
          remoteDevice: "测试设备",
          canDiscard: false,
          proposal: { title: "第一章", status: "pending" }
        });
      }
      expect(database.database.prepare("PRAGMA integrity_check").get()).toEqual(
        {
          integrity_check: "ok"
        }
      );
    } finally {
      database.close();
    }
  }
);
