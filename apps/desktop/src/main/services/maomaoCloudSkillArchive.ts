import { createHash } from "node:crypto";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fromBuffer, type Entry, type ZipFile } from "yauzl";
import type { CloudSkillResolveResult } from "@maomaoxiezuo/contracts";

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 150 * 1024 * 1024;
const MAX_FILES = 2048;

export const cloudSkillDigest = (bytes: Buffer): string =>
  createHash("sha256").update(bytes).digest("hex");

function relativeFile(value: string): string {
  if (
    !value ||
    value.includes("\\") ||
    value.includes("\0") ||
    value.startsWith("/") ||
    /^[A-Za-z]:/u.test(value) ||
    value.split("/").some((part) => part === ".." || part === ".")
  )
    throw new Error("Cloud skill contains an unsafe file path");
  return value;
}

export async function readCloudSkillArchive(
  response: Response
): Promise<Buffer> {
  if (Number(response.headers.get("content-length")) > MAX_ARCHIVE_BYTES) {
    await response.body?.cancel();
    throw new Error("Cloud skill archive exceeds 50 MB");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Cloud skill archive is empty");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_ARCHIVE_BYTES)
        throw new Error("Cloud skill archive exceeds 50 MB");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks);
}

export function extractCloudSkillBody(raw: string): {
  name: string;
  description: string;
  body: string;
} {
  const text = raw.replace(/^\uFEFF/u, "").replace(/\r\n/gu, "\n");
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/u.exec(text);
  if (!match) return { name: "", description: "", body: text.trim() };
  const read = (field: string) =>
    new RegExp(`^${field}:\\s*(.*)$`, "mu")
      .exec(match[1]!)?.[1]
      ?.trim()
      .replace(/^['"]|['"]$/gu, "") || "";
  return {
    name: read("name"),
    description: read("description"),
    body: match[2]!.trim()
  };
}

export interface CloudSkillResource {
  name: string;
  content: string;
}
export interface CloudSkillBundle {
  description: string;
  resources: CloudSkillResource[];
}

/** Read verified ZIPs in memory. Never expose or persist the downloadable archive. */
export async function unpackCloudSkill(
  resolved: CloudSkillResolveResult,
  bytes: Buffer
): Promise<CloudSkillBundle> {
  if (bytes.length > MAX_ARCHIVE_BYTES)
    throw new Error("Cloud skill archive exceeds 50 MB");
  if (cloudSkillDigest(bytes) !== resolved.checksum)
    throw new Error(
      `Checksum mismatch for ${resolved.skillId}@${resolved.resolvedVersion}`
    );
  const entryName = relativeFile(resolved.manifest.entry);
  if (!/\.md$/iu.test(entryName))
    throw new Error("Cloud skill entry must be Markdown");
  const zip = await new Promise<ZipFile>((resolve, reject) => {
    fromBuffer(
      bytes,
      { lazyEntries: true, strictFileNames: true },
      (error, archive) => (error ? reject(error) : resolve(archive))
    );
  });
  const files = new Set<string>();
  const resources = new Map<string, string>();
  let unpacked = 0;
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(
      () => fail(new Error("Cloud skill archive read timed out")),
      15_000
    );
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      zip.close();
      reject(error);
    };
    zip.on("error", fail);
    zip.once("end", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      zip.close();
      resolve();
    });
    zip.on("entry", (entry: Entry) => {
      void (async () => {
        const name = relativeFile(entry.fileName);
        if (((entry.externalFileAttributes >>> 16) & 0o170000) === 0o120000)
          throw new Error("Cloud skill archive contains a symbolic link");
        if (files.has(name) || name === ".cloud-skill.json")
          throw new Error(
            "Cloud skill archive contains a duplicate or reserved file"
          );
        files.add(name);
        unpacked += entry.uncompressedSize;
        if (files.size > MAX_FILES || unpacked > MAX_UNPACKED_BYTES)
          throw new Error("Cloud skill archive exceeds extraction limits");
        const isText =
          name === entryName ||
          (/\.(md|txt|json)$/iu.test(name) &&
            (name.startsWith("references/") ||
              resolved.manifest.assets.includes(name)));
        if (isText && !name.endsWith("/")) {
          const source = await new Promise<import("node:stream").Readable>(
            (resolve, reject) =>
              zip.openReadStream(entry, (error, stream) =>
                error ? reject(error) : resolve(stream)
              )
          );
          const chunks: Buffer[] = [];
          let length = 0;
          await pipeline(
            source,
            new Writable({
              write(chunk: Buffer, _encoding, callback) {
                length += chunk.length;
                if (
                  length > entry.uncompressedSize ||
                  length > MAX_UNPACKED_BYTES
                )
                  callback(
                    new Error("Cloud skill resource exceeds declared size")
                  );
                else {
                  chunks.push(chunk);
                  callback();
                }
              }
            }),
            { signal: AbortSignal.timeout(15_000) }
          );
          resources.set(name, Buffer.concat(chunks).toString("utf8"));
        }
        if (!settled) zip.readEntry();
      })().catch(fail);
    });
    zip.readEntry();
  });
  for (const asset of resolved.manifest.assets)
    if (!files.has(relativeFile(asset)))
      throw new Error(`Cloud skill asset is missing: ${asset}`);
  const raw = resources.get(entryName);
  if (!raw) throw new Error("Cloud skill entry is empty or missing");
  const parsed = extractCloudSkillBody(raw);
  if (!parsed.body) throw new Error("Cloud skill entry is empty");
  return {
    description: parsed.description,
    resources: [
      { name: entryName, content: parsed.body },
      ...[...resources]
        .filter(([name]) => name !== entryName)
        .map(([name, content]) => ({ name, content }))
    ]
  };
}
