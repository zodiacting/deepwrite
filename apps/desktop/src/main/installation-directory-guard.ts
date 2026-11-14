import { realpath } from "node:fs/promises";
import { realpathSync } from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  relative,
  resolve,
  sep
} from "node:path";

export function installationDirectory(executablePath: string): string {
  let directory = dirname(resolve(executablePath));
  if (process.platform === "darwin") {
    while (dirname(directory) !== directory) {
      if (basename(directory).endsWith(".app")) return directory;
      directory = dirname(directory);
    }
  }
  return dirname(resolve(executablePath));
}

function contains(parent: string, child: string): boolean {
  const offset = relative(parent, child);
  return (
    offset === "" ||
    (!offset.startsWith(`..${sep}`) && offset !== ".." && !isAbsolute(offset))
  );
}

async function canonical(path: string): Promise<string> {
  const missing: string[] = [];
  let ancestor = resolve(path);
  for (;;) {
    try {
      return resolve(await realpath(ancestor), ...missing.toReversed());
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const parent = dirname(ancestor);
      if (parent === ancestor) throw error;
      missing.push(basename(ancestor));
      ancestor = parent;
    }
  }
}

function canonicalSync(path: string): string {
  const missing: string[] = [];
  let ancestor = resolve(path);
  for (;;) {
    try {
      return resolve(realpathSync.native(ancestor), ...missing.toReversed());
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const parent = dirname(ancestor);
      if (parent === ancestor) throw error;
      missing.push(basename(ancestor));
      ancestor = parent;
    }
  }
}

function overlapMessage(label: string): string {
  return `${label}不能与应用安装目录相同、位于安装目录的任意层级子目录内，也不能包含安装目录，请选择独立文件夹。`;
}

/** Synchronous counterpart for profile bootstrap before Electron readiness. */
export function assertOutsideInstallationDirectorySync(
  target: string,
  installDirectory: string,
  label: string
): void {
  const installation = canonicalSync(installDirectory);
  const resolved = canonicalSync(target);
  if (contains(installation, resolved) || contains(resolved, installation)) {
    throw new Error(overlapMessage(label));
  }
}

/**
 * True when `target` is the installation directory, lies at any depth beneath
 * it, or contains it. Uninstalling or updating wipes the installation
 * directory, so user data may never share that tree in either direction.
 */
export async function overlapsInstallationDirectory(
  target: string,
  installDirectory: string
): Promise<boolean> {
  const [installation, resolved] = await Promise.all([
    canonical(installDirectory),
    canonical(target)
  ]);
  return contains(installation, resolved) || contains(resolved, installation);
}

export async function assertOutsideInstallationDirectory(
  target: string,
  installDirectory: string,
  label: string
): Promise<void> {
  if (await overlapsInstallationDirectory(target, installDirectory)) {
    throw new Error(overlapMessage(label));
  }
}
