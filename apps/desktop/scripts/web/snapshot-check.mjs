import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { tmpdir } from "node:os";
import { mkdtemp, cp, readdir, rm } from "node:fs/promises";
import { relative, join, sep } from "node:path";
export async function inventory(directory) {
  const files = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const name = relative(directory, path).split(sep).join("/");
      if (!entry.isDirectory() && !entry.isFile())
        throw new Error("Unexpected non-regular file");
      if (entry.isDirectory()) {
        await walk(path);
        continue;
      }
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(path)) hash.update(chunk);
      files.push([name, hash.digest("hex")]);
    }
  }
  await walk(directory);
  return files.sort((a, b) => (a[0] < b[0] ? -1 : a[0] === b[0] ? 0 : 1));
}
export async function verify(dir, manifest) {
  const files = await inventory(dir);
  if (
    manifest.version !== 1 ||
    JSON.stringify(files) !== JSON.stringify(manifest.files)
  )
    throw new Error("Snapshot is incomplete or changed");
  for (const [name] of files) {
    if (!/(?:^|\/)(?:conversations|pending-replies)\.sqlite$/.test(name))
      continue;
    const scratch = await mkdtemp(join(tmpdir(), "writing-verify-"));
    try {
      const path = join(scratch, "conversations.sqlite");
      await cp(join(dir, name), path);
      if (files.some(([file]) => file === name + "-wal"))
        await cp(join(dir, name + "-wal"), path + "-wal");
      const db = new DatabaseSync(path, { readOnly: true });
      try {
        if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok")
          throw new Error("Conversation database validation failed");
      } finally {
        db.close();
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }
}
