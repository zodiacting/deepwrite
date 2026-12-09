import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDiagnosticArchive } from "./diagnostic-export";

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
      const text = archive.toString("utf8");
      expect(text).toContain("manifest.json");
      expect(text).not.toContain("private manuscript");
      expect(text).not.toContain("not-json");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
