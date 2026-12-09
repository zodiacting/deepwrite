import { constants } from "node:fs";
import { lstat, open, rename, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { createZip, type ZipEntry } from "./zip-writer";
import { exportDiagnosticRecord } from "./diagnostic-export-records";
import { startupErrorCode } from "./startup-log";

const FILES = [
  ["startup.log.previous", 600 * 1024],
  ["startup.log", 600 * 1024],
  ["ai-runtime.jsonl.2", 2 * 1024 * 1024],
  ["ai-runtime.jsonl.1", 2 * 1024 * 1024],
  ["ai-runtime.jsonl", 2 * 1024 * 1024],
  ["subagent-model-calls.jsonl.2", 11 * 1024 * 1024],
  ["subagent-model-calls.jsonl.1", 11 * 1024 * 1024],
  ["subagent-model-calls.jsonl", 11 * 1024 * 1024]
] as const;

export interface DiagnosticEnvironment {
  appVersion: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  writeFailures: number;
}

export async function buildDiagnosticArchive(
  directory: string,
  environment: DiagnosticEnvironment
): Promise<Buffer> {
  const entries: ZipEntry[] = [];
  const files: Array<Record<string, unknown>> = [];
  for (const [name, limit] of FILES) {
    try {
      const path = join(directory, name);
      if (!(await lstat(path)).isFile())
        throw Object.assign(new Error(), { code: "UNSAFE_FILE" });
      const handle = await open(
        path,
        constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)
      );
      let content: string;
      try {
        const info = await handle.stat();
        if (!info.isFile() || info.size > limit)
          throw Object.assign(new Error(), { code: "LOG_TOO_LARGE" });
        // Bound reads even if a different process appends after stat().
        const buffer = Buffer.alloc(info.size);
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
        content = buffer.subarray(0, bytesRead).toString("utf8");
      } finally {
        await handle.close();
      }
      let skippedLines = 0;
      const lines: string[] = [];
      for (const line of content.split("\n")) {
        if (!line.trim()) continue;
        try {
          const record = exportDiagnosticRecord(name, JSON.parse(line));
          if (record) lines.push(JSON.stringify(record));
          else skippedLines++;
        } catch {
          skippedLines++;
        }
      }
      entries.push({
        name,
        data: Buffer.from(lines.length ? lines.join("\n") + "\n" : "")
      });
      files.push({
        name,
        status: "included",
        records: lines.length,
        skippedLines
      });
    } catch (error) {
      const code = startupErrorCode(error);
      files.push({
        name,
        status: code === "ENOENT" ? "missing" : "unavailable",
        code
      });
    }
  }
  entries.unshift({
    name: "manifest.json",
    data: Buffer.from(
      JSON.stringify(
        {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          ...environment,
          files,
          privacy:
            "Metadata only. No prompts, manuscript text, tool arguments/results, credentials, account details, environment variables or local paths. IDs are hashed. No automatic upload.",
          interpretation:
            "A start without a terminal event has unknown outcome. Files rotate by size; missing older records do not imply success. Logging begins with the version containing this feature."
        },
        null,
        2
      )
    )
  });
  return createZip(entries);
}

/** Keep the old destination intact until the complete archive is ready. */
export async function saveDiagnosticArchive(
  path: string,
  archive: Buffer
): Promise<void> {
  const temporary = join(
    dirname(path),
    `.${basename(path)}.${randomUUID()}.tmp`
  );
  try {
    await writeFile(temporary, archive, { mode: 0o600, flag: "wx" });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}
