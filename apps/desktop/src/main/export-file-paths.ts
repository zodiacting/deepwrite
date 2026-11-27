import { access, rename, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";

export async function availableExportPath(
  basePath: string,
  extension: string,
  collisionError?: string
): Promise<string> {
  const limit = collisionError ? 100_000 : Infinity;
  for (let suffix = 1; suffix < limit; suffix += 1) {
    const candidate =
      suffix === 1
        ? `${basePath}${extension}`
        : `${basePath} (${suffix})${extension}`;
    try {
      await access(candidate);
    } catch {
      return candidate;
    }
  }
  throw new Error(collisionError);
}

export async function writeExportFileAtomically(
  path: string,
  data: Buffer
): Promise<void> {
  const partial = `${path}.${process.pid}.${randomBytes(6).toString("hex")}.part`;
  let written = false;
  try {
    await writeFile(partial, data, { flag: "wx" });
    written = true;
    await rename(partial, path);
  } catch (error) {
    // An exclusive-create collision belongs to another writer.
    if (written || (error as NodeJS.ErrnoException)?.code !== "EEXIST")
      await rm(partial, { force: true }).catch(() => undefined);
    throw error;
  }
}
