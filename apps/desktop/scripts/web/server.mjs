import { createServer } from "node:http";
import { isAbsolute, dirname } from "node:path";
import { mkdirSync, statSync, lstatSync, unlinkSync } from "node:fs";
import { readFileSync, existsSync } from "node:fs";
import { backupServer } from "./snapshot.mjs";
import { WritingPool } from "./pool.mjs";
const {
  WRITING_SOCKET: socket = "",
  WRITING_DATA_ROOT: root = "",
  WRITING_CLOUD_ORIGIN: origin = ""
} = process.env;
if (
  !isAbsolute(socket) ||
  !isAbsolute(root) ||
  !origin.startsWith("https://") ||
  new URL(origin).origin !== origin
)
  throw new Error(
    "Configure absolute WRITING_SOCKET, WRITING_DATA_ROOT and HTTPS WRITING_CLOUD_ORIGIN"
  );
process.umask(0o077);
mkdirSync(dirname(socket), { recursive: true, mode: 0o700 });
if (statSync(dirname(socket)).mode & 0o077)
  throw new Error("Writing socket requires a private directory");
const limit = Number(process.env.WRITING_MAX_WORKERS || 8);
if (!Number.isInteger(limit) || limit < 1 || limit > 64)
  throw new Error("Invalid worker limit");
const marker = new URL("./writing-build.json", import.meta.url);
const build = existsSync(marker)
  ? JSON.parse(readFileSync(marker, "utf8")).build
  : null;
if (
  (build !== null || process.env.WRITING_REQUIRE_BUILD === "1") &&
  !/^[a-f0-9]{64}$/.test(build || "")
)
  throw new Error("Writing service requires a paired release");
const pool = new WritingPool(root, origin, limit);
// Remove a stale socket only after acquiring the volume lock and checking for a live listener.
const { createConnection } = await import("node:net");
if (lstatSync(socket, { throwIfNoEntry: false })?.isSocket()) {
  await new Promise((resolve, reject) => {
    const probe = createConnection(socket);
    probe.once("connect", () => {
      probe.destroy();
      reject(new Error("Writing socket already in use"));
    });
    probe.once("error", (error) => {
      if (error.code === "ECONNREFUSED") {
        unlinkSync(socket);
        resolve();
      } else reject(error);
    });
  });
}
const server = createServer(async (request, response) => {
  response.setHeader("Content-Type", "application/json");
  response.setHeader("Cache-Control", "no-store");
  if (request.method === "GET" && request.url === "/health") {
    response.end(JSON.stringify({ ok: true, ...(build ? { build } : {}) }));
    return;
  }
  if (request.method !== "POST" || request.url !== "/call") {
    response.writeHead(404).end();
    return;
  }
  if (build && request.headers["x-writing-build"] !== build) {
    response.end(
      JSON.stringify({
        ok: false,
        error: {
          code: "writing.release_changed",
          message: "工作台已更新，请先复制未保存的内容，刷新后再试。"
        }
      })
    );
    return;
  }
  const controller = new AbortController();
  response.on("close", () => controller.abort());
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 34 * 1024 * 1024) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const { owner, method, args, grant } = JSON.parse(
      Buffer.concat(chunks).toString("utf8")
    );
    const value = await pool.run(owner, method, args, grant, controller.signal);
    response.end(JSON.stringify({ ok: true, value }));
  } catch (error) {
    response.end(
      JSON.stringify({
        ok: false,
        error: {
          message:
            typeof error?.code === "string" && !/^[A-Z_]+$/.test(error.code)
              ? error.message
              : "写作服务暂时不可用，请重试。",
          code: error?.code || "writing.unavailable"
        }
      })
    );
  }
});
const backups = process.env.WRITING_BACKUP_SOCKET
  ? await backupServer(pool, process.env.WRITING_BACKUP_SOCKET)
  : null;
server.listen(socket);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    backups?.close();
    server.close(() => void pool.close());
    for (const log of pool.logs.values()) log.wake();
  });
