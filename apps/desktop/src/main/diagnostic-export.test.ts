import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildDiagnosticArchive } from "./diagnostic-export";

function readZipTextEntries(zip: Buffer): string[] {
  const entries: string[] = [];
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const method = zip.readUInt16LE(offset + 8);
    const compressedSize = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const contentOffset = offset + 30 + nameLength + extraLength;
    const compressed = zip.subarray(
      contentOffset,
      contentOffset + compressedSize
    );
    entries.push(
      (method === 8 ? inflateRawSync(compressed) : compressed).toString("utf8")
    );
    offset = contentOffset + compressedSize;
  }
  return entries;
}

describe("diagnostic archive", () => {
  it("exports only projected records and a privacy manifest", async () => {
    const directory = mkdtempSync(join(tmpdir(), "maomao-diagnostics-"));
    try {
      writeFileSync(
        join(directory, "ai-runtime.jsonl"),
        JSON.stringify({
          type: "agent.error",
          time: "2026-12-09T00:00:00.000Z",
          code: "provider.failed",
          failure: "rate_limit",
          prompt: "private manuscript"
        }) +
          "\n" +
          "not-json\n"
      );
      const archive = await buildDiagnosticArchive(directory, {
        appVersion: "2.0.8",
        platform: "test",
        arch: "x64",
        electronVersion: "42",
        nodeVersion: "24",
        writeFailures: 0
      });
      const archiveText = archive.toString("utf8");
      const contents = readZipTextEntries(archive).join("\n");
      expect(archiveText).toContain("manifest.json");
      expect(contents).not.toContain("private manuscript");
      expect(contents).not.toContain("not-json");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("exports renderer responsiveness transitions without raw startup fields", async () => {
    const directory = mkdtempSync(join(tmpdir(), "maomao-diagnostics-"));
    try {
      writeFileSync(
        join(directory, "startup.log"),
        [
          {
            time: "2026-12-25T15:00:00.000Z",
            event: "renderer.unresponsive",
            privatePath: "/private/book/chapter.md"
          },
          {
            time: "2026-12-25T15:00:04.000Z",
            event: "renderer.responsive"
          }
        ]
          .map((record) => JSON.stringify(record))
          .join("\n") + "\n"
      );
      const archive = await buildDiagnosticArchive(directory, {
        appVersion: "2.3.6",
        platform: "test",
        arch: "x64",
        electronVersion: "42",
        nodeVersion: "24",
        writeFailures: 0
      });
      const text = readZipTextEntries(archive).join("\n");
      expect(text).toContain("renderer.unresponsive");
      expect(text).toContain("renderer.responsive");
      expect(text).not.toContain("privatePath");
      expect(text).not.toContain("/private/book/chapter.md");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
