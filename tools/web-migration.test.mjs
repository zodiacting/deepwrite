import { methods } from "../apps/desktop/scripts/web/methods.mjs";
import { readFile } from "node:fs/promises";
import { contextBridge } from "electron";
import { expect, it, vi } from "vitest";
import "../apps/desktop/src/preload/index.ts";

// Capture the same object the desktop publishes, including spreads and nested APIs.
// No IPC handlers, network calls or real workspaces are needed for this inventory.
vi.mock("electron", () => ({
  contextBridge: { exposeInMainWorld: vi.fn() },
  ipcRenderer: {}
}));

function countMethods(value) {
  if (typeof value === "function") return 1;
  if (!value || typeof value !== "object")
    throw new Error("Unexpected API leaf");
  return Object.values(value).reduce(
    (sum, item) => sum + countMethods(item),
    0
  );
}

it("matches the Web migration inventory to the actual desktop bridge", async () => {
  expect(contextBridge.exposeInMainWorld).toHaveBeenCalledExactlyOnceWith(
    "maomaoxiezuo",
    expect.any(Object)
  );
  const api = contextBridge.exposeInMainWorld.mock.calls[0][1];
  const flatten = (value, prefix = "") =>
    Object.entries(value).flatMap(([k, v]) =>
      typeof v === "function" ? [prefix + k] : flatten(v, prefix + k + ".")
    );
  const desktop = flatten(api);
  const additional = methods.filter((key) => !desktop.includes(key));
  expect(additional.sort()).toEqual(
    [
      "assets.read",
      "bookIdentity.uploadCover",
      "conversationPersistence.history.recoverReply",
      "longBookAnalysis.background",
      "longBookDecomposition.background",
      "longBookTransformation.background",
      "migration.importProject",
      "migration.exportWorkspace",
      "migration.detachedProjects",
      "migration.restoreProject"
    ].sort()
  );
  expect(new Set(methods).size).toBe(methods.length);
  const counts = Object.fromEntries(
    Object.entries(api).map(([name, methods]) => [name, countMethods(methods)])
  );
  const checklist = await readFile(
    new URL("../docs/migration/web-migration-checklist.md", import.meta.url),
    "utf8"
  );
  const table = checklist.split("### 2.3 ")[1].split("\n## ")[0];
  const rows = [...table.matchAll(/^\| \d+ \| `(\w+)` \| (\d+) \| (\d+) \|/gm)];
  expect(
    Object.fromEntries(rows.map(([, name, n]) => [name, Number(n)]))
  ).toEqual(counts);
  expect(rows).toHaveLength(Object.keys(counts).length);
  let planned = 0;
  for (const [, name, , retained] of rows) {
    expect(Number(retained), name).toBeLessThanOrEqual(counts[name]);
    planned += Number(retained);
  }
  const total = countMethods(api);
  expect(table).toContain(
    `| **合计** | **${rows.length} 个命名空间** | **${total}** | **${planned}** |`
  );
  expect(checklist).toContain(`| Preload 暴露叶节点方法总数 | \`${total}\` 个`);
});

it("会话在浏览器本地下载，重试不会重复写入，取消不生成文件", async () => {
  const { conversationDownload } =
    await import("../apps/desktop/scripts/web/local-downloads.mjs");
  const download = vi.fn();
  const api = conversationDownload(download);
  const start = { nonce: crypto.randomUUID(), suggestedName: "毛毛写作.json" };
  const { token } = await api.begin(start);
  expect((await api.begin(start)).token).toBe(token);
  const text = '{"段落":"小猫🐈"}';
  const part = { token, seq: 0, text };
  await api.append(part);
  await api.append(part);
  await expect(api.append({ ...part, text: "不同" })).rejects.toThrow();
  await expect(api.finish({ token, seq: 2 })).rejects.toThrow();
  const done = await api.finish({ token, seq: 1 });
  expect(done.bytes).toBe(Buffer.byteLength(text));
  expect(done.fileName).toBe("毛毛写作.json");
  await api.finish({ token, seq: 1 });
  expect(download).toHaveBeenCalledTimes(1);
  expect(await download.mock.calls[0][1].text()).toBe(text);
  const canceled = await api.begin(start);
  await api.cancel(canceled);
  await expect(
    api.append({ ...part, token: canceled.token })
  ).rejects.toThrow();
});
