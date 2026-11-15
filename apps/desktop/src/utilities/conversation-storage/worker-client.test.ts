import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { build } from "vite";
import { ConversationStorageWorker } from "./worker-client";

let directory: string;
const clients: ConversationStorageWorker[] = [];
beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "deepwrite-storage-worker-test-"));
  await mkdir(join(directory, "renderer-state"));
  await build({
    configFile: false,
    logLevel: "silent",
    build: {
      ssr: join(dirname(fileURLToPath(import.meta.url)), "worker-entry.ts"),
      outDir: directory,
      emptyOutDir: false,
      rollupOptions: { output: { entryFileNames: "worker.mjs" } }
    },
    ssr: { noExternal: true }
  });
});
afterEach(async () => {
  await Promise.all(
    clients.splice(0).map((client) => client.close().catch(() => {}))
  );
  vi.unstubAllEnvs();
});
afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});
function client(name: string, legacyStatePath?: string) {
  const worker = new ConversationStorageWorker(
    join(directory, "renderer-state", `${name}.sqlite`),
    join(directory, "worker.mjs"),
    legacyStatePath
  );
  clients.push(worker);
  return worker;
}

describe("Core-owned conversation worker", () => {
  it("preserves the actual SQLite startup cause and writes a safe diagnostic instead of a generic request error", async () => {
    await writeFile(
      join(directory, "renderer-state", "corrupt.sqlite"),
      "INVALID_FIXTURE_SQLITE_BYTES"
    );
    const worker = client("corrupt");
    await expect(
      worker.list({ key: "conversation-history:fixture" })
    ).rejects.toMatchObject({
      code: "database_corrupt",
      phase: "database-open",
      nativeCode: "ERR_SQLITE_ERROR",
      sqliteCode: 26
    });
    const log = await readFile(
      join(directory, "diagnostics", "conversation-storage.log"),
      "utf8"
    );
    expect(log).toContain('"sqliteCode":26');
    expect(log).toContain('"phase":"database-open"');
    expect(log).not.toContain("INVALID_FIXTURE_SQLITE_BYTES");
    expect(log).not.toContain('"message"');
    expect(log).not.toContain('"stack"');
  });

  it("waits for legacy migration, preserves the source, commits incrementally and recovers after restart", async () => {
    vi.stubEnv("MAOMAOXIEZUO_MAIN_INSTANCE_ID", "fixture-worker-main");
    const source = join(directory, "legacy.json");
    await writeFile(
      source,
      JSON.stringify({
        version: 1,
        entries: {
          "conversation-history:fixture": {
            version: 1,
            activeSessionId: "session",
            conversations: [
              {
                sessionId: "session",
                messages: [{ id: "message", role: "user", content: "原始内容" }]
              }
            ]
          }
        }
      })
    );
    const first = client("migrated", source);
    const query = { key: "conversation-history:fixture", sessionId: "session" };
    expect((await first.messages(query)).messages[0]?.value.content).toBe(
      "原始内容"
    );
    const batch = {
      ...query,
      expectedRevision: 0,
      generation: 0,
      sequence: 1,
      batchId: "append",
      operations: [
        {
          type: "patchMessage" as const,
          messageId: "message",
          changes: [{ op: "append" as const, path: ["content"], text: "追加" }]
        }
      ]
    };
    const receipt = await first.commit(batch);
    await first.close();
    const second = client("migrated", source);
    expect(await second.commit(batch)).toEqual(receipt);
    expect((await second.messages(query)).messages[0]?.value.content).toBe(
      "原始内容追加"
    );
    await second.legacySave("conversation-preferences:fixture", {
      modelId: "fixture-model"
    });
    expect(await second.legacyLoad("conversation-preferences:fixture")).toEqual(
      { modelId: "fixture-model" }
    );
    await expect(second.legacySave(query.key, {})).rejects.toThrow(
      "incremental"
    );
    const merged = await second.mergeScopes({
      key: "conversation-history:canonical",
      sources: [query.key]
    });
    expect(merged.mergedSources).toEqual([query.key]);
    expect(
      (
        await second.messages({
          ...query,
          key: "conversation-history:canonical"
        })
      ).messages[0]?.value.content
    ).toBe("原始内容追加");
    expect((await second.list({ key: query.key })).sessions).toEqual([]);
  });

  it("bounds simultaneous requests, retains explicit backpressure and permits later requests", async () => {
    const worker = client("bounded");
    const requests = Array.from({ length: 64 }, () =>
      worker.list({ key: "conversation-history:fixture" })
    );
    const results = await Promise.allSettled(requests);
    expect(
      results.filter((result) => result.status === "fulfilled")
    ).toHaveLength(32);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(32);
    expect(
      rejected.every(
        (result) =>
          result.status === "rejected" && result.reason.code === "queue_full"
      )
    ).toBe(true);
    expect(
      (await worker.list({ key: "conversation-history:fixture" })).sessions
    ).toEqual([]);
  });
});

it("reads a complete team result through the actual Core-owned storage worker after restart", async () => {
  const first = client("team-result");
  const output = "😀完整剧本和对白。\n".repeat(3000);
  await first.commit({
    key: "conversation-history:team-result",
    sessionId: "team-session",
    batchId: "save",
    expectedRevision: 0,
    generation: 0,
    sequence: 1,
    operations: [
      {
        type: "putMessage",
        messageId: "m",
        position: 0,
        value: {
          role: "assistant",
          status: "completed",
          subagentRuns: [
            {
              subagentRunId: "child-result",
              output,
              result: {
                characterCount: output.length,
                complete: true,
                completedSections: ["ep1"],
                missingSections: []
              }
            }
          ]
        }
      }
    ]
  });
  await first.close();
  const reopened = client("team-result");
  let text = "",
    offset = 0;
  for (;;) {
    const page = await reopened.teamResult({
      sessionId: "team-session",
      resultId: "child-result",
      offset,
      limit: 8000
    });
    expect(page?.complete).toBe(true);
    text += page!.content;
    if (page!.nextOffset === null) break;
    offset = page!.nextOffset;
  }
  expect(text).toBe(output);
});
