// Offline, local snapshots. Never overwrite a live workspace. Restore at its original absolute path.
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { inventory, verify } from "./snapshot-check.mjs";

import {
  access,
  cp,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import {
  dirname,
  basename,
  isAbsolute,
  join,
  relative,
  resolve,
  sep
} from "node:path";

process.umask(0o077);
const [operation, source, destination] = process.argv.slice(2);
if (
  !["backup", "restore", "verify"].includes(operation) ||
  !isAbsolute(source || "") ||
  (operation !== "verify" && !isAbsolute(destination || ""))
)
  throw new Error(
    "volume.mjs backup|restore|verify ABSOLUTE_SOURCE [ABSOLUTE_DESTINATION]"
  );
const root = await realpath(source);
const manifest =
  operation === "backup"
    ? { version: 1, root, files: [] }
    : JSON.parse(await readFile(join(root, "manifest.json"), "utf8"));
if (operation !== "backup") await verify(join(root, "data"), manifest);
if (operation !== "verify") {
  const target = join(
    await realpath(dirname(destination)),
    basename(destination)
  );
  if (
    target === root ||
    target.startsWith(root + sep) ||
    resolve(destination) !== target
  )
    throw new Error("Use a separate physical destination");
  if (
    await lstat(target).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    })
  )
    throw new Error("Destination must not exist");
  if (operation === "restore" && target !== manifest.root)
    throw new Error("Restore to the original mount path");
  const stage = target + ".pending-" + randomUUID();
  let lock;
  try {
    if (operation === "backup") {
      const path = join(root, ".writing-lock.sqlite");
      await access(path);
      lock = new DatabaseSync(path);
      lock.exec("BEGIN IMMEDIATE");
      await mkdir(stage, { mode: 0o700 });
      const data = join(stage, "data");
      await cp(root, data, {
        recursive: true,
        filter: async (path) => {
          if (path === root) return true;
          const name = relative(root, path).split(sep);
          if (
            name[0].startsWith(".writing-lock.sqlite") ||
            (name.length === 2 && name[1] === "transfers")
          )
            return false;
          const stat = await lstat(path);
          if (!stat.isFile() && !stat.isDirectory())
            throw new Error("Unexpected volume entry");
          return true;
        }
      });
      manifest.files = await inventory(data);
      await writeFile(join(stage, "manifest.json"), JSON.stringify(manifest), {
        mode: 0o600
      });
      await verify(data, manifest);
    } else {
      await cp(join(root, "data"), stage, { recursive: true });
      await verify(stage, manifest);
    }
    await rename(stage, target);
  } finally {
    lock?.close();
    await rm(stage, { force: true, recursive: true });
  }
}
console.log(`${operation} OK (${manifest.files.length} files)`);
