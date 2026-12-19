// The operations socket is private to the service container, never mounted in the portal.
import { createServer, get } from "node:http";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  rm,
  writeFile
} from "node:fs/promises";
import { dirname, join, relative, isAbsolute } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { inventory, verify } from "./snapshot-check.mjs";

export async function snapshot(pool, stage, signal, timeout = 120000) {
  const data = join(stage, "data");
  await mkdir(data, { mode: 0o700 });
  const pending = new Set();
  for (const entry of await readdir(pool.root, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.startsWith(".writing-lock.sqlite"))
      continue;
    if (!entry.isDirectory() || !/^[a-f0-9]{64}$/.test(entry.name))
      throw new Error("Unexpected account entry");
    pending.add(entry.name);
  }
  const deadline = Date.now() + timeout;
  while (pending.size) {
    for (const key of pending) {
      signal.throwIfAborted();
      const source = join(pool.root, key);
      const done = await pool.copyWhenIdle(key, () =>
        cp(source, join(data, key), {
          recursive: true,
          filter: async (file) => {
            if (relative(source, file) === "transfers") return false;
            const stat = await lstat(file);
            if (!stat.isFile() && !stat.isDirectory())
              throw new Error("Unexpected snapshot entry");
            return true;
          }
        })
      );
      if (done) pending.delete(key);
    }
    if (!pending.size) break;
    if (pool.closing || Date.now() >= deadline)
      throw new Error("Writing account busy");
    await wait(1000, undefined, { signal });
  }
  const manifest = {
    version: 1,
    root: pool.root,
    files: await inventory(data)
  };
  await writeFile(join(stage, "manifest.json"), JSON.stringify(manifest), {
    mode: 0o600
  });
  await verify(data, manifest);
}
export async function backupServer(pool, socket) {
  if (
    !isAbsolute(socket) ||
    dirname(socket) === dirname(process.env.WRITING_SOCKET)
  )
    throw new Error("Private backup socket required");
  await mkdir(dirname(socket), { mode: 0o700, recursive: true });
  const parent = await lstat(dirname(socket));
  if (!parent.isDirectory() || parent.mode & 0o077)
    throw new Error("Backup socket must be private");
  const existing = await lstat(socket).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
  if (existing?.isSocket()) await rm(socket);
  let busy = false;
  return createServer(async (req, res) => {
    if (req.method !== "GET" || req.url !== "/snapshot" || busy) {
      res.writeHead(409).end();
      return;
    }
    busy = true;
    const abort = new AbortController();
    res.once("close", () => abort.abort());
    let dir;
    try {
      dir = await mkdtemp(join(dirname(pool.root), ".snapshot-"));
      await snapshot(pool, dir, abort.signal);
      const tar = spawn(
        "tar",
        ["-C", dir, "-czf", "-", "manifest.json", "data"],
        { stdio: ["ignore", "pipe", "ignore"], signal: abort.signal }
      );
      await Promise.all([
        pipeline(tar.stdout, res, { end: false }),
        new Promise((resolve, reject) => {
          tar.once("error", reject);
          tar.once("close", (code) =>
            code === 0 ? resolve() : reject(new Error("tar failed"))
          );
        })
      ]);
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(503).end();
      else res.destroy();
    } finally {
      if (dir)
        await rm(dir, { recursive: true, force: true }).catch(() =>
          console.warn("Snapshot cleanup failed")
        );
      busy = false;
    }
  }).listen(socket);
}
if (import.meta.main) {
  const socketPath = process.env.WRITING_BACKUP_SOCKET;
  if (!socketPath) throw new Error("Missing writing backup socket");
  const response = await new Promise((resolve, reject) =>
    get({ socketPath, path: "/snapshot" }, resolve).on("error", reject)
  );
  if (response.statusCode !== 200)
    throw new Error(
      "No complete snapshot available. Existing writing tasks were left running."
    );
  await pipeline(response, process.stdout);
}
